"""Verify all presets against the recorded native engine versions. Run from repo root."""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import chdb
import duckdb

binary = Path(sys.argv[1]).resolve()
con = duckdb.connect()


def chsql(sql):
    return (
        sql
        + (", " if " SETTINGS " in sql else " SETTINGS ")
        + "output_format_json_quote_64bit_integers=0,output_format_json_quote_denormals=1"
    )


def local(sql):
    p = subprocess.run(
        [binary, "local", "--query", sql, "--format", "JSONCompactEachRow"],
        capture_output=True,
        text=True,
        cwd=folder,
        check=False,
        timeout=30,
    )
    if p.returncode:
        raise RuntimeError(p.stderr)
    return json.loads(p.stdout)


def embedded(sql):
    return json.loads(str(chdb.query(sql, "JSONCompactEachRow")))


def duck(sql):
    rows = con.execute(sql).fetchall()
    if len(rows) != 1:
        raise ValueError(rows)
    return list(rows[0])


with tempfile.TemporaryDirectory() as folder:
    versions = [
        duck("select version()")[0],
        local("select version()")[0],
        embedded("select version()")[0],
    ]
    if versions != ["v2.0.1", "26.12.8.12", "26.12.1.1"]:
        raise ValueError(versions)
    print(
        json.dumps({"engines": ["duckdb", "clickhouse", "chdb"], "versions": versions})
    )
    cases = json.loads(Path("web/cases.json").read_text())
    if (
        len(cases) != 50
        or len({i["id"] for i in cases}) != 50
        or sum("fix" in i for i in cases) != 28
    ):
        raise ValueError("Incomplete suite")
    for i in cases:
        x, y = i["native"]
        if (x != y) != ("fix" in i):
            raise ValueError(i["id"])
        for key in ["ch", "fix"]:
            if key not in i:
                continue
            sql = chsql(i[key])
            target = x if key == "fix" else y
            values = [duck(i["duck"]), local(sql), embedded(sql)]
            if values != [x, target, target] or any(
                type(v) is bool for row in values for v in row
            ):
                raise ValueError((i["id"], key, values))
            print(
                json.dumps(
                    {"case": i["id"], "phase": key, "rows": values}, ensure_ascii=False
                )
            )
