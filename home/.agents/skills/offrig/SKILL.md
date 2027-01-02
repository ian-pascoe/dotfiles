---
name: offrig
description: Offload heavy or shared-machine builds, tests, linters, and installs onto snapshotted remote Sandboxes with offrig. Use when running CPU/memory-intensive commands, configuring offrig.toml, recovering from Write-back conflicts, OOM, or Daytona disk-cap/snap prune limits, or managing Sandboxes, Snapshots, and Rigs.
license: MIT
compatibility: Requires the offrig CLI on PATH or a connected offrig MCP server.
---

# Offload Commands with `offrig`

`offrig` runs commands inside a persistent, snapshotted **Sandbox** bound to the current local **Worktree** on a **Rig**, syncing source deltas out and applying **Write-back** automatically so the local **Worktree** stays the source of truth.

## When to Offload vs. Run Locally

- **Offload** heavy or long-running commands: test suites, builds (`cargo`, `pnpm`, `pytest`, `go test`), typechecks, linters, codegen, and dependency installs.
- **Run locally** fast, cheap operations: `git status`/`diff`/`log`, file reads/edits, and quick search.

## Prefer MCP Tools; Fall Back to Unambiguous CLI

When the `offrig` MCP server is connected, prefer its structured `offrig_*` tools directly instead of shelling out:

- **Execute & recover:** `offrig_run`, `offrig_sync_pull`
- **Inspect (read-only):** `offrig_status`, `offrig_doctor`, `offrig_rig_list`, `offrig_rig_status`, `offrig_sandbox_list`, `offrig_sandbox_status`, `offrig_snap_list`, `offrig_snap_inspect`
- **Manage Sandboxes:** `offrig_sandbox_resize`, `offrig_sandbox_reset`, `offrig_sandbox_stop`, `offrig_sandbox_rm`
- **Manage Snapshots:** `offrig_snap_build`, `offrig_snap_save`, `offrig_snap_rollback`, `offrig_snap_prune`, `offrig_snap_rm`

Always pass `cwd` explicitly when working across multiple **Worktrees** (the MCP server fails fast if multiple roots are registered and `cwd` is omitted). Pass `cmd` as an argv array (never wrap in `sh -c` unless shell syntax is required).

When MCP is unavailable, use the CLI with `--` and structured JSON output:

```sh
offrig --json -- cargo test
offrig --report-file .offrig-report.json -- pnpm test
```

- Prefer `ls` for CLI listing/status subcommands (`offrig rig ls`, `offrig sandbox ls [--all]`, `offrig snap ls`, `offrig status`, `offrig rig status`; `list` is also accepted as an alias for `ls`).
- If `offrig` (or `offrig status`) warns `.git/objects` exceeds `sync.git_max_bytes`, raise `[sync] git_max_bytes` in `offrig.toml` (or `offrig.local.toml`).

## Worktree Isolation, Write-Back, and Flags

- Each local **Worktree** gets its own persistent **Sandbox** on the active **Rig** automatically; parallel branches never clobber one another.
- Use `isolated: true` (`--isolated`) for clean-room checks or concurrent experiments that must not mutate the persistent **Sandbox**.
- Use `ro: true` (`--ro`) to skip automatic **Write-back** on commands that only inspect or run tests; combine with `pull` (`--pull <GLOB>`) to pull specific generated artifacts or **Remote-only paths** back locally.
- Use `recreate: true` (`--recreate`) or `offrig_sandbox_reset` (`offrig sandbox reset`) when the **Environment** or lockfiles drifted and you want a fresh fork from the latest **Base Snapshot** / **Deps Snapshot**.
- On `offrig_run`, tune `timeout_secs` for long builds and `max_output_bytes` (or `OFFRIG_MCP_MAX_OUTPUT_BYTES`) if bounded head+tail output was truncated.

## Deterministic Exit Codes and Recovery

| Code | Meaning | Recovery |
| --- | --- | --- |
| `0` | Remote command succeeded | Inspect `stdout`, `writeback`, and `telemetry`. |
| `1..=123` | Remote command failed (normal build/test failure) | Read `stdout`/`stderr` and fix the code. (`isError: false` over MCP.) |
| `124` | **Write-back** conflict aborted atomically (local file edited during **Run**) | Inspect `writeback.conflicts`, then call `offrig_sync_pull` with `conflict: "keep-local"` or `conflict: "overwrite"` (CLI: `offrig sync pull --conflict=keep-local` or `offrig sync pull --force`). |
| `125` | `offrig`, config, **Provider**, sync, or `run_timeout` error | Read `error.code` and `error.message`; check `offrig_doctor` / `offrig_rig_status`. |
| `126` | Remote command not executable | Fix permissions or entrypoint in the **Worktree** / **Environment**. |
| `127` | Remote command not found inside **Sandbox** | Check `offrig_status`, rebuild **Base Snapshot** / **Deps Snapshot** (`offrig_snap_build`), or verify `mise`/PATH. |
| `128+N` | Remote process killed by signal `N` (e.g. `137` = `SIGKILL` / OOM) | Check `telemetry.oom_events` and see OOM Recovery below. |

## OOM Recovery

When a **Run** exits `137` or `telemetry.oom_events` is non-empty:

1. Read `telemetry.oom_events` (identifies killed process, RSS, working set, and threshold key).
2. Check **Rig** ceilings and live resize support via `offrig_rig_status` (and current limits via `offrig_sandbox_status`).
3. Either resize the **Sandbox** live with `offrig_sandbox_resize` (`memory_mib`, `cpu`, `disk_mib`) or re-run with lower parallelism (for example `CARGO_BUILD_JOBS=2` or `--max-workers=2`).

## Snapshot Lifecycle

- **Base Snapshot** and **Deps Snapshot** are built automatically on first **Run** or explicitly with `offrig_snap_build` (`target: "base" | "deps" | "all"`).
- Install snapshot-persisted tools into standard persistent bin directories (`/usr/local/bin` or `~/.local/bin`), keeping them out of ephemeral `/tmp` or hardcoded cache `PATH`s.
- Capture a named **Saved Snapshot** from the current **Worktree**'s persistent **Sandbox** with `offrig_snap_save`, inspect with `offrig_snap_inspect` / `offrig_snap_list`, restore non-interactively with `offrig_snap_rollback`, and reclaim storage with `offrig_snap_prune` (`dry_run: true` first) or `offrig_snap_rm`.
- Clean up idle or unwanted **Sandboxes** with `offrig_sandbox_stop` and `offrig_sandbox_rm`.

## Local Trust Boundary and Secrets

- Never print, echo, log, or inspect secret values or **Provider** credentials.
- Pass secret **names** only via `secrets` (`--secret <NAME>`), referencing user-local `[secrets.<NAME>]` definitions; never pass secret values in literal `env`.
- Never pass `allow_secrets: true` (`--allow-secrets`) to `offrig_snap_save` unless the user explicitly approves skipping the pre-snapshot secret scan.
- Checked-in `offrig.toml` cannot define local secret command resolvers, escape the **Worktree** root via `sync.include`, or enable host Docker socket mounting without user-local opt-in.

## Additional Reference

For `offrig.toml` configuration, `offrig init`, `offrig doctor` / **Local daemon** triage, MCP server flags/limits, and **Provider**-specific details, read [references/troubleshooting-and-config.md](references/troubleshooting-and-config.md).
