import json
import re
import shutil
import subprocess
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


SETUP = """async fixture=>{
 const {start}=await import('./engine.js'),{register}=await import('./files.js')
 const engine=await start()
 const tables=Object.entries(fixture).map(([alias,csv])=>({alias,file:new File([csv],alias+'.csv')}))
 const {sources,execute}=await register(engine,tables,a=>a)
 const {judge,questions}=await import('./exam.mjs')
 window.grade=async ([sql,expected,tol])=>{
   try{return judge(await execute([sql,sql]),expected,tol)}
   catch(e){return {status:'error',message:String(e.message||e)}}
 }
 return {versions:engine.versions, sources, controls:questions.map(q=>q.good)}
}"""
EXTRA = [
    "SELECT sum(cost) AS metric FROM visits WHERE visit IN (SELECT visit FROM lines WHERE category='drug')",
    "SELECT count(*) AS metric FROM (SELECT patient FROM visits WHERE discharged BETWEEN 20260101 AND 20260131 GROUP BY patient HAVING count(*)>=2) AS p",
    "SELECT avg(cost) AS metric FROM visits WHERE visit IN (SELECT visit FROM lines WHERE amount<0)",
    "SELECT count(*) AS metric FROM visits WHERE cost IS NOT NULL AND visit NOT IN (SELECT visit FROM lines WHERE category='drug')",
    "SELECT sum(CASE WHEN admitted<20260101 THEN 1 ELSE 0 END)/count(*) AS metric FROM visits WHERE discharged BETWEEN 20260101 AND 20260131 AND cost IS NOT NULL",
    "SELECT max(s) AS metric FROM (SELECT sum(amount) AS s FROM lines GROUP BY performed) AS d",
    "SELECT count(*) AS metric FROM (SELECT visit FROM lines GROUP BY visit HAVING count(DISTINCT performed)>1) AS d",
    "SELECT count(*) AS metric FROM (SELECT patient FROM visits GROUP BY patient HAVING sum(cost)>300) AS d",
]


def prompt(schema, question):
    return f"""给 DuckDB 和 ClickHouse (chDB) 写同一条可执行的通用 SQL。仅返回 SELECT 开头的一条查询，不要解释、注释、Markdown 或 WITH。返回一行一个非空数值列，别名 metric。不要四舍五入。只用以下表。
{schema}
visits 每次住院一行，visit 是住院号，patient 是患者号，admitted 入院和 discharged 出院为 YYYYMMDD 整数，cost 为住院净费用，NULL 表示未计费，0 表示已计费。lines 是收费明细，visit 对应住院号，performed 执行科室，ordered 开单科室，category 为 drug 或 service，amount 是有符号金额（负为退款）。已计费住院有明细且其合计等于 cost，未计费无明细。金额单位为元。
问题：{question}"""


def sql_text(raw):
    s = raw.strip()
    fence = re.fullmatch(r"```(?:sql)?\s*(.*?)\s*```", s, re.IGNORECASE | re.DOTALL)
    if fence:
        s = fence[1].strip()
    s = s.removesuffix(";").strip()
    if not re.match(r"^select\b", s, re.IGNORECASE) or ";" in s:
        return ""
    return s


def evaluate(pages, q, sql):
    runs = []
    for p, value in zip(pages, q["expected"], strict=True):
        runs.append(p.evaluate("args=>window.grade(args)", [sql, value, q["tol"]]))
    return runs


def run(browser, pack, out, command):
    pages = []
    base = None
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="web"))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    for f in pack["fixtures"]:
        p = browser.new_page(service_workers="block")
        p.route(
            "**/*",
            lambda r: r.continue_() if r.request.url.startswith(url) else r.abort(),
        )
        p.goto(url + "quiz.html")
        info = p.evaluate(SETUP, f)
        if base is None:
            base = info
        if info != base:
            raise ValueError("schema or runtime drift")
        pages.append(p)
    server.shutdown()
    server.server_close()
    if base is None or len(pages) != 3:
        raise ValueError("need three datasets")
    schema = "\n".join(
        s["alias"] + "(" + ", ".join(c["name"] for c in s["inputs"][0]) + ")"
        for s in base["sources"]
    )
    items = pack["items"]
    if [q["id"] for q in items] != [f"Q{i:02}" for i in range(1, 17)]:
        raise ValueError("unexpected IDs")
    controls = base["controls"] + EXTRA
    for q, control in zip(items, controls, strict=True):
        checks = evaluate(pages, q, control)
        if any(x["status"] != "pass" for x in checks):
            raise ValueError((q["id"], checks))
    if any(
        x["status"] != "wrong" for x in evaluate(pages, items[0], "SELECT -1 AS metric")
    ):
        raise ValueError("negative control")
    print("Controls passed", base["versions"], flush=True)
    if not command:
        return
    with Path(out).open("x") as log:
        for q in items:
            task = prompt(schema, q["question"])
            for attempt in (1, 2):
                proc = subprocess.run(
                    command,
                    input=task,
                    text=True,
                    capture_output=True,
                    timeout=180,
                    check=True,
                )
                raw = proc.stdout
                sql = sql_text(raw)
                runs = (
                    evaluate(pages, q, sql)
                    if sql
                    else [{"status": "format"}] * len(pages)
                )
                failures = sorted({r["status"] for r in runs} - {"pass"})
                row = {
                    "id": q["id"],
                    "attempt": attempt,
                    "prompt": task,
                    "raw": raw,
                    "sql": sql,
                    "runs": runs,
                    "versions": base["versions"],
                    "passed": not failures,
                }
                print(json.dumps(row, ensure_ascii=False), file=log, flush=True)
                print(q["id"], attempt, failures or "PASS", flush=True)
                if not failures:
                    break
                task += f"\n上次回答：{raw}\n未通过：{failures}。format=回答格式，error=执行或比较错误，wrong=值错误，split=两端不同，shape=输出结构错误。请重新检查并只返回修正后的 SQL。"


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        run(
            browser,
            json.loads(Path(sys.argv[1]).read_text()),
            sys.argv[2],
            sys.argv[3:],
        )
        browser.close()
