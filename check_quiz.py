"""Exercise SQL grading using a real Chromium browser."""

import json
from decimal import Decimal
import shutil
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="web"))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = sys.argv[1] if len(sys.argv) > 1 else f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as pw, TemporaryDirectory() as folder:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = browser.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    p.goto(url + "?lang=en")
    p.click("#quiz")
    expect(p.locator(".answer")).to_have_count(8)

    def grade(score):
        p.click("#run")
        expect(p.locator("#run")).to_be_enabled(timeout=300000)
        print(p.inner_text("#status"), flush=True)
        assert p.is_enabled("#save"), p.inner_text("#status")
        with p.expect_download() as d:
            p.click("#save")
        data = json.loads(d.value.path().read_text())
        assert data["score"] == score and len(data["items"]) == 8
        assert p.locator('[data-grade="pass"]').count() == score
        return data["items"]

    bad = grade(0)
    p.click("#correct")
    assert p.is_disabled("#save")
    good = grade(8)
    assert len({q["id"] for q in good}) == 8
    for a, b in zip(bad, good):
        assert a["id"] == b["id"] and a["sql"] != b["sql"]
        assert len(a["runs"]) == len(b["runs"]) == 2
        for x, y in zip(a["runs"], b["runs"]):
            assert x["expected"] == y["expected"] and x["status"] == "wrong", x
            assert Decimal(x["duck"]) == Decimal(x["ch"]) != Decimal(x["expected"])
            assert y["status"] == "pass"
    p.locator(".answer").nth(0).fill("SELECT 600 AS metric")
    p.locator(".answer").nth(1).fill("SELECT missing FROM visits")
    p.locator(".answer").nth(2).fill("SELECT 1 AS metric FROM visits")
    assert p.is_disabled("#save")
    p.locator(".answer").nth(3).fill("SELECT round(2.5) AS metric")
    mixed = grade(4)
    assert [r["status"] for r in mixed[0]["runs"]] == ["pass", "wrong"]
    assert mixed[1]["runs"][0]["status"] == "error"
    assert mixed[2]["runs"][0]["status"] == "shape"
    assert mixed[3]["runs"][0]["status"] == "split", mixed[3]
    p.set_viewport_size({"width": 390, "height": 844})
    p.click("#lang")
    expect(p.locator("html")).to_have_attribute("lang", "zh-CN")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.click("#correct")
    p.click("#fault")
    assert grade(0) == bad
    assert not errors, errors
    browser.close()
server.shutdown()
