---
name: landing
description: Build, review, open a PR, and merge a change once checks pass; supports fast mode for small, low-risk changes. Use when asked to land, fast land, or merge a change.
---

Land the **change** the user approved: a ticket they name, or the plan just settled in the conversation. It is **landed** when its PR is merged into the default branch and its tickets are closed.

Run `code-host`, `tdd`, `code-review`, `validating-ui`, `pr`, and `closing-the-loop` where named, and decide along the way under `escalating-to-user`; each holds except where this skill overrides it.

Global invariants:

- **3-cycle cap**: each round of fixes for review or checks is one cycle. After three cycles, stop fixing, hold the change, and escalate. (Rebases are not fix cycles.)
- **Friction log**: record friction from the start of the run, as `closing-the-loop` defines it.
- **No unreviewed pushes**: every diff — including every later fix — passes **Review** before any push carries it. In fast mode, the in-thread self-check satisfies this invariant.

## Fast mode

Use fast mode only when explicitly asked (such as via `fast-land` or "fast land") and the change is **small and low-risk**: typos, config or doc tweaks, or small localized fixes.

- **Auto-escalate to full `landing`**: if the diff touches auth, security, billing, migrations or schemas, public API contracts, UI surfaces needing `validating-ui`, or is non-trivial or ambiguous, drop fast mode immediately and run the full `landing` cycle (recording the switch in the ledger).
- **Build**: apply the localized edit directly (skip `tdd` when no new behaviour needs tests) and run **targeted checks only** (touched tests, single-package typecheck, changed-file lint/format). Commit only touched paths.
- **Review (in-thread self-check)**: skip dual-axis `code-review` subagents; inspect `git diff origin/<target>...HEAD` directly in-thread against repo standards and the request, confirming eligibility still holds and targeted checks are green.
- **Open the PR**: push the checked head, open the PR, and post a brief fast-mode check note naming the exact head SHA, eligibility basis, and targeted checks run in place of a full review report.
- **Pass checks & Merge**: run **Pass checks** and **Merge** unchanged; the fast-mode check note naming the current head SHA satisfies the review report gate.

## Start

1. **Resolve the spec**:
   - Ticket named → fetch it from the issue tracker and state its title.
   - No ticket → use the plan settled in the conversation, or the PR's `## Plan` on a resumed PR; land it without filing a ticket.
2. **Resolve the code host**: run `code-host`. Host operations below map to their reference heading in parentheses, like (**Checks**).
   - Ambiguous host → escalate.
   - Anything else missing → stop and say what.
   - Push branches to the repo itself, never to a fork.
   - Note in the ledger if the host's rules wouldn't bind you (**Bypass check**).
3. **Prepare the branch** (in the current checkout):
   - Detached HEAD or on the default branch → branch from the up-to-date default branch (**Default branch**) as `<ticket>-<slug>`, or `<slug>` without a ticket.
   - Already on a feature branch → keep it.
