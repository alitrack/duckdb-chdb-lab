"""Exercise synthetic hospital templates using a real Chromium browser."""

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



    p.goto(url + "multi.html?lang=en#hospital")

    def download(button):
        with p.expect_download() as d:
            p.click("#" + button)
        return json.loads(d.value.path().read_text())

    def run():
        p.click("#runSample")
        expect(p.locator("#run")).to_be_enabled(timeout=180000)
        print(p.inner_text("#status"), flush=True)
        assert p.is_enabled("#save"), p.inner_text("#status")
        return download("save")

    targets = dict(exits="3", meanfee="300", drugs="0.4", stays="4",
                   revenue="50", charges="250", claims="190", monthly="100")
    expect(p.locator("#scenario option")).to_have_count(9)
    for name in targets:
        p.select_option("#scenario", name)
        p.click("#fault")
        assert p.input_value(".id") == name
        assert p.inner_text("#sources pre").strip()
    p.select_option("#scenario", "all")
    original = None
    for mode in ("fault", "clean"):
        p.click("#" + mode)
        assert p.is_disabled("#save")
        p.click("#acceptTitle")
        spec = download("exportTruth")
        if mode == "fault":
            original = spec
        assert spec == original
        report = run()
        ok = mode == "clean"
        assert report["acceptance"]["passed"] is ok
        assert ("Passed" if ok else "Failed") in p.inner_text("#status")
        assert [x["id"] for x in report["records"]] == list(targets)
        for x in report["records"]:
            assert not x.get("error") and not x["changes"], x
            assert len(x["audit"]) == 2
            for side in x["audit"]:
                if ok:
                    assert not side["differences"] and not side["violations"]
                else:
                    values = {d["id"]: Decimal(d["actual"]) for d in side["differences"]
                              if d["column"] == "metric"}
                    assert Decimal(targets[x["id"]]) in values.values(), x
                    if x["id"] == "revenue":
                        assert values == {"A": 50, "B": 300} and not side["violations"]
    p.set_viewport_size({"width":390,"height":844})
    p.click("#lang")
    p.select_option("#scenario", "revenue")
    p.click("#fault")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    x = run()["records"][0]
    assert x["rejected"] and not x["changes"] and "未通过" in p.inner_text("#status")
    p.click("#demo")
    assert p.is_hidden("#runSample") and p.is_hidden("#sources")
    assert not errors, errors
    browser.close()
server.shutdown()
