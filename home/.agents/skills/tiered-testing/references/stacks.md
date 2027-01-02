# Repo contract & stack plumbing templates

Copy-ready templates for `docs/agents/testing.md`, the `AGENTS.md` pointer, and isolating `verify/` from CI, linters, typechecks, and production test runs while keeping existing production test paths intact.

## Repo contract templates

`docs/agents/testing.md`:

```md
# Testing

- **Verify path:** `verify/`
- **Verify naming:** `YYYY-MM-DD-<slug>.<ext>`
- **Verify TTL:** `30d` (`0` = gitignored/ephemeral; pruned weekly via `.github/workflows/prune-verify.yml`)
- **Production suite paths:** `<path-1>`, `<path-2>`
- **Run verify (targeted):** `<command with <file> or <name>>`
- **Run production suite (targeted):** `<command with <file> or <name>>`
- **Production suite PR label:** `prod-suite` (`.github/workflows/label-prod-suite.yml`)

## Rules

- **Verify first:** Write disposable implementation proofs under `<verify path>` using `YYYY-MM-DD-<slug>.<ext>`. Never edit or fix existing files in `<verify path>` from prior runs.
- **Hands-off production suite:** Leave production suite paths untouched while iterating unless an existing contract changed or a real regression requires a permanent test.
- **Promotion bar:** At the end of implementation, promote at most 1–3 black-box contract, security/isolation boundary, invariant, or bug-regression tests to the production suite. Each promoted test must carry a 1-line rationale comment (`// contract: ...`, `// invariant: ...`, or `// regression: ...`, using the language's comment syntax) and a bullet under `### Production Suite` in the PR body.
- **Review standard:** `code-review` (Standards axis) audits every diff touching production suite paths against this promotion bar and ignores `<verify path>`.
```

`AGENTS.md` (or `CLAUDE.md`) pointer under `## Agent skills`:

```md
### Testing

Tiered testing: write verification proofs in `<verify path>`, keep `<production suite paths>` hands-off except promoted contract/invariant/regression tests. See `docs/agents/testing.md`.
```

## 1. TypeScript / JavaScript (Vite+/Vitest, Bun, pnpm monorepo)

Keep existing production paths as they are (for example `apps/*/test/` and `infra/src/*.test.ts`). Add a root `verify/` directory.

- **`tsconfig.json`** (root and any workspace config matching root globs):

  ```json
  {
    "exclude": ["node_modules", "dist", "verify"]
  }
  ```

- **Linter / formatter (`oxlint`, ESLint, `vite.config.ts`)**:
  - `oxlint`: add `"verify"` to `ignorePatterns` in `.oxlintrc.json` (or `lint.ignorePatterns` in `vite.config.ts`).
  - ESLint flat config: add `{ ignores: ["verify/**"] }`.
  - Vite+ formatter (`vp fmt --check`): add `"verify/**"` to `fmt.ignorePatterns` in `vite.config.ts`, and mirror that exclusion in custom `--changed` check/format filters.
- **Vitest / Vite+ root exclusion** — spread default excludes so `node_modules/` and `dist/` stay excluded:

  ```ts
  // For Vite+, import { configDefaults, coverageConfigDefaults, defineConfig } from "vite-plus/test/config" (or defineConfig from "vite-plus").
  import { configDefaults, coverageConfigDefaults, defineConfig } from "vitest/config";

  export default defineConfig({
    test: {
      exclude: [...configDefaults.exclude, "verify/**"],
      coverage: {
        exclude: [...coverageConfigDefaults.exclude, "verify/**"],
      },
    },
  });
  ```

- **`verify/vitest.config.ts`** — keep `configDefaults.exclude` intact so `node_modules/` never leaks in. In strict pnpm + Vite+ workspaces (where `vitest` is not hoisted at root), import from `"vite-plus/test/config"` here and `"vite-plus/test"` in verify proofs so module resolution finds Vite+'s bundled Vitest instead of throwing `ERR_MODULE_NOT_FOUND`; non-Vite+ repos use `"vitest/config"` and `"vitest"`:

  ```ts
  // Vite+: import { configDefaults, defineConfig } from "vite-plus/test/config";
  import { configDefaults, defineConfig } from "vitest/config";

  export default defineConfig({
    test: {
      include: ["verify/**/*.{test,spec}.ts"],
      exclude: [...configDefaults.exclude],
    },
  });
  ```

- **Repo check scripts** (such as `scripts/check.ts` `check:all` and `--changed`): filter out paths starting with `verify/` before linting, typechecking, or running production tests.
- **Targeted verify command** (`package.json` scripts):
  - Vite+: `"test:verify": "vp test run --config verify/vitest.config.ts"` (invoked as `pnpm test:verify verify/<file>`).
  - Vitest: `"test:verify": "vitest run --config verify/vitest.config.ts"` (invoked as `pnpm test:verify verify/<file>`).
  - Bun: `"test:verify": "bun test"` (invoked as `bun test verify/<file>`).
- **Optional local prune script** (ESM-safe on Node 24/26 in both `"type": "module"` and CJS repos; skips missing `verify/`, symlinks, directories, scaffolding, and invalid calendar dates):

  ```json
  {
    "scripts": {
      "prune:verify": "node --input-type=module -e \"import fs from 'node:fs'; import path from 'node:path'; if (!fs.existsSync('verify')) process.exit(0); const cut = Date.now() - 30 * 864e5; for (const f of fs.readdirSync('verify')) { const m = f.match(/^(\\d{4}-\\d{2}-\\d{2})-/); if (!m) continue; const d = new Date(m[1] + 'T00:00:00Z'); if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === m[1] && d.getTime() < cut) { const fp = path.join('verify', f); if (fs.lstatSync(fp).isFile()) fs.unlinkSync(fp); } }\""
    }
  }
  ```

  (Prefer the GitHub workflow in [workflows.md](workflows.md) for authoritative TTL pruning, including `git log` fallback and scaffolding preservation.)

