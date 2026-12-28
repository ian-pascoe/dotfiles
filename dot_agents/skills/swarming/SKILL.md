---
name: swarming
description: Swarm parallel read-only workers with verified synthesis. Use for codebase audits, exhaustive bug-hunts, multi-source research, or experiment sweeps.
---

Run a map-reduce **swarm** as the orchestrator: partition a wide target into non-overlapping **shards**, fan out parallel read-only workers that write structured findings to disk, verify cited claims with independent frontier **synthesizer** pass(es), and consolidate one deduplicated report.

Select worker and synthesizer models, effort tiers, and per-provider concurrency caps from the harness's or environment's configured model routing guidance (defaulting to the harness's fast/research tier for workers and strongest reasoning tier for synthesizers).

## 1. Shard cleanly

1. Partition the target into non-overlapping **shards**, each sized for one focused worker pass:
   - **Audits & bug-hunts**: subsystem × failure axis (e.g., auth/permissions, concurrency/state, error handling/recovery, data integrity).
   - **Research sweeps**: one repo, paper, RFC, or primary source per shard.
   - **Experiment & eval sweeps**: one configuration, hypothesis, or benchmark slice per shard.
2. Create a fresh pass directory (e.g., `/tmp/<swarm-slug>/pass-<k>/`, starting at `pass-1`) and assign each shard an explicit scope boundary and output path (`pass-<k>/shard-<nn>.md`).
3. Schedule waves within the environment's per-provider concurrency caps.

Done when every part of the target belongs to exactly one shard, every shard has an assigned output path in the current pass directory, and the wave schedule respects concurrency caps.

## 2. Map with disk-backed outputs

Dispatch read-only workers in parallel (forwarding the environment's machine-resources and targeted-check rules whenever workers run commands). Offload heavy compute, builds, or experiment runs to remote sandboxes when the environment provides one. When a worker stalls, hits rate limits, or errors out, fail its shard over to an alternate worker tier or provider so coverage stays complete.

Require every worker to:

- stay read-only on target files and inspect only its assigned shard;
- write structured findings to its assigned pass file (`pass-<k>/shard-<nn>.md`), recording exact `file:line` or URL citations, severity, reproduction or evidence, and confidence for every claim;
- return only a compact pointer summary (<=100 words: shard status, finding counts by severity, output path, and any blocked or skipped areas) so orchestrator context stays clean.

Done when every shard's output file exists on disk in `pass-<k>/` (or an explicit failover/skip reason is recorded) and every worker has returned its pointer summary.

## 3. Verify and synthesize

Once all current-pass shard outputs land, run independent frontier **synthesizer** pass(es) in parallel:

- **Primary synthesizer**: reads every shard file in the current pass directory (`pass-<k>/shard-*.md`), verifies cited claims directly against primary source files or URLs, deduplicates overlapping findings, discards false positives and design-intentional behaviour, and ranks surviving findings into a prioritized action plan.
- **Second-opinion verifier** (when a second frontier model/tier is configured or for high-stakes audits): independently inspects the current pass's shard files and primary sources to surface systemic blind spots, cross-shard interactions, and claims the primary pass over- or under-weighted.

Require each synthesizer to write its output to disk (`pass-<k>/synthesis-<role>.md`), recording both verified findings (with primary-source confirmation) and rejected claims (with exact discard reasons), and return a compact pointer summary.

Done when every synthesizer's output file exists in `pass-<k>/` with primary-source verification for every surviving claim and discard reasons for every rejected claim, and every synthesizer has returned its pointer summary.

## 4. Consolidate (and optional fixed-point loop)

1. Merge the current pass's synthesizer outputs into one deduplicated report, checking primary sources to break any disagreement between passes:
   - **Verified findings**: ranked by severity/priority with exact `file:line` or URL citations, impact, and concrete next actions.
   - **Rejected claims**: listed separately with discard reasons for auditability.
   - **Coverage & gaps**: any failed, skipped, or partially covered shards.
2. **Fixed-point loop** (for exhaustive bug-hunts when fixing in place): land the verified fixes, then start a new pass (`pass-<k+1>/`) re-swarming only the changed files and adjacent surfaces (callers, state boundaries, shared helpers). Repeat until a pass reports zero verified P0/P1 findings.

Done when the final report accounts for every shard and synthesizer output in the current pass—and, in a fixed-point loop, the latest pass reports zero verified P0/P1 findings.
