---
name: internal-grilling
description: Grill a plan internally, answering your own questions down its whole design tree and escalating only what needs the user. Use when the user wants a plan stress-tested without being interviewed.
---

Run the `grilling` skill as an internal dialogue: walk the whole design tree yourself, and put to the user only what `escalating-to-user` escalates. Both skills hold except where this skill overrides them.

## 1. Walk the design tree

Work the tree without pausing between rounds. For every decision on the frontier:

1. **Resolve public facts.** When a load-bearing decision rests on a public fact, look it up with the `research` skill and make its findings file the decision's artifact.
2. **Play devil's advocate.** Name the strongest concrete alternatives, argue seriously against your favourite, then decide (or escalate under `escalating-to-user` with a provisional answer).
3. **Keep walking.** Expand every edge case, failure mode, and boundary unblocked by your call until the frontier is empty.

Done when the frontier is empty and every branch is settled down to concrete choices.

## 2. Present the ledger

Present the ledger with the design tree as its decisions.
