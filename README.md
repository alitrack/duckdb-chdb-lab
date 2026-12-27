# DuckDB × chDB SQL Lab

[Open the lab](https://alitrack.github.io/duckdb-chdb-lab/?lang=en#left-join) · [中文说明](README_cn.md)

## [Grade hospital SQL](https://alitrack.github.io/duckdb-chdb-lab/quiz.html?lang=en)

Run **Grade all** on the faulty queries, then **Load reference SQL** and grade again. Edit one shared SELECT per question, returning one non-null numeric `metric`. The editor accepts an optional final semicolon and rejects internal semicolons. Run only trusted SQL. Switching language or loading a preset discards edits.

Eight points cover joins, denominators, counting units, dates, missing values, refunds, attribution and aggregation. Both engines must agree with each other and the independent controls on both public fixtures. Mean and ratio allow absolute error 1e-12, others require exact values. A pass covers these examples only. Topic labels describe seeded faults. They cannot diagnose arbitrary SQL. Reports include edited SQL and synthetic inputs. After building, run `uv run --with playwright python check_quiz.py` with Chromium.

## [Hospital templates](https://alitrack.github.io/duckdb-chdb-lab/multi.html?lang=en#hospital)

Choose all eight or one case. Click **Load faults** → **Run current plan**, then repeat with **Load baseline**. Loading replaces the plan, files and expectations. Expand the sample to see the original CSV and assumptions. Both engines use the same SQL. Only the data changes between runs. The expected values are fixed independently in [hospital.mjs](web/hospital.mjs).

Try discharges, cost per discharge, drug share, length of stay, department revenue, charge lines, insurance or monthly reconciliation. Moving 100 yuan between departments preserves the total while both department checks fail. These synthetic January 2026 examples use yuan and illustrative definitions. The charge check uses a fixed visit list (1, 2). Review definitions, keys and controls before reuse. After building, run `uv run --with playwright --with duckdb python check_hospital.py`.

## [Business acceptance](https://alitrack.github.io/duckdb-chdb-lab/multi.html?lang=en)

Select **Try a shared error**, then **Run all**. The synthetic original queries both bill department A for 400. Independent expected rows specify 300. The summary also totals 700 against 600 in the source. The rewrite corrects only chDB. The original remains part of the verdict.

Open Independent expected results to edit, import or save a separate JSON file (1 MiB). Use one entry per case and at least one full expected row with unique keys. Use strings or null, including quoted decimal numbers. Comparison uses each result's types and configured tolerances. Use independently verified values. Reloading a plan clears expectations. The report includes them.

```json
{
  "cases": [{
    "id": "bill",
    "expected": [{"dept":"A","billed":"300"},{"dept":"B","billed":"300"}],
    "rules": [{"column":"billed","min":"0","detail":["visits","cost"]}]
  }],
  "joins": [{"parent":["visits","id"],"child":["payments","visit_id"]}]
}
```

Optional numeric rules accept inclusive `min` and `max` strings and `integer: true`. Null violates numeric rules. `detail` compares the exact result sum with the entire mapped detail column on each engine. Empty or null-containing totals fail. Source checks read up to 10,000 rows and 64 referenced columns per table, with an error on overflow. Use ASCII identifiers for these columns.

Each declared single-column join checks exact key text, empty keys, duplicate parent keys and orphan child keys. Multiple children indicate potential fanout, a warning alone. Counts sum both engines. Passing requires all original and rewrite phases to agree with each other across engines and with the supplied expectations within tolerance, no rule failures, data errors or execution errors. Without expectations the page only compares engines. Run `node accept_test.mjs` and `uv run --with playwright --with duckdb python check_accept.py` after building.

## [Multi-table checks](https://alitrack.github.io/duckdb-chdb-lab/multi.html?lang=en)

Load the synthetic JOIN demo and run all. It intentionally compares different SQL. A bill with two payments raises the joined total from 300 to 400. Explicitly substituting zero for a missing payment changes NULL to zero. Both rewrites match on these fixtures. Shared mistakes in both queries still require an independent expected result.

Map 1–8 CSV or Parquet files (16 MiB combined) to unique ASCII identifiers. Use matching result names and comma-separated nonempty unique key columns such as `dept,period`. Every tuple must be unique on each side. Set `{"cost":"0.01","days":"0"}` to override the default absolute tolerance for numeric non-key fields. Values are decimal strings. Query errors are recorded per phase. File registration errors stop the run.

Save a `dc-plan/1` JSON plan to reuse queries, aliases, filenames, keys and tolerances. Reopening a plan clears files. Select replacements by alias. Opening a batch case array keeps the mapped tables and replaces cases. Add `key`, `tol` and `fields` if needed (defaults `id`, `0` and `{}`). Each query needs a keyed result, so adapt scalar presets first. Original and optional `fix` run separately. Limits are 100 cases, 1 MiB per plan, 10,000 rows × 64 columns per side and 16 MiB per report. Preview shows up to 100 changes per phase. `dc-multi/1` reports include all differences, SQL, filenames, types, engine versions and errors. They use a separate format from batch history. Protect both files and use trusted SQL with de-identified data.

Run `node multi_test.mjs` and `uv run --with playwright --with duckdb python check_multi.py` after building.

## [Compare a local file](https://alitrack.github.io/duckdb-chdb-lab/local.html?lang=en)

Choose a comma-separated UTF-8 CSV with headers or a Parquet file. Both engines independently read the same bytes as `src`. Try the synthetic discharge example, then change `avg(cost)` to `avg(cost)+1` on one side. Run again with absolute tolerance `1`. The example compares discharge counts, mean cost, drug cost share and mean length of stay by department.

Use one trusted SELECT per side with identical unique output names. Set a single nonblank unique result key. Keys use exact rendered text, never tolerance. Row and column order do not matter. One difference means a changed cell or one unmatched row. Numeric non-key cells use exact decimal comparison of engine output with optional absolute tolerance (default zero). Type families are checked separately from type spellings. Cast unsupported types to text. CSV inference can drop leading zeros or change precision. Check both schemas and prefer typed Parquet for identifiers. An empty pair provides no evidence about actual values.

The page processes files locally. SQL is not sandboxed. Use de-identified files and protect exports containing filenames, SQL and values. Reloading or changing languages resets the page. Limits are 16 MiB per file and JSON report, 10,000 rows and 64 columns per query result. Preview shows 20 rows per engine and 100 differences. Export includes all differences, with unmatched rows in `names` order. Run in a recent browser with JSON reviver source support. After building, run `node local_test.mjs` and `uv run --with playwright --with duckdb python check_local.py` with Chromium installed.

Run two editable SELECTs in your browser. Start with LEFT JOIN. Both engines report three rows and a total of 30. The means differ because ClickHouse supplies zero for an unmatched non-nullable amount. Run the preset rewrite to test `join_use_nulls=1`. It replaces both editors with the example and its proposed change. Reset restores the original. Changing example or language discards edits. Links identify a preset and language only. Opening a link never runs SQL.

Filter 50 curated cases by topic and original result. In 14 cases identical editor SQL yields different values. In 14 others different expressions yield different values, including deliberately different choices such as ANY vs ordinary JOIN. The remaining 22 agree. The 28 rewrites target the DuckDB row for these inputs only. This sample cannot estimate compatibility. Filters change the list and leave the current editors intact.

The first 14 presets come from the [stock study](https://github.com/alitrack/stocks-chdb-demo/blob/d6ece78ac947e66315d14f0b6b37d3a5b45092fb/tests/sql_semantics.py). All 50 native reference rows can be checked with `native.py`. Both native ClickHouse clients returned the same values here. Live results come from DuckDB-WASM and single-threaded chDB-WASM. The first run downloads both engines (about 185 MiB unpacked). Use recent desktop Chromium.

Compare small ordered scalar results by position. Names and SQL types are ignored. Numbers use JS precision, so cast high-precision amounts to text on both sides for exact comparisons. Cast dates and complex values to text as well. Use one trusted SELECT per editor without internal semicolons, comments or output clauses. The app appends JSON settings on ClickHouse. Input checks are simple heuristics. Engines persist until reload and SQL may access external sources. Avoid secrets and untrusted queries. The 100-row, 20-column limit rejects oversized output after execution and cannot bound query memory or time.

## Reuse the case library

[web/cases.json](web/cases.json) is a standalone UTF-8 array. Each entry has `id`, `topic`, `text` (English and Chinese titles followed by both explanations), `duck` and `ch` SQL, and two `native` rows in DuckDB and ClickHouse order. Run optional `fix` on ClickHouse against the first row. For instance [first fee](https://alitrack.github.io/duckdb-chdb-lab/?lang=en#first-fee) preserves a missing first observation with `RESPECT NULLS`. The [accented letter](https://alitrack.github.io/duckdb-chdb-lab/?lang=en#unicode-case) example only maps é because this chDB-WASM build lacks `upperUTF8`. The JSON extension for DuckDB v1.4.3 is hash-checked and served locally.

To reproduce the three native clients with ClickHouse 26.12.8.12, run from this directory. Each JSONL record after the version header gives one case and phase (`ch` or `fix`) with three observed rows. A mismatch stops the command.

```sh
uv run --python 3.12 --with duckdb==2.0.1 --with chdb==4.6.0 --with chdb-core==26.12.0 python native.py /path/to/clickhouse > results.jsonl
```

## [Batch checks](https://alitrack.github.io/duckdb-chdb-lab/batch.html?lang=en)

Run all 50 originals and 28 rewrites with one click. Each batch opens fresh engines and shares them across its cases. Each rewrite reruns DuckDB and compares with the revised ClickHouse query. Expand a row for actual SQL, results or errors. Missing functions are inferred from diagnostic text. One failed query does not stop the queue.

Import an optional UTF-8 JSON array (1–100 unique cases, ≤1 MiB). IDs start with a letter or digit and contain up to 80 ASCII letters, digits, dots, underscores or hyphens. Each query allows up to 16,000 UTF-16 units. The checks do not sandbox SQL. Inspect files before running them. Imported cases replace the active library until reset or reload.

```json
[{"id":"length","duck":"SELECT length('杭州A')","ch":"SELECT length('杭州A')","fix":"SELECT lengthUTF8('杭州A')"}]
```

JSON and CSV export the current run with engine versions, SQL and observed data. Keep sensitive exports private. Reload a JSON report (≤16 MiB) as a baseline, before or after running. Reports are compared locally by ID and phase. A changed query is flagged separately. A prior match becoming a mismatch or error, or a difference becoming an error, counts as a regression. A match with different values on both sides counts as changed. Error text can vary by language and version. Reloading or switching languages clears the page. Oversize JSON stops the batch without a partial export.

## Reproduce on Linux

```sh
bash build.sh
node test.mjs
uv run --with playwright python check.py
uv run --with playwright python check_batch.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory web
```

Open http://127.0.0.1:8080/. Tests use system Chromium or Playwright Chromium. The build uses curl, GNU tar and sha256sum. It verifies npm archives and all served vendor files against `assets.sha256`. See [module sources](https://github.com/alitrack/stocks-parquet-demo/blob/9d20ff355572e4a0a62c51a8dc74c6c79575e0e0/web/vendor/VENDOR-NOTES.md), [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm) and [chDB-WASM](https://www.npmjs.com/package/chdb-wasm). GitHub Pages publishes `web/` after the asset checks. Browser tests run separately.
