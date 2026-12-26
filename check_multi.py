"""Exercise multi-table plans using a real Chromium browser."""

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
    p.click("#demo")

    def download(button):
        with p.expect_download() as d:
            p.click("#" + button)
        return json.loads(d.value.path().read_text())

    def run():
        p.click("#run")
        expect(p.locator("#run")).to_be_enabled(timeout=180000)
        print(p.inner_text("#status"), flush=True)
        assert p.is_enabled("#save"), p.inner_text("#status")
        return download("save")["records"]

    plan = download("config")
    assert set(plan) == {"format", "tables", "cases"}
    assert set(plan["tables"][0]) == {"alias", "filename"}
    assert plan["tables"] == [
        {"alias": "visits", "filename": "visits.csv"},
        {"alias": "payments", "filename": "payments.csv"},
    ]

    def verify(rows, expected):
        assert [(r["id"], r["phase"]) for r in rows] == [
            (i, j) for i in ["fanout", "missing"] for j in ["original", "rewrite"]
        ]
        assert [r.get("changes") for r in rows] == [
            [
                {
                    "id": ["A", "1"],
                    "column": "billed",
                    "duck": str(expected),
                    "ch": str(expected + 100),
                }
            ],
            [],
            [{"id": ["A", "2"], "column": "paid", "duck": None, "ch": "0"}],
            [],
        ], rows
        assert [r["matched"] for r in rows] == [2, 3, 2, 3]

    verify(run(), 300)
    assert p.locator("#results tr").count() == 4
    assert p.locator("#results tr").nth(1).locator("td").all_text_contents() == [
        '["A","1"]',
        "billed",
        '"300"',
        '"400"',
    ]

    def load(data):
        p.set_input_files(
            "#load",
            {
                "name": "plan.json",
                "mimeType": "application/json",
                "buffer": json.dumps(data).encode(),
            },
        )
        expect(p.locator("#run")).to_be_enabled()
        assert p.is_disabled("#save")

    load(plan)
    assert download("config") == plan
    p.click("#run")
    expect(p.locator("#status")).to_contain_text("Select CSV")
    path = Path(folder) / "new.parquet"
    duckdb.sql(
        f"COPY (SELECT * FROM (VALUES (1,20),(1,30),(2,60),(4,10)) s(visit_id,amount)) TO '{path}' (FORMAT PARQUET, PARQUET_VERSION V1)"
    )
    p.locator(".data").nth(1).set_input_files(path)
    p.locator(".data").first.set_input_files(
        {
            "name": "replacement.csv",
            "mimeType": "text/csv",
            "buffer": b"id,dept,period,cost\n1,A,1,100\n2,A,1,230\n3,A,2,300\n4,B,1,120\n",
        }
    )
    verify(run(), 330)
    assert [s["file"] for s in download("save")["sources"]] == [
        "replacement.csv",
        "new.parquet",
    ]
    p.locator(".alias").first.fill("PAYMENTS")
    p.click("#run")
    expect(p.locator("#status")).to_contain_text("unique SQL")
    assert p.is_disabled("#save")
    p.locator(".alias").first.fill("visits")
    p.locator(".fields").first.fill('{"billed":"100"}')
    assert run()[0]["tolerated"] == 1
    load(
        [
            {
                "id": "bad",
                "duck": "SELECT dept FROM visits",
                "ch": "SELECT dept FROM visits",
            },
            {
                "id": "valid",
                "duck": "SELECT id FROM visits",
                "ch": "SELECT id FROM visits WHERE id<>2",
                "fix": "SELECT id FROM visits",
            },
        ]
    )
    records = run()
    assert "Unknown key" in records[0]["error"]
    assert (
        records[1]["changes"] == [{"id": "2", "only": "DuckDB", "row": ["2"]}]
        and records[2]["matched"] == 4
    )
    load({})
    expect(p.locator("#status")).to_contain_text("Invalid plan")
    assert p.locator(".id").count() == 2
    p.set_viewport_size({"width": 390, "height": 844})
    p.click("#lang")
    p.click("#demo")
    verify(run(), 300)
    assert "4 项对比" in p.inner_text("#status") and p.evaluate(
        "document.documentElement.scrollWidth<=innerWidth"
    )
    assert not [
        (m, u)
        for m, u in requests
        if m != "GET" or not u.startswith((url, "blob:", "data:"))
    ]
    assert not errors, errors
    browser.close()
server.shutdown()
