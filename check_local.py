"""Check local CSV and Parquet using a real Chromium browser."""

import json
import shutil
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


cases = json.loads(Path("web/cases.json").read_text())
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

    # Hold the module until the initial markup is visible.
    def delayed(route):
        p.locator("#sample").wait_for(state="attached")
        assert p.locator("#sample").is_disabled()
        assert p.locator("#file").is_disabled()
        route.continue_()

    p.route("**/local.js", delayed, times=1)
    p.goto(url)
    p.click("#local")
    p.click("#sample")

    def compare(error=None):
        p.click("#run")
        expect(p.locator("#run")).to_be_enabled(timeout=180000)
        status = p.inner_text("#status")
        print(status[:500], flush=True)
        if error:
            assert error in status and p.is_disabled("#save")
            return {}
        assert p.is_enabled("#save"), status
        with p.expect_download() as event:
            p.click("#save")
        return json.loads(event.value.path().read_text())

    demo = compare()
    assert demo["matched"] == 2 and not demo["changes"]
    for panel in p.locator("#results details").all():
        actual = {
            json.loads(cells[0]): list(map(float, map(json.loads, cells[1:])))
            for row in panel.locator("tr").all()
            if (cells := row.locator("td").all_text_contents())
        }
        assert actual == {"内科": [2, 200, 0.15, 5], "外科": [1, 200, 0.3, 5]}, actual
    p.fill(
        "#ch",
        "SELECT dept, count(*) AS visits, avg(cost)+1 AS mean_cost, sum(drug)/sum(cost) AS drug_ratio, avg(days) AS mean_days FROM src GROUP BY dept ORDER BY dept DESC",
    )
    assert p.is_disabled("#save")
    assert {r["id"] for r in compare()["changes"]} == {"内科", "外科"}
    p.fill("#tol", "1")
    assert compare()["tolerated"] == 2
    path = Path(folder) / "fixture.parquet"
    duckdb.sql(
        f"COPY (SELECT * FROM (VALUES (9007199254740993,1.01),(2,NULL),(3,2.30)) s(id,amount)) TO '{path}' (FORMAT PARQUET, PARQUET_VERSION V1)"
    )
    p.set_input_files("#file", path)
    data = compare()
    print(data["inputs"])
    assert data["matched"] == 3 and data["counts"] == [3, 3]
    p.fill("#ch", "SELECT amount, id FROM src WHERE id=2")
    assert {r["id"] for r in compare()["changes"]} == {"3", "9007199254740993"}
    p.set_input_files(
        "#file",
        {"name": "x.csv", "mimeType": "text/csv", "buffer": b"id,v\n1,2\n1,3\n"},
    )
    compare("duplicate key")
    p.set_input_files(
        "#file",
        {
            "name": "many.csv",
            "mimeType": "text/csv",
            "buffer": b"id,v\n" + b"".join(f"{i},10\n".encode() for i in range(10001)),
        },
    )
    compare("10,000")
    p.fill("#duck", "SELECT * FROM src WHERE id < 125")
    p.fill("#ch", "SELECT id, v+1 AS v FROM src WHERE id < 125")
    report = compare()
    assert len(report["changes"]) == 125 and {d["id"] for d in report["changes"]} == {
        str(i) for i in range(125)
    }
    assert p.locator("#results > .scroll").last.locator("tr").count() == 101
    p.set_viewport_size({"width": 390, "height": 844})
    p.click("#lang")
    p.click("#sample")
    compare()
    assert "一致主键 2" in p.inner_text("#status")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    unexpected = [
        (m, u)
        for m, u in requests
        if m != "GET" or not u.startswith((url, "blob:", "data:"))
    ]
    assert not unexpected, unexpected
    assert not errors, errors
    browser.close()
server.shutdown()
