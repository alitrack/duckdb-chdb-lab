# DuckDB × chDB SQL 实验室

[打开中文用例](https://alitrack.github.io/duckdb-chdb-lab/?lang=zh#left-join) · [English / 本地运行](README.md)

点“两端运行”，查看左连接后行数、非空数、合计和均值。DuckDB 对未匹配金额返回 NULL，ClickHouse 对示例中的非空列填 0。点“运行预设改写”会替换两侧编辑内容，用 `join_use_nulls=1` 重新执行。重置可恢复原始示例。切换用例或语言会丢弃编辑。分享链接只带用例和语言，打开后需手动运行。

14 个用例中有 6 个提供预设改写。页面的原生记录是[上轮五端实测](https://github.com/alitrack/stocks-chdb-demo/tree/d6ece78ac947e66315d14f0b6b37d3a5b45092fb#sql-migration-checks)的默认结果，仅供原始示例参考。当前运行使用两个 WASM 引擎，首次运行需下载资源，解压后约 185 MiB。推荐桌面 Chromium。

仅输入可信的小型 SELECT，避免敏感数据、内部分号、注释和输出子句。ClickHouse 端会追加 JSON 输出设置。引擎状态持续到刷新，SQL 可能访问外部资源。请显式排序。逐位置比较值，忽略列名和 SQL 类型。数字采用 JS 精度，高精度金额、日期和复杂类型请在两端转文本。超过 100 行或 20 列会报错，此限制在执行后检查，无法限制查询内存和时间。
