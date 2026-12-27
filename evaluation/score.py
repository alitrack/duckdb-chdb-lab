"""Check the ordered attempt ledger and summarize grader verdicts."""

import json
import sys
from pathlib import Path


def score(rows):
    first, final, cursor = [], [], 0
    for number in range(1, 17):
        key = f"Q{number:02}"
        for turn in (1, 2):
            if cursor >= len(rows):
                raise ValueError("incomplete ledger")
            row = rows[cursor]
            cursor += 1
            states = [r["status"] for r in row["runs"]]
            if (
                (row["id"], row["attempt"]) != (key, turn)
                or len(states) != 3
                or not set(states)
                <= {"pass", "wrong", "error", "shape", "split", "format"}
            ):
                raise ValueError(key)
            ok = states == ["pass"] * 3
            if row["passed"] is not ok:
                raise ValueError("verdict mismatch")
            if ok:
                if turn == 1:
                    first.append(key)
                final.append(key)
                break
    if cursor != len(rows):
        raise ValueError("extra records")
    return {
        "questions": 16,
        "calls": cursor,
        "first": len(first),
        "final": len(final),
        "recovered": sorted(set(final) - set(first)),
    }


if __name__ == "__main__":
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
