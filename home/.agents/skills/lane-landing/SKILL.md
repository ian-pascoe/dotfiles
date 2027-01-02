---
name: lane-landing
description: Land multiple tickets in parallel lanes of implementer subagents. Use for a parent issue or ticket list.
---

Land a set of tickets as the **orchestrator**: plan them into **lanes**, dispatch **implementer** subagents to build them, and run `landing`'s review, checks, and merge yourself.

A **lane** is an ordered chain of tickets linked by blocked-by edges that land sequentially; lanes land in parallel. Each ticket lands directly on the default branch (no integration branch). Run `code-host`, `landing`, `closing-the-loop`, and `escalating-to-user`; each holds except where this skill overrides it.

## 1. Gather the tickets

- **Parent issue**: collect open children as the tracker doc defines, recursing into children with their own. Decline `wayfinder:map` issues (decisions, not builds) and say why.
- **Explicit list**: given tickets are in scope as listed.
- **Exclusions** (from a parent): skip children triaged `needs-triage`, `needs-info`, `ready-for-human`, or `wontfix`; children with someone else's open PR (**Who am I**); children blocked by out-of-run tickets.
- **Resuming**: code host and tracker are the only run state. Closed tickets landed; open PRs closing in-scope tickets (**Find PRs**) resume where `landing`'s **Start** routes them once listed in the plan; remove stale worktrees from landed tickets.

## 2. Plan the lanes

1. Run `code-host` once; host operations below map to reference headings in parentheses. Pass the resolved host in every implementer brief so implementers skip detection.
2. Group tickets along blocked-by edges (cross-lane blockers wait for that blocker to land); propose seams per ticket.
3. Present the plan as an `escalating-to-user` ledger worded so "yes" approves it: code host; lanes with each ticket in order by title and link; cross-lane waits; seams per ticket; excluded tickets and why; resumed open PRs; merge method (squash, merge commit, or rebase, already settled from `code-host`'s code host config); implementer and reviewer models and effort tiers (per harness or environment guidance where present; default harness implementation and review tiers); lane cap (default three building at once).

**Hard stop — wait for the user to confirm the plan before spawning any implementer.**

## 3. Run the lanes

**Scheduling rules:**

- **Ready**: blockers landed, or — when the host supports (**Retarget**) — the in-lane blocker passed review and its PR is open, allowing stacking; else wait for the blocker to land and ledger it.
- **Concurrency**: at most one ticket building per lane, up to lane cap; a ticket stops counting as building once it passes review.
- **Red default branch**: hold starting new tickets while any check on the default branch head is red (**Checks**) until green.

**Spawn each implementer**: use harness-native worktree and subagent primitives — T3 Code `delegate_task`, Antigravity `invoke_subagent`, or OpenCode subagents — at planned model and effort tier, in a fresh context and its own worktree on `<ticket>-<slug>`, cut from `origin/<default>` after `git fetch` or from its in-lane blocker's branch when stacking. Brief it with [references/implementer-brief.md](references/implementer-brief.md): the review-before-push gate, `wip/<ticket>` fallback, and no-watch rule.

**Orchestrator loop:**

- Run `landing`'s **Review** yourself on every branch and fix an implementer reports, at planned reviewer model and effort tier, forwarding machine-resources guidance (reuse the implementer's `validating-ui` results; UI fixes belong in its worktree).
- Once the implementer pushes the reviewed head, post the review report and run `landing`'s **Pass checks** (harness-native reactive PR watching when available so other lanes stay unblocked) and **Merge**, routing blocking findings and check failures back to the implementer.
- Keep one combined friction log merging implementers' entries with your own review, check, and merge entries; it isn't run state: a rerun starts its own.

**Restack a stacked child** (before merging its parent PR; wait until the child's implementer is idle, then work in the child's worktree):

1. Record the parent PR branch's tip SHA.
2. Retarget the child's PR (if open) to the default branch (**Retarget**).
3. Merge the parent PR.
4. Rebase the child: `git fetch`, then `git rebase --onto origin/<default> <tip>`; hand-resolved conflicts go through **Review** before pushing, then push with `--force-with-lease`.

When a parent branch with a stacked child gains fix commits, rebase the child onto the updated parent from the old tip the same way.

**Cleanup:**

- **Landed ticket**: remove its worktree and local branch; end its implementer.
- **Held ticket**: keep its branch, worktree, and open PR; end its implementer so a rerun briefs a fresh one.

## 4. Finish

1. Once every in-scope ticket lands, comment a summary on the parent issue listing children still open; close the parent when none remain.
2. Run `closing-the-loop` once on the combined friction log with no current scope, as in `landing`'s **Retro**.
3. Present the ledger: landed PRs; held tickets with escalations, open PRs, worktree paths; every decision including dismissed findings; `closing-the-loop`'s report.
