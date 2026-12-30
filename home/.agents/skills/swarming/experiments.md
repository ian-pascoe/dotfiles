# Experiment and eval sweeps

Disclosed reference for [`swarming`](SKILL.md) when running ablations, config matrices, benchmark evaluations, or model/prompt comparisons. Apply these rules alongside `SKILL.md`'s trust boundary, `pass-<k>/manifest.md`, wave scheduling, and blind synthesis.

## 1. Choose the sweep shape

Pick one shape and record it in `pass-<k>/manifest.md`:

- **Ablation / config matrix**: vary one hypothesis, parameter, prompt, or model per shard over the same fixed eval slice, paired against one pinned control baseline.
- **Sharded benchmark**: run one fixed configuration across disjoint, explicit `sample_id` slices (enumerated up front in `manifest.md`), merging per-sample outcomes globally during synthesis.

## 2. Pin a clean-room baseline and isolate candidates

Before fanning out candidate shards:

1. Pin the unmodified control baseline (`baseline_id`, commit SHA, eval slice hash, and fixed trial/token/time budget) in `pass-<k>/manifest.md` and run it under the exact same harness as candidates.
2. Lock the evaluator, scorers, and **copied** datasets read-only to workers (copy data into the shard's read-only input path; avoid symlinks into mutable or repo-tracked directories).
3. Run each candidate in a fresh, isolated worktree or sandbox with **no prior-trial git history** so workers cannot peek at prior solutions, sibling variants, or future commits.
4. Assign a fresh `run_id` and disable response or eval caching (`--no-cache` or equivalent) on every variance repeat.
5. Offload heavy builds, training, or eval runs to remote sandboxes when the environment provides one.

Done when `manifest.md` pins the baseline reference and budget, evaluators and copied datasets are read-only, and every candidate has an isolated workspace.

## 3. Shard result schema

Require every worker to write a compact structured summary to `pass-<k>/shard-<nn>.md` and spill raw diffs, stdout logs, and full transcripts to `pass-<k>/evidence-<nn>/`. Every shard record includes:

- `variant_id`, `baseline_ref`, and `slice_id`
- `primary_metric` (with direction: higher-is-better or lower-is-better) and `delta_vs_baseline`
- `n_trials` separating `completed` trials from `infra_error` trials (keep infrastructure failures separate from `0%` task scores)
- uncertainty: paired SE or Wilson CI for binary/accuracy metrics, and both `pass@k` and `pass^k` when measuring stochastic reliability across repeats
- `budget_used` (wall time, tokens, or cost against the pinned budget)
- `status`: `keep | discard_null | inconclusive | crash | infra_error`
- paths to `diff`, `log`, and `transcript` files in `pass-<k>/evidence-<nn>/`

## 4. Synthesizer anti-gaming audit

In Stage 3, synthesizers inspect actual candidate diffs, execution logs, and sampled transcripts—never headline scores alone:

- Audit for reward hacking: edits to tests, scorers, timers, or harnesses; git-history peeking; train/eval leakage; or post-hoc seed/slice cherry-picking.
- Separate **invalidated runs** (gaming, leakage, or broken harness) from **valid negative/null results** (`discard_null`), and retain every valid null result in the consolidated report so later passes avoid re-testing dead ends.
- For sharded benchmarks, recompute global metrics, paired deltas, and uncertainty intervals directly from per-sample logs rather than averaging shard means.

Done when every surviving `keep` candidate has audited diff/log/transcript evidence, invalidated runs are separated from valid nulls, and all valid null results are retained.

## 5. Ratchet and budget stopping rule

Replace the bug-hunt fixed-point loop with a pre-registered ratchet:

- Stop when the pre-registered trial/token/time budget is exhausted, the target metric threshold is met with statistical separation from baseline, or consecutive rounds plateau within the measurement noise floor.
- Apply a **simplicity tie-breaker**: `keep` simpler code or config at equal metric performance, and `discard_null` added complexity that yields only noise-level gains.
