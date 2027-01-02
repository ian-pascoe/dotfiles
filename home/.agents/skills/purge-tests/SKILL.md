---
name: purge-tests
description: Aggressively prune low-value, redundant, or brittle tests while preserving high-signal coverage and any user keep list.
disable-model-invocation: true
---

Prune **noise** from the test suite so only **high-signal** tests remain: integration, contract, and critical-path coverage that catches real regressions. Outside the user's **keep list**, default to cutting — **when in doubt, throw it out**.

## 1. Confirm scope and keep list

1. Confirm the target scope (specific files, packages, or the whole repo).
2. Ask the user for a `keep list:` if they have not provided one.
3. Mark the **protected set** as off-limits: every `keep list:` entry, dogfooding setups, smoke or contract coverage, and shared helpers or fixtures still used by kept tests.

Done when scope and `keep list:` are settled.

## 2. Inspect and classify

Read every candidate test file and case in scope before deleting anything. Classify each file or test as **keep** or **cut** against **The value bar** below.

- When the scope is broad or ambiguous, show the proposed cut list (target, reason, and what remaining test covers that area) and confirm before deleting.
- When the user asked for an immediate purge on a clear scope, proceed directly to pruning after inspection.

Done when every test in scope has been read and classified.

## 3. Prune

1. Delete every **cut** test file or case.
2. Remove orphaned test-only mocks, snapshots, and helpers left unused by the deletions.
3. Leave production code and the **protected set** untouched.

Done when every cut item and its dead test-only scaffolding are removed.

## 4. Verify

1. Run targeted tests on the remaining affected suites, plus typecheck and lint on touched test files.
2. Fix any broken imports or helper references left behind by the purge, then re-run the affected suites.

Done when every remaining affected suite, typecheck, and lint are green.

## 5. Report and optional value bar

1. Report what was cut (files/tests removed and why), what was kept (high-signal suites and `keep list:` items), and the verification commands run.
2. Offer to record a concise 3–5 bullet test-value bar in `AGENTS.md` (or `CODING_STANDARDS.md` where the repo keeps standards there) so future runs hold the same bar without doc bloat; write it only if the user agrees.

## The value bar

**Keep (high-signal):**

- Integration, contract, and critical-path tests exercising real boundaries, public APIs, or end-to-end user flows.
- Regression tests pinned to real bugs that would otherwise silently recur.

**Cut (noise — when in doubt, throw it out):**

- Tautological tests, per `tdd`'s anti-patterns: checking language or framework defaults, static types, trivial getters/setters, or mocks asserting their own return values.
- Implementation-detail tests coupled to private internals, exact call counts, or brittle snapshots that break on safe refactors.
- Redundant tests whose behaviour is already covered by a stronger integration or contract test.
