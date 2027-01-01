import sys
import unittest
from unittest.mock import patch

from timed import ask, attempt, score


class Timed(unittest.TestCase):
    def test_process(self):
        self.assertEqual(
            ask([sys.executable, "-c", "import time;time.sleep(1)"], "", 0.05)[1],
            "timeout",
        )
        self.assertEqual(
            ask([sys.executable, "-c", "raise SystemExit(7)"], "")[1], "exit:7"
        )

    def test_continue(self):
        items = [{"id": f"Q{i:02}", "question": "test"} for i in range(1, 17)]
        replies = [
            ("", "timeout", 180),
            ("", "exit:1", 2),
            ("", "", 1),
            ("", "timeout", 180),
        ] + [("SELECT 1", "", 1)] * 13
        with (
            patch("timed.ask", side_effect=replies),
            patch("timed.evaluate", return_value=[{"status": "pass"}] * 3),
        ):
            rows = list(attempt(items, [], [], ""))
        self.assertEqual(score(rows)["final"], 13)
        self.assertEqual(score(rows)["timeouts"], ["Q01", "Q03"])
        for bad in [
            rows[:-1],
            rows + [rows[-1]],
            rows[:1] + [rows[0]] + rows[2:],
            [dict(rows[0], passed=True)] + rows[1:],
        ]:
            with self.assertRaises(ValueError):
                score(bad)


if __name__ == "__main__":
    unittest.main()
