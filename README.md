# DuckDB × chDB SQL Lab

[Open the lab](https://alitrack.github.io/duckdb-chdb-lab/?lang=en#left-join) · [中文说明](README_cn.md)

Run two editable SELECTs in your browser. Start with LEFT JOIN. Both engines report three rows and a total of 30. The means differ because ClickHouse supplies zero for an unmatched non-nullable amount. Run the preset rewrite to test `join_use_nulls=1`. It replaces both editors with the example and its proposed change. Reset restores the original. Changing example or language discards edits. Links identify a preset and language only. Opening a link never runs SQL.

The 14 examples include six rewrites. The native panel shows recorded defaults for the original examples from [the five-client study](https://github.com/alitrack/stocks-chdb-demo/blob/d6ece78ac947e66315d14f0b6b37d3a5b45092fb/tests/sql_semantics.py). Both native ClickHouse clients returned the same values here. Live results come from DuckDB-WASM and single-threaded chDB-WASM. The first run downloads both engines (about 185 MiB unpacked). Use recent desktop Chromium.

Compare small ordered scalar results by position. Names and SQL types are ignored. Numbers use JS precision, so cast high-precision amounts to text on both sides for exact comparisons. Cast dates and complex values to text as well. Use one trusted SELECT per editor without internal semicolons, comments or output clauses. The app appends JSON settings on ClickHouse. Input checks are simple heuristics. Engines persist until reload and SQL may access external sources. Avoid secrets and untrusted queries. The 100-row, 20-column limit rejects oversized output after execution and cannot bound query memory or time.

## Reproduce on Linux

```sh
bash build.sh
uv run --with playwright python check.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory web
```

Open http://127.0.0.1:8080/. Tests use system Chromium or Playwright Chromium. The build uses curl, GNU tar and sha256sum. It verifies npm archives and all served vendor files against `assets.sha256`. See [module sources](https://github.com/alitrack/stocks-parquet-demo/blob/9d20ff355572e4a0a62c51a8dc74c6c79575e0e0/web/vendor/VENDOR-NOTES.md), [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm) and [chDB-WASM](https://www.npmjs.com/package/chdb-wasm). GitHub Pages publishes `web/` after the asset checks. Browser tests run separately.
