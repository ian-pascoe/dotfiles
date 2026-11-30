---
name: split-grilling
description: Grill the user on a plan's architecture and yourself or a subagent on its implementation detail, escalating only what needs the user. Use when the user asks to "grill us", or wants to settle a plan's architecture together and leave the detail to you or a subagent.
---

Split the `grilling` skill's design tree in two:

- **Architecture** → the user owns it (`grilling` rounds).
- **Detail** → `internal-grilling` by default, or `subagent-grilling` when the user asks for a subagent or names a model for it.

`grilling` and the chosen detail skill hold except where this skill overrides them.

## 1. Draw the line

Sort every decision on the tree with `codebase-design`'s vocabulary:

- **Architecture**: reaches past one module's implementation — module boundaries and seams, each module's interface, data model, external contracts and user-visible behaviour, domain terms, and technologies or dependencies taken on.
- **Detail**: sits inside one module's implementation.

Any decision that straddles the line is **architecture**.

## 2. Grill the user on the architecture

Run `grilling` rounds with the user, asking only the architecture on the frontier, and **stop after each round to wait for their answers**:

- If an architecture question waits on a detail: decide that detail yourself, state it in the round, and carry it into the ledger as a decision. If that detail passes `escalating-to-user`'s escalation tests, ask it in the round instead.
- If using `subagent-grilling` without a named model and the harness offers a choice: fold the interviewee model confirmation into the first round so the detail phase starts without pausing.

Done when every architecture question on the tree is answered; only then move to step 3.

## 3. Grill the detail

Run the chosen detail skill over the rest of the tree, treating the user's answers and any detail decided in step 2 as settled:

- **With `subagent-grilling`**: include the architecture/detail line (alongside any detail decided in step 2) in the interviewee's brief so it flags anything that crosses back into architecture or contradicts a settled answer as **ESCALATE**.
- **Late architecture rule**: architecture that turns up here (a new seam, dependency, or contract) or a detail that would change one of the user's answers belongs to the user regardless of the escalation tests — escalate it with your recommendation as its provisional answer.

Done when the detail frontier is empty.

## Move decisions across the line

The user can move a decision across the line at any point:

- **Handed back ("you decide")**: moves to the detail side; decide it there and record it as a decision, out of escalation.
- **Pulled back (a detail in a round or a `D` in the ledger)**: moves to the user; ask it in the next `grilling` round, then redo the work resting on it.

Every answer the user gives — in a round or to an escalation — joins their settled answers. A revised answer reopens its downstream subtree: ask its architecture in `grilling` rounds, redo its detail, and present only what changed. Any settled answer the redo would change goes back to the user.

## 4. Present the ledger

Present the detail skill's ledger with a `## 🗣️ Settled with you` section placed immediately before its `## 🌳 Decisions`: the user's answers, numbered by path like the decisions (**A1**, **A1.1**), so they can revise one by ID.
