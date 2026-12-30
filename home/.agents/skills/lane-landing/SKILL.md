---
name: lane-landing
description: Land a parent issue's or list of tickets in parallel lanes of implementer subagents. Use when asked to land or merge multiple tickets.
---

Land a set of tickets as the **orchestrator**: plan them into **lanes**, dispatch **implementer** subagents to build them, and run `landing`'s review, checks, and merge yourself.

A **lane** is an ordered chain of tickets linked by blocked-by edges that land sequentially; lanes run in parallel. Each ticket lands directly on the default branch (no integration branch). Run `code-host`, `landing`, `closing-the-loop`, and `escalating-to-user`; each holds except where this skill overrides it.

## 1. Gather the tickets

- **Parent issue**: collect its open children as the tracker doc defines them, recursing into children that have their own. Decline any `wayfinder:map` issue (it holds decisions, not builds) and say why.
- **Explicit list**: treat the given tickets as in scope as listed.
- **Exclusions (from a parent)**: skip children triaged as `needs-triage`, `needs-info`, `ready-for-human`, or `wontfix`; children with an open PR authored by someone else (**Who am I**); and children blocked by tickets outside the run.
- **Resuming**: the code host and tracker are the only run state. Closed tickets have landed; your open PRs closing in-scope tickets (**Find PRs**) resume where `landing`'s **Start** routes them once listed in the plan; remove stale worktrees left by already-landed tickets.

## 2. Plan the lanes

1. Run `code-host` once. Host operations below map to their reference heading in parentheses; pass the resolved host in every implementer brief so implementers skip detection.
2. Group tickets into lanes along blocked-by edges (cross-lane blockers wait for that blocker to land) and propose seams for each ticket.
3. Present the plan as an `escalating-to-user` ledger worded so "yes" approves it, covering:
   - the code host;
   - the lanes, with each ticket in order by title and link;
   - cross-lane waits;
   - proposed seams for each ticket;
   - excluded tickets and why;
   - open PRs being resumed;
   - merge method (squash, merge commit, or rebase — already settled when `code-host` found one in the code host config);
   - implementer and reviewer models and effort tiers (per the harness's or environment's configured model/effort-tier guidance where present; default: harness's implementation and review tiers);
   - lane cap (default: three lanes building at once).

**Hard stop — wait for the user to confirm the plan before spawning any implementer.**

## 3. Run the lanes

**Scheduling rules:**

- **Ready**: blockers have landed, or — when the host supports (**Retarget**) — the in-lane blocker has passed review and its PR is open, allowing this ticket to stack on it. Otherwise wait for the blocker to land and note it in the ledger.
- **Concurrency**: at most one ticket building per lane, up to the lane cap. A ticket stops counting as building once it passes review.
- **Red default branch**: hold starting new tickets while any check is red on the default branch's head (**Checks**) until it turns green.

**Spawn & brief each implementer:**

For each ready ticket, spawn a fresh implementer at the planned implementer model and effort tier in its own worktree on a new branch `<ticket>-<slug>`, cut from `origin/<default>` right after a `git fetch`, or from its in-lane blocker's branch when stacking (targeting that branch for its PR). Brief it with:

- The resolved code host, ticket link/details, agreed seams, and lane plan.
- **What to run**: `landing`'s **Start** and **Build**, then `validating-ui` (using the PR's target as the fixed point) if the diff changes UI. Stop there even if an open PR exists, and report back the branch, head SHA, any UI report, evidence directory, and open UI blockers.
- **Machine resources & subagents**: forward the environment's machine-resources and targeted-check rules (e.g., touched test files one per run, single-package typecheck, and changed-file lint/format where parallel lanes contend or environment rules leave full suites to CI), and forward both model/effort-tier and machine-resources guidance to any subagents it spawns (such as `validating-ui`'s subagents).
- **Fix rounds**: fix findings and check failures you send back, rerunning `validating-ui` only on surfaces touched by UI fixes, and report each fix.
- **Hard boundaries**: hold every push until you confirm the diff passed review and name the approved head SHA (when you can't read its worktree, push each head for review to `wip/<ticket>` instead, for you to fetch); then run **Open the PR** pushing that exact head to its branch (leaving the review report to you). **Never watch/block on CI or merge** — return the PR URL, head SHA, and check/review state.
- **Escalations & friction**: bring decisions that would escalate to you (you make the call), and attach new friction log entries (`closing-the-loop`) to every report.

**Orchestrator loop:**

- Run `landing`'s **Review** yourself on every branch and fix an implementer reports, using the planned reviewer model and effort tier and including the environment's machine-resources guidance in reviewer briefs (reusing the implementer's `validating-ui` results rather than rerunning, since UI fixes belong in its worktree).
- Once the implementer pushes the reviewed head, post the review report and run `landing`'s **Pass checks** (using harness-native reactive PR watching when available so other lanes stay unblocked) and **Merge**, routing blocking findings and check failures back to the implementer.
- Keep one combined friction log for the run, combining implementers' entries with your own entries from review, checks, and merges. The log isn't run state: a rerun starts its own.

**Restack a stacked child** (before merging the PR it stacks on; wait until the child's implementer is idle, then work in the child's worktree):

1. Record the tip SHA of the parent PR's branch.
2. Retarget the child's PR (if open) to the default branch (**Retarget**).
3. Merge the parent PR.
4. Rebase the child: `git fetch`, then `git rebase --onto origin/<default> <tip>`. If conflicts were hand-resolved, run **Review** before pushing; then push with `--force-with-lease`.

When a parent branch with a stacked child gains fix commits, rebase the child onto the updated parent from the old tip the same way.

**Cleanup:**

- **Landed ticket**: remove its worktree and local branch, and end its implementer.
- **Held ticket**: keep its branch, worktree, and any open PR; end its implementer so a later rerun briefs a fresh one.

## 4. Finish

1. Once every in-scope ticket has landed, comment a summary on the parent issue listing any children still open; close the parent when none remain.
2. Run `closing-the-loop` once on the combined friction log with no current scope, as in `landing`'s **Retro**.
3. Present the ledger:
   - Landed PRs.
   - Held tickets with their escalations, open PRs, and worktree paths.
   - Every decision, including dismissed findings.
   - `closing-the-loop`'s report.
