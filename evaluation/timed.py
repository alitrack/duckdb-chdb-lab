"""Pilot 2. Reuse the sealed browser controls and SQL checks from pilot 1."""

import json
import math
import shutil
import subprocess
import sys
import time
from pathlib import Path

from grade import evaluate, prompt, run, sql_text
from playwright.sync_api import sync_playwright


def ask(command, task, timeout=180):
    start = time.monotonic()
    try:
        proc = subprocess.run(
            command,
            input=task,
            text=True,
            capture_output=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return "", "timeout", time.monotonic() - start
    reason = f"exit:{proc.returncode}" if proc.returncode else ""
    return proc.stdout, reason, time.monotonic() - start


def attempt(items, pages, command, schema):
    for q in items:
        task = prompt(schema, q["question"])
        for turn in (1, 2):
            raw, reason, elapsed = ask(command, task)
            sql = "" if reason else sql_text(raw)
            runs = evaluate(pages, q, sql) if sql else []
            failures = (
                sorted({r["status"] for r in runs} - {"pass"})
                if sql
                else [reason or "format"]
            )
            yield {
                "id": q["id"],
                "attempt": turn,
                "prompt": task,
                "raw": raw,
                "sql": sql,
                "runs": runs,
                "failures": failures,
                "passed": not failures,
                "cli_seconds": elapsed,
            }
            if reason or not failures:
                break
            task += f"\n上次回答：{raw}\n未通过：{failures}。format=回答格式，error=执行或比较错误，wrong=值错误，split=两端不同，shape=输出结构错误。请重新检查并只返回修正后的 SQL。"


def score(rows):
    index = 0
    first = []
    final = []
    timeouts = []
    exits = []
    for i in range(1, 17):
        key = f"Q{i:02}"
        for turn in (1, 2):
            if index >= len(rows):
                raise ValueError("incomplete")
            r = rows[index]
            index += 1
            elapsed = r["cli_seconds"]
            if (
                (r["id"], r["attempt"]) != (key, turn)
                or not math.isfinite(elapsed)
                or elapsed < 0
            ):
                raise ValueError(key)
            states = [x["status"] for x in r["runs"]]
            failures = r["failures"]
            if r["passed"] is not (not failures):
                raise ValueError(key)
            if not states:
                if r["sql"] or len(failures) != 1:
                    raise ValueError(key)
                if failures == ["timeout"]:
                    timeouts.append(key)
                    break
                if failures[0].startswith("exit:") and int(failures[0][5:]) != 0:
                    exits.append(key)
                    break
                if failures != ["format"]:
                    raise ValueError(key)
            elif (
                not r["sql"]
                or len(states) != 3
                or not set(states) <= {"pass", "wrong", "split", "shape", "error"}
                or failures != sorted(set(states) - {"pass"})
            ):
                raise ValueError(key)
            if not failures:
                if turn == 1:
                    first.append(key)
                final.append(key)
                break
    if index != len(rows):
        raise ValueError("extra rows")
    return {
        "questions": 16,
        "calls": index,
        "first": len(first),
        "final": len(final),
        "recovered": sorted(set(final) - set(first)),
        "timeouts": timeouts,
        "cli_errors": exits,
        "cli_seconds": sum(r["cli_seconds"] for r in rows),
    }


class Pages:
    def __init__(self, browser):
        self.browser = browser
        self.pages = []

    def new_page(self, **options):
        p = self.browser.new_page(**options)
        self.pages.append(p)
        return p


def main():
    if len(sys.argv) == 2:
        print(
            json.dumps(
                score(
                    [
                        json.loads(line)
                        for line in Path(sys.argv[1]).read_text().splitlines()
                    ]
                )
            )
        )
        return
    if len(sys.argv) < 4:
        raise SystemExit("timed.py CASES LOG COMMAND... or timed.py LOG")
    pack = json.loads(Path(sys.argv[1]).read_text())
    schema = "\n".join(
        name + "(" + csv.splitlines()[0].replace(",", ", ") + ")"
        for name, csv in pack["fixtures"][0].items()
    )
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        collector = Pages(browser)
        run(collector, pack, None, [])
        rows = []
        with Path(sys.argv[2]).open("x") as log:
            for row in attempt(pack["items"], collector.pages, sys.argv[3:], schema):
                print(json.dumps(row, ensure_ascii=False), file=log, flush=True)
                print(
                    row["id"],
                    row["attempt"],
                    row["failures"] or "PASS",
                    round(row["cli_seconds"], 2),
                    flush=True,
                )
                rows.append(row)
        print(json.dumps(score(rows)))
        browser.close()


if __name__ == "__main__":
    main()
