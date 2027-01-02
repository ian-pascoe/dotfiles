# Review fast-paths

Use one of these in place of dual-axis `code-review` subagents only when the diff matches it; otherwise run full dual-axis `code-review`.

- **Trivial standalone change fast-path**: when the entire diff is pure formatting, typo/copy-only doc edits, or a single-file deletion touching zero executable code or config, skip spawning dual-axis review subagents — inspect the diff directly in-thread against Standards and Spec, confirm checks are green, and proceed.
- **Small fix re-review fast-path**: after Cycle 1, when a fix cycle only makes small, localized fixes (no new seams or behavioural scope changes), write `git diff <previous-reviewed-sha>...HEAD` to a delta diff file and run a single delta review pass that reads that file and checks both **Standards** and **Spec** (including resolution of Cycle 1 blockers), using a lower or medium effort tier per the harness's or environment's configured model/effort-tier guidance where supported. Run full dual-axis `code-review` on Cycle 1 and on non-trivial fix cycles.
