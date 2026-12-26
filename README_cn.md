# DuckDB × chDB SQL 实验室

[打开中文用例](https://alitrack.github.io/duckdb-chdb-lab/?lang=zh#left-join) · [English / 本地运行](README.md)

## [本地文件对比](https://alitrack.github.io/duckdb-chdb-lab/local.html?lang=zh)

选择带表头的 UTF-8 逗号分隔 CSV 或 Parquet。两端各自读取同一份文件，表名统一为 `src`。点“试用模拟出院数据”，按科室核对出院人次、次均费用、药品费用占比和平均住院日。将一侧的 `avg(cost)` 改成 `avg(cost)+1` 再运行，随后将绝对容差设为 `1` 复测。

两端各写一条可信 SELECT，使用相同且唯一的结果列名。主键为单列，不能为空或重复，按输出文本精确配对。行序、列序不影响比较。每个不一致单元格和每条单边记录各算一项差异。非键数值按引擎输出的十进制值比较，绝对容差默认为零。同类数值可跨位宽比较。其他不支持的类型请先转为文本。CSV 推断可能丢前导零或改变精度，建议核对两端类型，标识列优先用明确类型的 Parquet。两端都没有结果行时无法验证实际数值。

文件在浏览器本地处理。SQL 没有沙箱隔离，请用脱敏数据，妥善保管包含文件名、SQL 和差异值的报告。刷新或切换语言清空页面。文件和 JSON 报告各限 16 MiB，每端查询结果最多 10000 行、64 列。预览每端前 20 行及前 100 项差异，导出包含全部差异，单边记录按 `names` 顺序排列。需使用支持 JSON 原始数值读取的新版浏览器。

点“两端运行”，查看左连接后行数、非空数、合计和均值。DuckDB 对未匹配金额返回 NULL，ClickHouse 对示例中的非空列填 0。点“运行预设改写”会替换两侧编辑内容，用 `join_use_nulls=1` 重新执行。重置可恢复原始示例。切换用例或语言会丢弃编辑。分享链接只带用例和语言，打开后需手动运行。

可按主题和原始结果筛选 50 个用例。筛选只改变列表，点击用例才替换编辑内容。14 例编辑框 SQL 完全相同但结果不同，14 例使用不同写法且结果不同，另 22 例结果相同。不同写法包含主动选择不同函数或连接方式的对照。28 个改写只对这些输入验证，不能用样例比例推算整体兼容率。

前 14 个用例来自[股票实验](https://github.com/alitrack/stocks-chdb-demo/tree/d6ece78ac947e66315d14f0b6b37d3a5b45092fb#sql-migration-checks)。原生记录只对应原始示例，全部可用 [native.py](native.py) 复测。当前运行使用两个 WASM 引擎，首次运行需下载资源，解压后约 185 MiB。推荐桌面 Chromium。

[用例库](web/cases.json) 可独立读取。`text` 依次存放英文标题、中文标题、英文解释和中文解释。`duck` 与 `ch` 是原始查询，`native` 是 DuckDB 和 ClickHouse 的原生结果行。可选的 `fix` 在 ClickHouse 端执行，期望值为第一行。复测命令见[英文说明](README.md#reuse-the-case-library)。JSON 扩展随站点提供。[首笔费用](https://alitrack.github.io/duckdb-chdb-lab/?lang=zh#first-fee)展示如何保留最早的空值。[重音字母](https://alitrack.github.io/duckdb-chdb-lab/?lang=zh#unicode-case)只处理示例中的 é。

仅输入可信的小型 SELECT，避免敏感数据、内部分号、注释和输出子句。ClickHouse 端会追加 JSON 输出设置。引擎状态持续到刷新，SQL 可能访问外部资源。请显式排序。逐位置比较值，忽略列名和 SQL 类型。数字采用 JS 精度，高精度金额、日期和复杂类型请在两端转文本。超过 100 行或 20 列会报错，此限制在执行后检查，无法限制查询内存和时间。
## [批量迁移体检](https://alitrack.github.io/duckdb-chdb-lab/batch.html?lang=zh)

点击一次运行 50 个原始用例和 28 个改写。每批新建两个引擎，批内复用。改写时会重跑 DuckDB 基准查询。展开查看两端 SQL、结果和错误。单项报错会继续下一项，缺失函数按报错文本识别。

用例文件是 UTF-8 JSON 数组，支持 1 至 100 例，上限 1 MiB。每个 ID 唯一，由英文字母或数字开头，可含点、下划线和连字符，最多 80 个字符。每条 SQL 最多 16000 个 UTF-16 单元。导入会替换当前用例库，点击运行才执行。仅使用可信文件。

```json
[{"id":"length","duck":"SELECT length('杭州A')","ch":"SELECT length('杭州A')","fix":"SELECT lengthUTF8('杭州A')"}]
```

JSON 和 CSV 包含本轮 SQL、版本和实际结果，请妥善保管。历史对比只读取 JSON，不执行其中的查询。可在运行前后导入，按用例 ID 与原始或改写阶段配对。SQL 已变更单独列出。原本一致变为差异或错误、原本差异变为错误都计为新增回归。两端仍然一致但数值一起改变会标为内容变化。错误文本可能随语言和版本变化。JSON 报告上限 16 MiB，超限会停止并禁止导出残缺报告。刷新或切换语言清空本页。
