# Fast mode

Use fast mode only when explicitly asked (such as via `fast-land` or "fast land") and the change is **small and low-risk**: typos, config or doc tweaks, or small localized fixes.

- **Auto-escalate to full `landing`**: if the diff touches auth, security, billing, migrations or schemas, public API contracts, UI surfaces needing `validating-ui`, or is non-trivial or ambiguous, drop fast mode immediately and run the full `landing` cycle (recording the switch in the ledger).
- **Build**: apply the localized edit directly (skip `tdd` when no new behaviour needs tests), honor `docs/agents/testing.md` if present, and run **targeted checks only** (touched tests, single-package typecheck, changed-file lint/format). Commit only touched paths.
- **Review (in-thread self-check)**: skip dual-axis `code-review` subagents; inspect `git diff origin/<target>...HEAD` directly in-thread against repo standards and the request, confirming eligibility still holds and targeted checks are green.
- **Open the PR**: push the checked head, open the PR, and post a brief fast-mode check note naming the exact head SHA, eligibility basis, and targeted checks run in place of a full review report.
- **Pass checks & Merge**: run **Pass checks** and **Merge** unchanged; the fast-mode check note naming the current head SHA satisfies the review report gate.
