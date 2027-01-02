# Implementer brief

Spawn each ready ticket's **implementer** as a fresh subagent at the planned implementer model and effort tier, in its own worktree on a new branch `<ticket>-<slug>`, cut from `origin/<default>` right after a `git fetch`, or from its in-lane blocker's branch when stacking (targeting that branch for its PR).

Use the harness's native worktree and subagent primitives: T3 Code `delegate_task` (passing `isolation: "worktree"` when a separate checkout is wanted; never create a child's checkout in the shell), Antigravity `invoke_subagent`, or OpenCode subagents. Where the primitive doesn't provision the worktree, create it before dispatch; never reuse another lane's checkout.

Brief the implementer with:

- **Context**: the resolved code host, ticket link/details, agreed seams, and lane plan.
- **What to run**: `landing`'s **Start** and **Build**, then `validating-ui` (using the PR's target as the fixed point) if the diff changes UI. Stop there even if an open PR exists, and report back the branch, head SHA, any UI report, evidence directory, and open UI blockers.
- **Machine resources & subagents**: forward the environment's machine-resources and targeted-check rules (e.g., touched test files one per run, single-package typecheck, and changed-file lint/format where parallel lanes contend or environment rules leave full suites to CI), and forward both model/effort-tier and machine-resources guidance to any subagents it spawns (such as `validating-ui`'s subagents).
- **Fix rounds**: fix findings and check failures sent back, rerunning `validating-ui` only on surfaces touched by UI fixes, and report each fix.
- **Hard boundaries**: hold every push until the orchestrator confirms the diff passed review and names the approved head SHA (when it can't read the worktree, push each head for review to `wip/<ticket>` instead, for the orchestrator to fetch); then run **Open the PR** pushing that exact head to its branch, leaving the review report to the orchestrator. **Never watch/block on CI or merge** — return the PR URL, head SHA, and check/review state.
- **Escalations & friction**: bring decisions that would escalate to the orchestrator (the orchestrator makes the call), and attach new friction log entries (`closing-the-loop`) to every report.
