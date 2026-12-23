---
name: subagent-grilling
description: Grill a strong-model subagent down a plan's design tree in the user's place. Use when a stronger model should answer design questions.
---

Run the `grilling` skill with a subagent — the **interviewee** — in the user's seat: you ask, it answers. A strong model makes the calls, you keep the interview relentless, and the user hears only what `escalating-to-user` escalates. Both skills hold except where this skill overrides them.

## 1. Confirm the interviewee's model

If the user already named a model or the harness offers no choice, skip this step and proceed.

Otherwise:

1. Check the harness's or environment's configured model/effort-tier guidance (when present) alongside the available models or configured roles.
2. Defer to the configured deep-planning model and effort tier when present (defaulting to the strongest model at design reasoning with high effort otherwise), and recommend it worded so "yes" accepts.
3. **Stop and wait for the user's reply before spawning anything.**

## 2. Brief the interviewee

Spawn a persistent subagent you can message across rounds. It shares none of your context, so its initial brief must include:

- **Context**: the goal, the plan as it stands, and every decision or constraint the user has already settled.
- **Paths**: the files, docs, and code the plan bears on.
- **Role & response contract**: answer a design interview on the user's behalf under `escalating-to-user`:
  - Answer every question in the round, numbered to match.
  - Give a concrete decision, a one-line why, and the strongest rejected alternative for each.
  - Flag any answer that passes the escalation tests as **ESCALATE**, keeping its recommendation.
  - Flag any load-bearing answer resting on a public fact as **RESEARCH**, naming the assumed fact and leaving the lookup to you.

## 3. Run the rounds

Send each frontier round to the interviewee in place of the user. On every reply:

1. **Challenge thin answers.** If an answer is vague, ducks a trade-off, or clashes with what the user settled, push back in the next round.
2. **Settle research.** Run the `research` skill for every **RESEARCH** flag — and any unflagged public fact you spot under a load-bearing decision — feed the findings into the next round, and attach the findings file as the decision's artifact.
3. **Own the escalation call.** Run every answer through `escalating-to-user`'s tests yourself, whether flagged or not, since you hold the user's context. Treat an escalated answer as your provisional recommendation and tell the interviewee it is provisional.
4. **Expand and repeat.** Add child decisions unblocked by the round, recompute the frontier, and send the next round.

Done when the frontier is empty, no thin answers remain unchallenged, and every **RESEARCH** flag is settled.

## 4. Present the ledger

Present the ledger with the design tree as its decisions. When the user replies with answers and overrides, send them to the interviewee as settled and reopen the subtrees they change in new rounds.
