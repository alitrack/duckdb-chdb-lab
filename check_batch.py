"""Exercise exports and replay using a real Chromium browser."""

import csv
import io
import json
import shutil
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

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

    def download(fmt):
        with p.expect_download() as event:
            p.click("#" + fmt)
        path = Path(folder) / ("report." + fmt)
        event.value.save_as(path)
        return path.read_text(encoding="utf-8-sig")

    def upload(id, data):
        p.set_input_files(
            "#" + id,
            {
                "name": "sample.json",
                "mimeType": "application/json",
                "buffer": json.dumps(data).encode(),
            },
        )
        expect(p.locator("#run")).to_be_enabled()

    def run(count):
        p.click("#run")
        expect(p.locator("#json")).to_be_enabled(timeout=180000)
        expect(p.locator("#list details")).to_have_count(count)
        return json.loads(download("json"))

    p.goto(url)
    p.click("#batch")
    expect(p.locator("#run")).to_be_enabled()
    report = run(78)
    records = report["records"]
    print(report["versions"], p.inner_text("#counts"), flush=True)
    assert "Original · Match 22" in p.inner_text(
        "#counts"
    ) and "Rewrite · Match 28" in p.inner_text("#counts")
    assert report["versions"] == ["v1.4.3", "26.5.1.1"]
    rows = list(csv.DictReader(io.StringIO(download("csv"))))
    assert len(rows) == len(records) == 78
    index = 0
    for case in cases:
        for phase in ["original", "rewrite"] if "fix" in case else ["original"]:
            r = records[index]
            row = rows[index]
            index += 1
            x, y = case["native"]
            y = x if phase == "rewrite" else y
            assert (
                (case["id"], phase)
                == (r["id"], r["phase"])
                == (row["id"], row["phase"])
            )
            assert [a["rows"] for a in r["results"]] == [[x], [y]], r
            assert row["status"] == ("match" if x == y else "diff")
            assert (
                [row["duck_sql"], row["ch_sql"]]
                == r["sql"]
                == [case["duck"], case["fix" if phase == "rewrite" else "ch"]]
            )
            assert [json.loads(row[k + "_result"]) for k in ["duck", "ch"]] == r[
                "results"
            ]
    upload("prior", report)
    expect(p.locator("#counts")).to_contain_text("Unchanged 78")
    upload("prior", {})
    expect(p.locator("#warning")).not_to_be_empty()
    expect(p.locator("#counts")).to_contain_text("Unchanged 78")
    p.click("#forget")
    assert "Unchanged" not in p.inner_text("#counts")
    custom = [
        {"id": "amount", "duck": "SELECT 1", "ch": "SELECT 2", "fix": "SELECT 1"},
        {"id": "missing", "duck": "SELECT 1", "ch": "SELECT missing_lab_function(1)"},
        {"id": "broken", "duck": "SELECT (", "ch": "SELECT 1"},
        {"id": "ok", "duck": "SELECT 3", "ch": "SELECT 3"},
    ]
    upload("cases", custom)
    assert p.is_disabled("#json") and not p.inner_text("#list")
    upload("cases", custom * 2)
    expect(p.locator("#warning")).not_to_be_empty()
    current = run(5)
    print(p.inner_text("#counts"), flush=True)
    assert p.locator("summary em").all_text_contents() == [
        "Different",
        "Match",
        "Missing function",
        "Error",
        "Match",
    ]
    current["records"][0]["results"][1]["rows"] = [[1]]
    current["records"][-1]["results"] = [{"width": 1, "rows": [[7]]}] * 2
    current["records"][1]["sql"][1] = "SELECT 9"
    current["records"][2]["id"] = "former"
    upload("prior", current)
    print(p.inner_text("#counts"))
    for text in ["Regression 1", "Changed 1", "SQL changed 1", "Added 1", "Removed 1"]:
        assert text in p.inner_text("#counts")
    p.click("#reset")
    expect(p.locator("#size")).to_contain_text("50 cases")
    p.set_viewport_size({"width": 390, "height": 844})
    p.click("#lang")
    p.wait_for_selector("html[lang=zh-CN] #run:enabled")
    upload("cases", [custom[0]])
    run(2)
    assert "差异 1" in p.inner_text("#counts")
    p.click("summary")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors, errors
    browser.close()
server.shutdown()