## 2. Rust (Cargo workspace)

Keep existing workspace tests (`crates/*/tests/`, `tests/`) intact. Make `verify/` a standalone Cargo package sharing the workspace build cache so each proof compiles independently (~1s incremental) and a stale proof never breaks `cargo test --workspace`, `cargo clippy --workspace --all-targets`, or new proofs.

- **Root `Cargo.toml`**:

  ```toml
  [workspace]
  exclude = ["verify"]
  ```

- **Root `.gitignore`**:

  ```gitignore
  /verify/Cargo.lock
  ```

  Gitignoring `/verify/Cargo.lock` prevents routine lockfile and `release-please` churn.

- **`verify/Cargo.toml`**:

  ```toml
  [package]
  name = "verify"
  version = "0.0.0"
  edition = "2021"
  publish = false

  [dev-dependencies]
  # Depend on library workspace crates by relative path:
  # my-crate = { path = "../crates/my-crate" }
  ```

  List only workspace crates with a `lib` target in `[dev-dependencies]`; binary-only crates cannot be listed there, so test them by invoking the built binary.

- **`verify/src/lib.rs`** (empty file): required so Cargo parses `verify/Cargo.toml` cleanly when `verify/tests/` is empty (after Setup cleanup or TTL pruning).
- **`verify/.cargo/config.toml`**:

  ```toml
  [build]
  target-dir = "../target"
  ```

  Cargo reads `.cargo/config.toml` relative to `cwd`, not `--manifest-path`. Keep this file for commands run inside `verify/`, and pass `--target-dir target` explicitly when invoking Cargo from the repo root.

- **Proof layout**: set **Verify path:** to `verify/tests/` in `docs/agents/testing.md` (inside the excluded `verify/` Cargo package) and place each proof at `verify/tests/YYYY-MM-DD-<slug>.rs` (Cargo compiles it as its own integration test binary, isolated from sibling files; verified on `cargo`/`rustc` 1.101.0 that digit-prefixed stems compile cleanly).
- **Targeted verify command**:

  ```sh
  # From repo root: pass --target-dir target and the full file stem (without .rs)
  cargo test --manifest-path verify/Cargo.toml --target-dir target --test <file-stem>

  # Or from inside verify/ (uses verify/.cargo/config.toml):
  cd verify && cargo test --test <file-stem>
  ```

  Optional `justfile` recipes:

  ```just
  # Run one verification proof by file stem (e.g., 2027-01-02-smoke)
  verify name:
      cargo test --manifest-path verify/Cargo.toml --target-dir target --test {{name}}

  # Delete expired proofs older than N days (default 30)
  prune-verify days="30":
      #!/usr/bin/env bash
      set -euo pipefail
      [ -d verify/tests ] || exit 0
      cutoff="$(date -u -d "-{{days}} days" +%Y-%m-%d 2>/dev/null || date -u -v-{{days}}d +%Y-%m-%d)"
      find verify/tests -maxdepth 1 -name '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-*.rs' -print0 | while IFS= read -r -d '' f; do
        d="$(basename "$f" | cut -c1-10)"
        if [[ "$d" < "$cutoff" ]]; then
          rm -v "$f"
        fi
      done
  ```

## 3. Python (`pytest`)

Keep existing production paths (`tests/`) intact. Add a root `verify/` directory.

- **`pyproject.toml`**:

  ```toml
  [tool.pytest.ini_options]
  testpaths = ["tests"]
  norecursedirs = ["verify", ".git", ".venv", "dist", "build"]

  [tool.ruff]
  extend-exclude = ["verify"]

  [tool.mypy]
  exclude = ["^verify/"]

  [tool.pyright]
  exclude = ["verify"]
  ```

- **Targeted verify command**:

  ```sh
  pytest -o norecursedirs= verify/<file>.py
  ```

  (Overrides `norecursedirs` only for the explicit path you pass.)

## 4. Ephemeral mode (`TTL: 0`)

For repos that want zero committed disposable proofs:

- **`.gitignore`** (unignore any committed verify scaffolding for your stack):

  ```gitignore
  verify/*
  !verify/README.md
  # Vitest / Vite+:
  # !verify/vitest.config.ts
  # Rust:
  # !verify/Cargo.toml
  # !verify/src/
  # !verify/.cargo/
  ```

- Omit `.github/workflows/prune-verify.yml`.
- Keep `.github/workflows/label-prod-suite.yml` so production suite changes remain visible on PRs.
- Record ``**Verify TTL:** `0` (gitignored/ephemeral)`` in `docs/agents/testing.md`.

## 5. `verify/README.md` template

Adapt the TTL line to match `docs/agents/testing.md` (use the ephemeral note when `TTL: 0`).

```md
# Verification Proofs (Disposable)

Files in this directory are **disposable agent verification proofs** written while implementing changes.

- **Excluded from CI, releases, typechecks, and linters.**
- **May be stale.** Do not edit, run, or "fix" existing files from prior runs.
- **Naming:** `YYYY-MM-DD-<slug>.<ext>` (UTC date prefix).
- **Retention:** Pruned after `30d` by `.github/workflows/prune-verify.yml` (full history stays in `git log -- verify/`).
- **Permanent tests:** Promote contract, invariant, or bug-regression tests to the production suite instead of keeping them here. See `docs/agents/testing.md`.
```
