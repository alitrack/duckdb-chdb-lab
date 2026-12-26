"""Exercise multi-table plans using a real Chromium browser."""

import json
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

    requests = []
    p.on("request", lambda req: requests.append((req.method, req.url)))

    p.goto(url)
    p.click("#local")
    p.click("#multi")
    p.click("#auditDemo")

    def download(button):
        with p.expect_download() as d:
            p.click("#" + button)
        return json.loads(d.value.path().read_text())

    def run():
        p.click("#run")
        expect(p.locator("#run")).to_be_enabled(timeout=180000)
        print(p.inner_text("#status"), flush=True)
        assert p.is_enabled("#save"), p.inner_text("#status")
        return download("save")

    spec = download("exportTruth")
    assert "expected" not in json.dumps(download("config"))

    def verify(report):
        original, rewrite = report["records"]
        assert not original["changes"] and original["rejected"], original
        for a in original["audit"]:
            assert a["differences"] == [
                {"id": "A", "column": "billed", "actual": "400", "expected": "300"}
            ]
            assert a["violations"] == [
                {"rule": "total", "column": "billed", "summary": "700", "detail": "600"}
            ]
        assert (
            not rewrite["audit"][1]["differences"]
            and rewrite["audit"][0]["differences"]
        )
        verdict = report["acceptance"]
        assert not verdict["passed"] and verdict["spec"] == spec
        assert verdict["risks"] == verdict["problems"] == 2
        for side in verdict["joins"][0]["sides"]:
            assert side == [
                {
                    "rule": "fanout",
                    "id": "1",
                    "parents": 1,
                    "children": 2,
                    "extraRows": 1,
                },
                {"rule": "orphan", "id": "9", "count": 1},
            ]

    verify(run())
    assert "Acceptance failed" in p.inner_text("#results")
    assert p.locator("#results table").first.locator("td").all_text_contents() == [
        '"A"',
        '"billed"',
        '"400"',
        '"400"',
        '"300"',
    ]
    p.click("#resetTruth")
    assert p.is_disabled("#save")
    p.locator("#acceptance summary").click()

    def upload(data):
        p.set_input_files(
            "#truthFile",
            {
                "name": "expected.json",
                "mimeType": "application/json",
                "buffer": json.dumps(data).encode(),
            },
        )
        expect(p.locator("#run")).to_be_enabled()

    upload(spec)
    verify(run())
    good = p.locator(".fix").input_value()
    for k in [".duck", ".ch"]:
        p.fill(k, good)
    assert not run()["acceptance"]["passed"]
    p.locator(".data").nth(1).set_input_files(
        {
            "name": "clean.csv",
            "mimeType": "text/csv",
            "buffer": b"visit_id,amount\n1,20\n2,60\n3,30\n",
        }
    )
    assert run()["acceptance"]["passed"]
    upload({})
    p.click("#run")
    expect(p.locator("#status")).to_contain_text("Invalid acceptance")
    assert p.is_disabled("#save")
    p.set_viewport_size({"width": 390, "height": 844})
    p.click("#lang")
    p.click("#auditDemo")
    verify(run())
    assert "未通过" in p.inner_text("#status") and p.evaluate(
        "document.documentElement.scrollWidth<=innerWidth"
    )
    assert not errors, errors
    assert not [
        (m, u)
        for m, u in requests
        if m != "GET" or not u.startswith((url, "blob:", "data:"))
    ]
    browser.close()
server.shutdown()
