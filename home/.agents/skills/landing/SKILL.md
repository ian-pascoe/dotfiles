---
name: landing
description: Land or fast-land a change — build, review, PR, and merge once checks pass; fast mode for small, low-risk changes.
---

Land the approved **change** (named ticket or just-settled plan). **Landed** means its PR is merged to the default branch and its tickets are closed.

Run `code-host`, `tdd`, `tiered-testing`, `code-review`, `validating-ui`, `pr`, `closing-the-loop` where named; decide under `escalating-to-user`; each holds except where overridden here.

- **3-cycle cap**: each round of fixes for review or checks is a cycle; after three, stop fixing, hold, escalate. Rebases aren't cycles.
- **Friction log**: record friction from the start as `closing-the-loop` defines.
- **No unreviewed pushes**: every diff, later fixes included, passes **Review** before a push carries it; fast mode's in-thread self-check satisfies this.

## Fast mode

Use only when explicitly asked (`fast-land` or "fast land") on a **small and low-risk** change; read [references/fast-mode.md](references/fast-mode.md) first; it overrides **Build**, **Review**, **Open the PR**.

## Start

1. **Spec**: fetch a named ticket from the tracker and state its title; else the settled plan or a resumed PR's `## Plan`, landing without a ticket.
2. **Host**: run `code-host`; host ops map to reference headings like (**Checks**). Ambiguous host → escalate; other gaps → stop and report. Push to the repo, never a fork. Ledger if host rules wouldn't bind you (**Bypass check**).
3. **Branch** (current checkout): detached or default branch → cut from up-to-date default (**Default branch**) as `<ticket>-<slug>` or `<slug>`; keep a feature branch.
4. **Existing PR** (**Find PRs**): open PR whose latest review report or fast-mode check note (**List comments**, or body `## Review`; head named, or `git range-diff` only `=`) covers the diff → **Pass checks**; without → **Review**; none → **Build**.

## Build

1. Build with `tdd`; named seams are agreed, else choose and list them in the PR body. When `docs/agents/testing.md` exists, run `tiered-testing` so verification proofs land in the verify bucket and any promotion to the production suite is explicit before **Review**.
2. Targeted checks first (touched test files, single-package typecheck, changed-file lint/format); full suite at end only where environment rules don't leave repo-wide checks to CI.
3. Commit only touched paths; leave unrelated dirty files unstaged and ledger them.

## Review

Target: default branch or the branch a stacked change stacks on.

1. `git fetch`.
2. UI changed: run `validating-ui` at fixed point `origin/<target>` with spec and friction log so fixes enter the diff before code review; reruns cover only surfaces fixes touch.
3. **Code review**: write `git diff origin/<target>...HEAD` to a branch-named file; run `code-review` at fixed point `origin/<target>` with that path, reviewers reading it directly rather than re-running `git diff` or `git ls-files` (shell-free too). Fast-paths — trivial standalone change, small fix re-review after Cycle 1 — via [references/review-fastpaths.md](references/review-fastpaths.md).
4. **Triage**: **blocking** — every Spec finding, hard violation of a documented standard, UI blocker `validating-ui` left open; **advisory** — baseline smells and open advisory UI findings; fix agreeable ones, list rest in the PR.
5. **Clear blockers**: fix each or dismiss with a recorded reason (escalate user-only dismissals); each fix is a cycle; repeat **Review** until zero blockers remain.
6. **Review report**: top-level comment the host doesn't count as open thread (**Comment**), or `## Review` PR body section (**Edit PR body**) where host has none. Include reviewed head SHA, dismissals and reasons, any `validating-ui` UI report with screenshots and demos posted as it says. Hold first report until **Open the PR**.

Done when zero blockers remain on the current head.

## Open the PR

1. Push the reviewed head: `git push <remote> <reviewed-sha>:refs/heads/<branch>` (`--force-with-lease` after rebase).
2. Open PR if none (**Open PR**) targeting its target branch: body via `pr`; host closing keyword per ticket when the tracker is the host (**Closing tickets**); settled plan under `## Plan` without a ticket; include `### Production Suite` when production tests were promoted or changed.
3. Post the review report.

## Pass checks

Ready to merge once current diff passed review and current head passed checks.

**Checks:**

1. Wait on checks (**Checks**): prefer harness-native reactive PR watch (non-blocking wakeup); else host CLI watch, or bounded 30 s polling only where host has none. Delegated subagents never block on CI — return PR URL, head SHA, check/review state.
   - No state change 60 min → escalate and keep waiting.
   - No checks exist only when merge rules require none, no host workflow config exists, and nothing reports 2 min after push; ledger it.
2. Failure logs: same check red on default branch head → not this change's, escalate; flaky → rerun once (counts only if fresh run reports to PR's check; host can't start one → treat real); real failure → fix (a cycle) and take through **Review** and **Open the PR**.

**Review threads:** treat every unresolved thread and standing blocking verdict such as changes requested (**Review threads**, **Blocking verdicts**) as a finding, addressed strictly by author as `addressing-pr-review` directs (single source of truth for author rules). Take fixes through **Review** and **Open the PR**; once fixed or dismissed, resolve the thread (or host reference equivalent; ledger threads left open).

**Freshness:** default branch moved since checks ran → rebase, push `--force-with-lease`, wait again (not a cycle): `git range-diff` only `=` keeps the review report covering; hand-resolved conflicts go through **Review** before pushing.

## Merge

**Hard gates:**

- Hold a PR whose merge rests on a provisional answer until user confirms.
- Merge only this run's PRs (opened or resumed by it).
- Merge strictly through the host's **merge rules** as they stand: enabling auto-merge, bypassing rules, changing rules belong to the user; landing's gates hold even where host rules wouldn't bind you.

**Pre-merge check** — re-read the PR just before merging:

- [ ] Review report or fast-mode check note names current head SHA.
- [ ] Every check on that head green.
- [ ] Zero unresolved review threads and standing blocking verdicts.
- [ ] Required approvals present; readiness blocks nothing except pending checks (**Approvals & readiness**).

Pending checks wait; anything else blocks → hold and escalate.

**Merge:**

1. Method order: `code-host` config → squash → merge commit → rebase, as repo allows (**Merge methods & merge queue**); configured method no longer allowed → hold and escalate.
2. Merge (**Merge**) with method explicit and pinned to reviewed head SHA; where host can't pin, re-read head immediately and return to **Review** if moved. A required **merge queue** joins only after landing's gates pass.

**Read back immediately** (**Read back**) — never assume the merge succeeded:

- **Merged**: merged head is the reviewed SHA (escalate if not); delete branch if merge didn't (**Delete branch**); verify every ticket closed, closing any open via tracker doc.
- **In a required merge queue**: wait as for checks; ejected for another PR's failure → re-enqueue once (the rerun); ejected for its own failure → failed check.
- **Else** (auto-merge on, merge pending): cancel auto-merge, hold, escalate.

## Retro

Once landed or held, run `closing-the-loop` on the friction log with **no current scope**, so every kept fix becomes a follow-up ticket.

## Present the ledger

Present the ledger after acting: outcome (landed, or held with escalations and open PR); each `validating-ui` surface with head screenshots beside base and demos; every decision including dismissed findings; unrelated dirty files left out; `closing-the-loop`'s report.
