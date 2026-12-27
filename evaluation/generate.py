import json
import random
import sys
from collections import Counter
from decimal import Decimal

rng = random.Random(int(sys.argv[1]))
qs = [
    "所有已计费住院的费用合计，每次住院只计一次。",
    "所有已计费住院的次均费用。",
    "含再次入院及未计费的全部住院人次。",
    "2026年1月出院人次。",
    "有费用记录的住院人次，含零元。",
    "所有收费明细的净收入。",
    "执行科室A的净收入。",
    "全院药品净额占全部净收入的比例，返回小数。",
    "至少有一笔药品明细的住院，其整次住院费用合计。每次住院只计一次。",
    "2026年1月出院至少两次的患者人数。",
    "发生过退款的住院中，每次住院全部明细净额的平均值。",
    "从未出现药品明细的已计费住院人次。",
    "2026年1月出院的已计费住院中，跨年入院（2026年以前）的比例，返回小数。",
    "按执行科室分别计算净收入，返回净收入最高的那个金额。",
    "有多个不同执行科室参与收费的住院人次。",
    "按患者汇总所有已计费住院费用，返回累计费用超过300元的患者人数。",
]
items: list[dict] = [
    {
        "id": f"Q{i + 1:02}",
        "question": q,
        "expected": [],
        "tol": "0.000000000001" if i in [1, 7, 10, 12] else "0",
    }
    for i, q in enumerate(qs)
]
fixtures = []
for k, n in enumerate([10, 15, 21]):
    v = []
    lines = []
    dr = set()
    refund = set()
    depts = Counter()
    people = Counter()
    jan = Counter()
    multi = 0
    for i in range(1, n + 1):
        patient = 1 if i in [1, 2] else rng.randint(2, n // 2)
        admitted, discharged = (
            rng.choice(
                [
                    (20260101, 20260118),
                    (20260131, 20260204),
                    (20251220, 20251231),
                    (20251229, 20260131),
                ]
            )
            if i > 2
            else [(20251230, 20260101), (20260105, 20260131)][i - 1]
        )
        if 20260101 <= discharged <= 20260131:
            jan[patient] += 1
        cost = None
        if i % 6:
            parts = (
                [("A", "B", "service", 0)]
                if i % 5 == 0
                else [
                    (
                        rng.choice("ABC"),
                        rng.choice("ABC"),
                        rng.choice(["drug", "service"]),
                        rng.randint(25, 110),
                    )
                    for _ in range(rng.randint(1, 4))
                ]
            )
            if i == 1:
                parts = [
                    ("A", "B", "drug", 90),
                    ("B", "A", "drug", 95),
                    ("B", "B", "service", 40),
                ]
            if i % 3 == 1 and i % 5:
                parts.append((*parts[0][:3], -rng.randint(1, 20)))
            cost = sum(p[3] for p in parts)
            people[patient] += cost
            multi += len({p[0] for p in parts}) > 1
            for a, b, c, x in parts:
                lines.append((i, a, b, c, x))
                depts[a] += x
                if c == "drug":
                    dr.add(i)
                if x < 0:
                    refund.add(i)
        v.append((i, patient, admitted, discharged, cost))
    billed = {i: x for i, _, _, _, x in v if x is not None}
    net = sum(billed.values())
    cross = [
        a < 20260101
        for _, _, a, d, x in v
        if x is not None and 20260101 <= d <= 20260131
    ]
    vals = [
        net,
        Decimal(net) / len(billed),
        len(v),
        sum(jan.values()),
        len(billed),
        sum(x[-1] for x in lines),
        depts["A"],
        Decimal(sum(x[-1] for x in lines if x[3] == "drug")) / net,
        sum(billed[i] for i in dr),
        sum(x >= 2 for x in jan.values()),
        Decimal(sum(billed[i] for i in refund)) / len(refund),
        len(billed.keys() - dr),
        Decimal(sum(cross)) / len(cross),
        max(depts.values()),
        multi,
        sum(x > 300 for x in people.values()),
    ]
    assert vals[0] == vals[5]
    for item, val in zip(items, vals, strict=True):
        item["expected"].append(str(val))

    def csv(h, rows):
        return (
            h
            + "\n"
            + "".join(
                ",".join("" if x is None else str(x) for x in r) + "\n" for r in rows
            )
        )

    fixtures.append(
        {
            "visits": csv("visit,patient,admitted,discharged,cost", v),
            "lines": csv("visit,performed,ordered,category,amount", lines),
        }
    )
print(json.dumps({"fixtures": fixtures, "items": items}, ensure_ascii=False, indent=2))
