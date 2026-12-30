# `offrig` Configuration, Diagnostics, and Provider Reference

Load this reference when configuring `offrig.toml`, triaging `offrig doctor` / **Local daemon** issues, or dealing with **Provider**-specific behavior.

## Configuration Layers & `offrig init`

`offrig` layers configuration in ascending precedence:

1. User-global `~/.config/offrig/config.toml` (override path via `OFFRIG_CONFIG`): **Rigs**, `default_rig`, user-local `[secrets.<NAME>]`, **Shim** policy, and `[update] notify = false` (opt-out for interactive terminal update notices).
2. Repository `offrig.toml` (checked in): declarative **Environment** (`[env]`), **Deps Snapshot** dependencies (`[deps]`), `[sync]`, `[resources]`, and `[run]`.
3. Worktree-local gitignored `offrig.local.toml`: per-machine overrides and local `[secrets.<NAME>]`.

Generate a starter `offrig.toml` from detected lockfiles and `mise` files with `offrig init` (or preview with `offrig init --stdout`).

### Key `offrig.toml` Sections

- `[env]`: `image` or `dockerfile` (omit both for curated Ubuntu 24.04 + `mise`), `packages`, `setup`.
- `[deps]`: `enabled`, `lockfiles`, `command`, `auto_update` (set `true` to auto-apply incremental dependency updates when lockfiles change).
- `[sync]`: `remote_only` (**Remote-only paths** kept exclusively in **Deps Snapshots** and **Sandboxes**, e.g. `node_modules`, `/target`, `.venv`), `include` (gitignored paths inside the **Worktree** root), `conflict` (`fail`, `overwrite`, `keep-local`), `git` (`auto`, `full`, `off`).
- `[resources]`: `cpu`, `memory_mib`, `disk_mib`, `idle_minutes`, `hold_cap_minutes`, `memory_guard`.
- `[run]`: `ports`, `docker` (`"off"`, `"dind"`, or `"host"`), `secrets` (names only), `[run.env]` (string literals or `true` for host env passthrough).

## Diagnostics & Local Daemon Triage

1. Run `offrig_doctor` (or `offrig doctor --json`; pass `offline: true` / `--offline` for fast local checks without probing remote **Rigs**).
2. Inspect configured **Rigs** with `offrig_rig_list` (`offrig rig ls --json`) and live reachability/capabilities/ceilings with `offrig_rig_status` (`offrig rig status --json`).
3. Inspect the current **Worktree**'s **Environment**, **Deps Snapshot** cache state, **Sandbox** state, and drift flags with `offrig_status` (`offrig status --json`).
4. Check the **Local daemon** (`offrig daemon status --json`) if warm connections or file-watcher indexing look stale; run `offrig daemon stop` to recycle it cleanly (the next **Run** auto-starts it).
5. Use `--no-daemon` on CLI runs or `offrig mcp --no-daemon` to bypass `daemon.sock` while isolating daemon vs. **Provider** issues.

## MCP Server Flags & Environment Limits

`offrig mcp` runs as a local stdio JSON-RPC 2.0 server:

- `--cwd <PATH>`: default **Worktree** directory when a tool call omits `cwd`.
- `--rig <NAME>`: default **Rig** when a tool call omits `rig`.
- `--no-daemon`: run `offrig_run` and `offrig_sync_pull` in-process instead of through the **Local daemon**.
- `--read-only`: advertise and allow only the 8 read-only tools server-side (`offrig_status`, `offrig_doctor`, `offrig_rig_list`, `offrig_rig_status`, `offrig_sandbox_list`, `offrig_sandbox_status`, `offrig_snap_list`, `offrig_snap_inspect`).
- `OFFRIG_MCP_MAX_OUTPUT_BYTES`: overrides the default `256 KiB` per-stream output capture cap (and raises the default `4 MiB` per-call ceiling).
- `OFFRIG_MCP_MAX_FRAME_BYTES`: overrides the default `16 MiB` inbound JSON-RPC line cap.

If a client registers multiple MCP roots, always pass `cwd` explicitly on **Worktree**-scoped tool calls (`offrig mcp` fails fast listing available roots rather than guessing).

## Provider-Specific Notes

- **`local` & `ssh` (Docker / Podman):** Full **Base Snapshot** and **Deps Snapshot** sharing, live `offrig_sandbox_resize` for CPU/memory, and optional `docker = "dind"` or `docker = "host"`. `docker = "host"` requires explicit user-local opt-in (`allow_host_docker = true` in `[rigs.<NAME>]` or `offrig rig add --allow-host-docker`).
- **`daytona` / `boat` / `cloudflare` / `modal` / `e2b` / `instavm` / `vercel`:** Managed cloud **Providers** with remote **Snapshots** and automatic idle stop. Check `offrig_rig_status` for per-**Provider** `supports_resize`, `max_cpu`, `max_memory_mib`, and `max_disk_mib`. On `vercel`, sessions touched by `[run].secrets` or `0x04` git credentials disable unattended auto-snapshotting until an explicit scanned `offrig sandbox stop`, and expired snapshots fail loud with `offrig sandbox reset`.
- **`sprites` (Fly Sprites 2):** Shares **Base Snapshots**, **Deps Snapshots**, and **Saved Snapshots** across **Sandboxes** via `/fork` Template Sprites (`Sprites-Api-Version: 2026-12-01`), supports CPU and memory `offrig_sandbox_resize`, and requires enabling **Sprites 2** in Fly.io Organization Settings. Legacy `sprites_1` Sandboxes remain readable and can be migrated with `offrig sandbox reset`.

## Operations Kept CLI-Only

Interactive sessions (`offrig shell`), foreground port-forward holds (`offrig sandbox forward`), **Rig** provisioning/mutations (`offrig rig add|rm|default|deploy|upgrade|rotate-token|destroy`), **Shim** setup (`offrig shim`), **Local daemon** lifecycle (`offrig daemon start|stop`), `offrig init`, `offrig skill`, `offrig update`, and bulk multi-**Worktree** `--all` flags on `offrig sandbox stop` / `offrig sandbox rm` remain CLI-only by design.
