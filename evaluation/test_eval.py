import unittest

from grade import sql_text
from score import score


class Checks(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(sql_text("```sql\nSELECT 1;\n```"), "SELECT 1")
        for text in ["", "SELECT 1; SELECT 2", "DELETE FROM visits", "explanation"]:
            self.assertEqual(sql_text(text), "")

    def test_ledger(self):
        rows = [
            {
                "id": f"Q{i:02}",
                "attempt": 1,
                "runs": [{"status": "pass"}] * 3,
                "passed": True,
            }
            for i in range(1, 17)
        ]
        self.assertEqual(score(rows)["first"], 16)
        for bad in [rows[:-1], rows + [rows[-1]], rows[:15] + [rows[0]]]:
            with self.assertRaises(ValueError):
                score(bad)
        rows.insert(0, dict(rows[0], runs=[{"status": "wrong"}] * 3, passed=False))
        rows[1]["attempt"] = 2
        self.assertEqual(score(rows)["recovered"], ["Q01"])


if __name__ == "__main__":
    unittest.main()
