# DuckDB × chDB SQL 实验室

[打开中文用例](https://alitrack.github.io/duckdb-chdb-lab/?lang=zh#left-join) · [English / 本地运行](README.md)

点“两端运行”，查看左连接后行数、非空数、合计和均值。DuckDB 对未匹配金额返回 NULL，ClickHouse 对示例中的非空列填 0。点“运行预设改写”会替换两侧编辑内容，用 `join_use_nulls=1` 重新执行。重置可恢复原始示例。切换用例或语言会丢弃编辑。分享链接只带用例和语言，打开后需手动运行。

可按主题和原始结果筛选 50 个用例。筛选只改变列表，点击用例才替换编辑内容。14 例编辑框 SQL 完全相同但结果不同，14 例使用不同写法且结果不同，另 22 例结果相同。不同写法包含主动选择不同函数或连接方式的对照。28 个改写只对这些输入验证，不能用样例比例推算整体兼容率。

前 14 个用例来自[股票实验](https://github.com/alitrack/stocks-chdb-demo/tree/d6ece78ac947e66315d14f0b6b37d3a5b45092fb#sql-migration-checks)。原生记录只对应原始示例，全部可用 [native.py](native.py) 复测。当前运行使用两个 WASM 引擎，首次运行需下载资源，解压后约 185 MiB。推荐桌面 Chromium。

[用例库](web/cases.json) 可独立读取。`text` 依次存放英文标题、中文标题、英文解释和中文解释。`duck` 与 `ch` 是原始查询，`native` 是 DuckDB 和 ClickHouse 的原生结果行。可选的 `fix` 在 ClickHouse 端执行，期望值为第一行。复测命令见[英文说明](README.md#reuse-the-case-library)。JSON 扩展随站点提供。[首笔费用](https://alitrack.github.io/duckdb-chdb-lab/?lang=zh#first-fee)展示如何保留最早的空值。[重音字母](https://alitrack.github.io/duckdb-chdb-lab/?lang=zh#unicode-case)只处理示例中的 é。

仅输入可信的小型 SELECT，避免敏感数据、内部分号、注释和输出子句。ClickHouse 端会追加 JSON 输出设置。引擎状态持续到刷新，SQL 可能访问外部资源。请显式排序。逐位置比较值，忽略列名和 SQL 类型。数字采用 JS 精度，高精度金额、日期和复杂类型请在两端转文本。超过 100 行或 20 列会报错，此限制在执行后检查，无法限制查询内存和时间。
