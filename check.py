import json
import shutil
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


cases = json.loads(Path("web/cases.json").read_text())
assert (
    len({i["id"] for i in cases}) == len(cases) == 50
    and sum("fix" in i for i in cases) == 28
)
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="web"))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = sys.argv[1] if len(sys.argv) > 1 else f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = b.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    requests = []
    p.on("request", lambda r: requests.append(r.url))
    p.goto(url)
    p.wait_for_selector("nav button")
    for kind, n in [("same", 14), ("pair", 14), ("equal", 22), ("", 50)]:
        p.select_option("#kind", kind)
        assert p.locator("nav button:visible").count() == n
    for topic in {i["topic"] for i in cases}:
        p.select_option("#topic", topic)
        assert p.locator("nav button:visible").count() == sum(
            i["topic"] == topic for i in cases
        )
    p.select_option("#topic", "")
    assert p.locator("html").get_attribute("lang") == "en"

    def run(button="#run"):
        p.click(button)
        p.wait_for_selector(
            "#status:is([data-state=same],[data-state=diff],[data-state=error])",
            timeout=180000,
        )
        state = p.get_attribute("#status", "data-state")
        if state == "error":
            print(p.inner_text("#status")[:350])
        return state

    for i in cases:
        p.click("#case-" + i["id"])
        for fix in range(1 + int("fix" in i)):
            x, y = i["native"]
            target = [x, x if fix else y]
            state = run("#fix" if fix else "#run")
            assert state == ("same" if target[0] == target[1] else "diff"), (
                i["id"],
                state,
                errors,
            )
            got = [
                [
                    json.loads(s.lower() if s == "NULL" else s)
                    for s in row.locator("td:not(:first-child)").all_text_contents()
                ]
                for row in p.locator("#out table").all()
            ]
            assert not any(isinstance(v, bool) for row in got for v in row)
            assert got == target, (got, target)
            print(i["id"], fix, state, flush=True)
    assert p.inner_text("#dv") == "v1.4.3" and p.inner_text("#cv") == "26.5.1.1"
    assert all(u.startswith((url, "blob:")) for u in requests), requests
    assert any(u.endswith("json.duckdb_extension.wasm") for u in requests)
    print(p.inner_text("#dv"), p.inner_text("#cv"), errors)
    assert not errors
    p.fill("#duck", "SELECT 1 UNION ALL SELECT 2")
    p.fill("#ch", "SELECT 1")
    assert run() == "diff" and p.locator("td.diff").count() == 2
    for sql, message in [
        ("SELECT 9007199254740993::BIGINT", "Unsupported value or range"),
        ("SELECT DATE '2024-01-01'", "Cast dates and complex values to text"),
        ("SELECT * FROM range(101)", "Limit exceeded"),
    ]:
        p.fill("#duck", sql)
        assert run() == "error" and not p.inner_text("#out")
        assert message in p.inner_text("#status")
    p.fill("#duck", "SELECT 1")
    p.fill("#ch", "INVALID")
    assert run() == "error" and not p.inner_text("#out")
    p.click("#case-empty-number")
    p.fill("#ch", "SELECT 123")
    p.click("#reset")
    assert run() == "same"
    p.set_viewport_size({"width": 390, "height": 844})
    p.click("#case-left-join")
    p.context.grant_permissions(["clipboard-write", "clipboard-read"])
    p.fill("#duck", "SELECT 777")
    p.click("#share")
    p.get_by_text("Copied ✓").wait_for()
    link = p.evaluate("navigator.clipboard.readText()")
    assert link == url + "?lang=en#left-join"
    p.reload()
    p.wait_for_selector("nav button")
    assert p.input_value("#duck") == cases[0]["duck"] and not p.inner_text("#out")
    p.click("#lang")
    p.wait_for_selector("html[lang=zh-CN] nav button")
    assert p.url.endswith("#left-join") and run() == "diff" and run("#fix") == "same"
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.select_option("#topic", "text")
    p.select_option("#kind", "same")
    p.click("#case-utf8-length")
    assert run() == "diff" and run("#fix") == "same"
    p.goto(url)
    p.wait_for_selector("html[lang=zh-CN] nav button")
    assert not errors, errors
    b.close()
server.shutdown()
