---
name: approaching
description: Take a change to a reviewed PR with passing checks, stopping short of merge for sign-off. Use when asked to approach or open a PR without merging.
---

Bring the **change** the user approved **on approach**: built, PR open, current diff passed review, current head passed checks, waiting only for a person's **sign-off**.

Run `landing` as written through **Start**, **Build**, **Review**, **Open the PR**, and **Pass checks** — keeping its friction log, cycles, and escalations. In **Pass checks**, prefer harness-native reactive PR watching over blocking shell waits; if running as a delegated subagent, hand back the PR URL, head SHA, and check/review state after **Open the PR** instead of blocking on CI. Replace its **Merge** phase with **Stop at sign-off** below.

## Stop at sign-off

**Hard stop — do not merge.**

1. Once **Pass checks** finishes, re-read the PR and confirm every pre-merge gate in `landing`'s **Merge** **except** approvals:
   - Missing approvals (and the readiness block for them) are the sign-off this skill stops for — they do not hold the change.
   - Any other blocker (such as a conflict or failing check) holds the change: escalate.
2. Leave the PR open with auto-merge off, and leave its tickets open for the eventual merge to close.

Done when every gate except approvals holds, or the change is held with its escalations.

## Retro and ledger

1. Run `closing-the-loop` as `landing`'s **Retro** does.
2. Present all of `landing`'s ledger with **on approach** in place of landed, additionally including:
   - the PR link and exact head SHA that passed review and checks;
   - every provisional answer the PR rests on (the user's sign-off settles them);
   - how to land after sign-off: merge on the host, or run `landing` on the branch, which resumes at **Pass checks** and merges once gates hold. Note that reviewer threads raised in the meantime go to `addressing-pr-review`.
