---
name: tiered-testing
description: Separate disposable verification proofs from the permanent production suite. Use when writing or changing tests (including standalone tdd or code-review), promoting permanent tests, or setting up tiered testing.
---

Keep disposable verification proofs out of the permanent test suite. Two tiers:

- **Verify bucket (`verify/`)**: disposable implementation proofs agents write and run freely while iterating. Excluded from CI, releases, typechecks, and linters; bounded growth via TTL (default `30d`, or `0` for gitignored/ephemeral).
- **Production suite**: existing permanent test paths (e.g., `tests/`, `crates/*/tests/`, `apps/*/test/`). Run on CI and releases; hands-off while iterating except for promoted black-box contracts, security/isolation boundaries, invariants, or real bug regressions.

For legacy suites already bloated with tautological or implementation-coupled tests, run `purge-tests` as a one-time retroactive cleanup.

## Missing config fallback

If `docs/agents/testing.md` does not exist and the user did not ask to set up tiered testing, follow the repo's existing test setup while holding the promotion bar below (keep tautological, mock-mirroring, and implementation-coupled tests out of permanent paths). Leave `verify/` and workflows unscaffolded.

## Runtime (when `docs/agents/testing.md` exists)

1. Read `docs/agents/testing.md` (schema in [references/stacks.md](references/stacks.md)) for verify path, production suite paths, TTL, and targeted commands.
2. **Iterate in the verify bucket**: write a fresh dated file (`YYYY-MM-DD-<slug>.<ext>`, UTC date prefix) for each run and run it via the targeted verify command. Keep prior `verify/` files untouched and leave production suite paths hands-off until promotion (unless an existing contract changed).
3. **Promote explicitly at the end of implementation** (before **Review**, or at the end of a standalone `tdd` run): promote at most **1–3** black-box contract, security/isolation boundary, invariant, or real bug-regression tests to the production suite. Give each promoted test:
   - a 1-line rationale comment in the language's comment syntax (`// contract: ...`, `// invariant: ...`, or `// regression: ...`);
   - a bullet under `### Production Suite` in the PR body (omit that section if no production tests changed).
     Run targeted checks on every touched production test.
4. **`code-review` Standards axis**: `docs/agents/testing.md` is a documented repo standard. Audit every diff touching production suite paths against the promotion bar and ignore `<verify path>`.

Done when verification proofs ran green via the targeted verify command, promoted production tests meet the bar with rationale comments and targeted checks green, and any PR body lists them under `### Production Suite`.

## Setup (once per repo)

1. **Detect**: identify the stack, existing production test paths (keep them intact), CI/lint/typecheck configs, and code host.
2. **Confirm**: before writing (unless already settled in a plan), confirm verify path, production suite paths, TTL (default `30d`; `0` = gitignored/ephemeral), targeted verify/production commands, and GitHub workflows (if on GitHub).
3. **Configure stack plumbing**: add exclusions, targeted verify runner, optional local prune command, and `verify/README.md` using [references/stacks.md](references/stacks.md). For `TTL: 0`, gitignore `verify/*` (unignoring committed scaffolding) and omit the prune workflow.
4. **Install workflows (GitHub only)**: add `.github/workflows/prune-verify.yml` (skip when `TTL: 0`) and `.github/workflows/label-prod-suite.yml` from [references/workflows.md](references/workflows.md).
5. **Write contract and pointer**: write `docs/agents/testing.md` and add `### Testing` under `## Agent skills` in `AGENTS.md` (or `CLAUDE.md`) using the templates in [references/stacks.md](references/stacks.md). On reruns, update in place while preserving surrounding edits.
6. **Verify setup**: run a throwaway proof under `<verify path>` to confirm CI/lint/typecheck and the production suite ignore it and the targeted verify command executes it cleanly, then delete the throwaway file.
7. **Report**: list files written, commands, TTL mode, and any repo setting needed (such as GitHub Actions PR-creation permission for `GITHUB_TOKEN` so weekly pruning can open PRs).

Done when exclusions, workflows (where applicable), `docs/agents/testing.md`, and the `AGENTS.md` pointer are in place, and the throwaway proof confirmed isolation and targeted execution before deletion.
