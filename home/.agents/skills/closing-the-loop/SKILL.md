---
name: closing-the-loop
description: Turn coding-run friction into environment fixes or tickets; use for retros or when named.
metadata:
  credits:
    skill: retro
    author: Matt Pocock
    url: "https://github.com/mattpocock/skills/blob/main/skills/engineering/retro/SKILL.md"
---

Close the loop on a coding run: look back at what in the agent's **environment**, not its code, made the run harder, decide which fixes are worth making, and route each one to where it gets done, so the next run starts from a better environment. Decide under `escalating-to-user`.

## Friction log

Record each moment a run fought its environment rather than the work:

- a file or fact that took a long search;
- a mistake a check or reviewer should have caught;
- a tool call that cost more than it returned;
- a red check, fix cycle, flaky rerun, or escalation;
- information the agent couldn't reach.

Each entry names its moment (commit, check, finding, or tool call) and what it cost.

- **Called by another skill**: take the friction log and **current scope** (open work that can still accept fixes, or none) it passes in.
- **Run alone**: build the friction log from the current session's record (or the session the user names) and take that session's open work as the current scope.

## Steps

1. **Check the friction log.** If it is empty, report that the run was smooth and **stop**.
2. **Diagnose.** For each entry, identify the environmental cause and the preventing change under **Categories** and **Where changes go** in [references/routes-and-categories.md](references/routes-and-categories.md). Load `writing-for-agents` only when a friction entry proposes a **Steering files** or skill change; skip it otherwise. Done when every entry has a candidate fix or a reason it has none.
3. **Triage.** Hold every candidate to **The bar** below, and record each one that misses as a decision naming the test it failed. Done when every candidate is kept or dropped.
4. **Route.** Route each kept fix under **Routes** in [references/routes-and-categories.md](references/routes-and-categories.md) and act on it. Done when every kept fix is made or handed back, filed, escalated, or drafted.
5. **Report** in severity order:
   - Each kept fix: its log entry, category, change, route, and any filed link.
   - Each dropped candidate: the test from **The bar** it failed.

## The bar

A fix is worth making only when it passes all four tests:

1. **Traced**: it answers a logged moment with a real cost, such as tool calls, a fix cycle, a red check, an escalation, or a held change.
2. **Environmental**: the cause is a missing or broken check, pointer, standard, tool, or access, not the work's own difficulty, a one-off slip, or a transient outage.
3. **Recurring**: the next run on this kind of work would likely hit it again. An open ticket or issue already filed for the same cause is proof.
4. **Cheaper**: the fix costs less than the friction it prevents, counting its standing costs: lines in always-loaded files, false positives from a check, and upkeep.

When a test is in doubt, drop the candidate. Dropping costs little: friction that recurs reaches a later run's log and passes then.
