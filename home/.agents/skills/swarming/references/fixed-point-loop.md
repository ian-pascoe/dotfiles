# Fixed-point loop

The **fixed-point loop** is opt-in for bug-hunts when fixing in place; default `max_passes = 3`. Checkpoint the verified commit SHA, confirm proposed fixes align with user intent, land verified P0/P1 fixes, and run grounded checks (targeted tests, typecheck, reproducer) at the new SHA. Distill recurring false positives and blind spots into `pass-<k>/manifest.md` `meta-notes` (never re-ingesting prior synthesis prose as trusted authority), then run `pass-<k+1>/` in fresh **verify-first** worker contexts scoped to `git diff <prev-sha>..HEAD` and adjacent callers/state boundaries (logging P2/style once without re-looping).

Halt on **zero grounded P0/P1 findings**, **`max_passes`**, **oscillation** (a fixed signature reappears or lines ping-pong), or **stagnation/regression** (P0/P1 count `>=` prior pass or checks regress—revert to checkpoint and escalate residuals).
