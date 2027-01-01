# Hospital SQL pilot 2

Pilot 1 remains archived at c33f83e. Both interrupted 27B runs stopped at Q08. The 35B run recovered Q12. These observations motivated the change. Never combine pilot scores.

Use all 16 prompts again with three fresh synthetic fixtures. Pack SHA-256 `287fad178f4fe3dfa29159731a7966e15e3a6d35fc4e244b4ccd1477f9796be3`. The questions are known. Only the input rows are new. Do not infer transfer to unseen question types.

Run Qwen3.8-27B and Qwen4-35B-A3B independently in Q01–Q16 order with the same CLI settings, prompts, feedback and numeric grading as pilot 1. Preflight each deployment with a trivial SELECT. An unavailable deployment is pending and cannot be ranked. Allow offline replay of existing SQL as a separately labeled regression check. Rank first-pass and final correct counts separately with equal weights and ties allowed. No speed ranking.

The limit stays at 180 seconds per CLI invocation. Timeout or nonzero exit ends that question immediately with zero credit. Record the reason and monotonic wall time from CLI launch through completion or timeout cleanup, excluding SQL grading. Discard incomplete stdout on timeout. Other first failures get one correction. Record both attempts. Keep all 16 questions in the denominator. Abort on grader infrastructure failure or missing executable and preserve the incomplete log. Restart that model with a new file only. Reject incomplete or reordered ledgers.

Use `uv run --with playwright python evaluation/timed.py cases.json timed.jsonl your-model-command` after the setup in the [evaluation guide](../README.md). Pass the log as the sole argument to validate and rescore. Use only trusted local commands and output. Raw ledgers contain prompts and model answers.
Reproduce the pack with `python3 evaluation/generate.py 771253 > cases.json`. Use the [pilot 1 configuration](../seals/hypotheses.md) for both arms. Verify assets and both seals before and after each run.

Before any model ran, preflight rejected an initial manifest computed from text without terminal newlines. The corrected manifest below uses file bytes.

## Sealed file hashes (2027-01-01 12:23:32 UTC)

- evaluation/timed.py: 48141b2eeaf61f9cb7e4a38170284fb69b4ef4b6adff9966486edfbaa556ee70
- evaluation/test_timed.py: b0652dd51ab0e3b79d9cea374933d280d46868bdc066c64acbb2ba06fee6211d
- evaluation/seals/hypotheses.md: c7109f7fd50d303c0e8c37fefff7699431965bd353f4824c0e1014ea13139727
