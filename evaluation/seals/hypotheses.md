# Hospital SQL pilot 1

Compare Qwen3.8-27B and Qwen4-35B-A3B as served, one pass per model, without a directional prediction. Test whether one failure-only retry recovers any questions. Evaluate both independently in Q01–Q16 order with pi 1.10.0, thinking off, no tools, context files, extensions, skills, sessions, prompt templates or MCP, provider sampling defaults, system prompt `Return only SQL.`. Equal weight. Rank by first-pass count and separately by final count. Equal counts tie. No latency or population inference.

Q01–08 reuse public concepts. Q09–16 are additional author-designed questions. All use three new synthetic fixtures withheld from the model. No external blind split. Pack SHA-256 `1b63826af33e8b3636407ac633c8b23c0c82fc32fadd7add76ef2b71268b1d77`. Only schema, semantics and one question enter the first prompt. On failure resend the prompt with the raw answer and failure categories once. No rows, actual values, reference SQL, or expected outputs in feedback.

One numeric metric must match in both engines and against controls on every fixture. Absolute tolerance 1e-12 for Q02, Q08, Q11 and Q13, zero otherwise. Invalid format, execution errors, shape errors, splits and wrong answers fail. Empty stdout counts as a format failure. On CLI timeout, nonzero exit or infrastructure interruption preserve logs, discard that incomplete model run and restart that model from Q01 with a new log. Never merge partial runs. Verify the assets manifest and implementation hashes before and after. The ledger counts CLI invocations, not internal transport retries.

## Sealed file hashes (2026-12-27 03:36:18 UTC)

- evaluation/generate.py: 1b8ed87d9dbb84fdacbc0c29aa6d7525de7939eb2b00164db70d8a0a29f05c5c
- evaluation/grade.py: 366aba264d569d0eb8569cb7b18e62eedce55de91b11cca8bacbb9a1f5ef3a92
- evaluation/score.py: e567f3c5b85d8ea62ae814fe04c3e1af052439d14c45d863da13931e3bf26d66
- evaluation/test_eval.py: 50be768dcc572797f4a6e7006d75f792c1d5b385f80b9dc21d37c84be71d7c37
- web/exam.mjs: 0957129c719b8a83c4989fd0ac82fb80a5fb76e3a32352b44cb567b0abb2e3b0
- web/engine.js: ab341d764bd94676b4e4164d9375f178c75312a7174cc50b13791bddfb289585
- web/files.js: 3d418d64c371529e67f7b86d089192e93d14bd8878425e2e09b5b631f743c7a3
- web/compare.mjs: a80722e63fd377335d186d06dc8b729122e0ddb4c04120a1c55586d0ca773086
- web/quiz.html: a452318cdebe8760f35e314c9954d4f5f3929f3035ecc881caf6d1d77c19a5c7
- web/quiz.js: 13f6e2b73589a9c7456d6eda365747b138ba0806afd7c4975359e287d4ea6b5c
- assets.sha256: 22e372c65385ce4a6d98f02063936707128d634ee478273df7e47ab371609b9c
- build.sh: de28d5df5e4fdd147d93bae2cac1a80d9c5f01a35db4f26725e20364fb6ff208
