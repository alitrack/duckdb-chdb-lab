# Hospital SQL evaluation

Run from the repository root after `bash build.sh`. Install Chromium on PATH, Python 3.11+ and Playwright. Keep input packs and logs outside the served web directory. A sample run with a fresh seed uses these commands.

```sh
python3 evaluation/generate.py 42 > cases.json
uv run --with playwright python evaluation/test_eval.py
uv run --with playwright python evaluation/grade.py cases.json -
uv run --with playwright python evaluation/grade.py cases.json answers.jsonl your-model-command
python3 evaluation/score.py answers.jsonl
```

Replace `your-model-command` with a trusted tool-free model CLI that reads one Chinese prompt from stdin and prints its final SQL to stdout. Each call starts fresh. The grader accepts one SELECT with an optional final semicolon and optional SQL fence. Use a controlled environment. The format check is not a SQL sandbox. Only grade trusted local model output. The third command checks all reference queries and a negative control without invoking any model. Each run requires a new log file. Incomplete logs cannot be scored. Logs contain prompts, model answers and computed results. Do not publish raw logs or the evaluation seed.

The first eight prompts revisit the public quiz. The other eight test multi-table selection, grouping and discharge cohorts. All amounts are synthetic, in yuan. Generate a different seed to exercise the same protocol on new rows. See [protocol](seals/hypotheses.md).