4. **Check for an existing open PR** (**Find PRs**):
   - Open PR whose latest review report (or fast-mode check note, in fast mode) (**List comments**, or its body's `## Review`) covers the current diff (names the current head, or `git range-diff` shows only `=` against that head) → jump to **Pass checks**.
   - Open PR without a covering review report (or fast-mode check note, in fast mode) → jump to **Review**.
   - No open PR → proceed to **Build**.

## Build

1. Build with `tdd`. Treat seams named in the plan or ticket as agreed; otherwise choose them yourself and list them in the PR body.
2. Verify with targeted checks first (touched test files, single-package typecheck, changed-file lint/format); run the full suite at the end only when environment rules don't leave repo-wide checks to CI.
3. Commit only the paths the change touches; leave unrelated dirty files unstaged and note them for the ledger.

## Review

The PR's **target** is the default branch, or the branch a stacked change stacks on.

1. Run `git fetch`.
2. **UI validation** (when the diff changes UI): run `validating-ui` with `origin/<target>` as the fixed point, the change's spec, and the friction log so its fixes enter the diff before code review. After later fixes, rerun it only on the surfaces those fixes touch.
3. **Code review**: write `git diff origin/<target>...HEAD` to a file named for the branch, then run `code-review` with `origin/<target>` as the fixed point and pass that diff file path to the reviewers, instructing them to read that diff file directly instead of re-running redundant shell `git diff` or `git ls-files` commands (which also lets reviewers work without a shell).
   - **Trivial standalone change fast-path**: when the entire diff is pure formatting, typo/copy-only doc edits, or a single-file deletion touching zero executable code or config, skip spawning dual-axis review subagents — inspect the diff directly in-thread against Standards and Spec, confirm checks are green, and proceed.
   - **Small fix re-review fast-path**: after Cycle 1, when a fix cycle only makes small, localized fixes (no new seams or behavioural scope changes), write `git diff <previous-reviewed-sha>...HEAD` to a delta diff file and run a single delta review pass that reads that file and checks both **Standards** and **Spec** (including resolution of Cycle 1 blockers), using a lower or medium effort tier per the harness's or environment's configured model/effort-tier guidance where supported. Run full dual-axis `code-review` on Cycle 1 and on non-trivial fix cycles.
4. **Triage findings**:
   - **Blocking**: every Spec finding, every hard violation of a documented standard, and every UI blocker `validating-ui` left open.
   - **Advisory**: baseline smells and advisory UI findings left open — fix the ones you agree with and list the rest in the PR.
5. **Clear blockers**: fix each blocker, or dismiss it with a reason recorded as a decision (escalate any dismissal only the user can judge). After any fix, count a cycle and repeat **Review** until zero blockers remain.
6. **Post the review report**: a top-level comment the host doesn't count as an open thread (**Comment**), or a `## Review` section of the PR body (**Edit PR body**) where the host has none. Include:
   - the exact head commit SHA reviewed;
   - any dismissals and their reasons;
   - any UI report `validating-ui` returned, with screenshots and demos posted as `validating-ui` says.
     Hold the first report until **Open the PR**.

Done when zero blockers remain on the current head.

## Open the PR

1. **Push the reviewed head**:
   `git push <remote> <reviewed-sha>:refs/heads/<branch>` (add `--force-with-lease` after a rebase).
2. **Open the PR** if the branch doesn't have one yet (**Open PR**), targeting its target branch:
   - Write the body with `pr`.
   - When the tracker is the code host, include its closing keyword for each ticket (**Closing tickets**).
   - Without a ticket, include the settled plan under `## Plan`.
3. Post the review report from **Review**.

## Pass checks

The PR is ready to merge once its current diff has passed review and its current head has passed its checks.

**Checks:**

1. Wait on the PR's checks (**Checks**): prefer harness-native reactive PR watching (non-blocking wakeup) when available; fall back to the host's CLI watch command (or bounded polling every 30 s only where the host has no watch command) when no reactive watch tool exists. Delegated subagents never block on CI — return the PR URL, head SHA, and current check/review state to the parent.
   - No check changes state for 60 minutes → escalate and keep waiting.
   - No checks exist only when merge rules require none, the repo has no workflow config for the host, and nothing reports 2 minutes after push; record this in the ledger.
2. On a failure, read the logs:
   - Same check is already red on the default branch's head → not this change's to fix; escalate.
   - Looks flaky → rerun once (counts only if the fresh run reports back to the PR's check; if the host can't start one, treat the failure as real).
   - Real failure → fix it (counting a cycle) and take the fix back through **Review** and **Open the PR**.

**Review threads:**

Treat every unresolved review thread and every blocking verdict such as changes requested (**Review threads**, **Blocking verdicts**) as a finding:

- **The user**: act on it.
- **A bot**: fix it, or dismiss it with a reply.
- **Another person**: fix it when you agree; leave it open and escalate when you disagree.

Take every fix back through **Review** and **Open the PR**. Once fixed or dismissed, resolve the thread (or apply the host reference's equivalent, listing any threads the host leaves open in the ledger).

**Freshness:**

If the default branch moved since checks ran, rebase onto it, push with `--force-with-lease`, and wait for checks again (not a fix cycle):

- `git range-diff` shows only `=` → review report still covers the diff.
- Hand-resolved conflicts → run **Review** before pushing.

## Merge

**Hard gates before merging:**

- Hold any PR whose merge rests on a provisional answer until the user confirms it.
- Merge only this run's PRs (those it opened or resumed).
- Merge strictly through the host's **merge rules** as they stand: leave enabling auto-merge, bypassing rules, and changing rules to the user. Landing's own gates hold even where the host's rules wouldn't bind you.

**Pre-merge verification** — re-read the PR right before merging and confirm every item:

- [ ] A review report (or fast-mode check note, in fast mode) names its current head SHA.
- [ ] Every check on that head is green.
- [ ] Zero unresolved review threads and zero standing blocking verdicts.
- [ ] Required approvals are present, and the host's readiness check shows nothing blocking except pending checks (**Approvals & readiness**).

If checks are pending, wait. If anything else blocks, hold the PR and escalate.

**Execute the merge:**

1. Choose the merge method in order: `code-host`'s config merge method → squash → merge commit → rebase, as the repo allows (**Merge methods & merge queue**). If the repo no longer allows the config's method, hold the PR and escalate.
2. Merge (**Merge**), passing the method explicitly and pinning to the reviewed head SHA; where the host can't pin, re-read the head immediately first and return to **Review** if it moved. Where rules require a **merge queue**, this enters the queue after landing's own gates pass.

**Read back immediately** (**Read back**) — never assume a merge command succeeded:

- **Merged**: confirm the merged head is the reviewed SHA (escalate if not). Delete the branch if the merge didn't (**Delete branch**). Verify every ticket is closed, closing any still open via the tracker doc.
- **In a required merge queue**: wait as for checks. Ejected for another PR's failure → re-enqueue once (counts as the rerun). Ejected for its own failure → handle as a failed check.
- **Anything else** (auto-merge enabled, merge still pending): cancel any auto-merge, hold the PR, and escalate.

## Retro

Once the change has landed or is held, run `closing-the-loop` on the friction log with **no current scope**, so every kept fix for this repo becomes a follow-up ticket.

## Present the ledger

Present the ledger after acting, covering:

- Outcome: the change landed, or held with its escalations and any open PR.
- Each surface `validating-ui` checked, with head screenshots beside base, and its demos.
- Every decision, including dismissed findings.
- Any unrelated dirty files left out.
- `closing-the-loop`'s report.
