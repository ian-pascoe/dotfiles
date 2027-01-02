# Dotfiles Instructions

- This repository lives at `~/src/dotfiles` and is managed with
  `mise dot` and `mise bootstrap`.
- `~/.config/mise` is symlinked to `.config/mise/`:
  - `.config/mise/config.toml` holds `[settings]` and `[tools]` only (kept
    single-file so `t3flare` containers can hash and symlink it directly).
  - `.config/mise/conf.d/` holds `10-dotfiles.toml`, `20-merges.toml`, and
    `40-tasks.toml`.
  - `.config/mise/config.macos.toml` holds macOS-only bootstrap hooks, Hex
    merges, LaunchAgents, and macOS defaults (auto-loaded via `miserc.toml`).
- Static files under `home/` use real target names and real git `+x` modes (no
  chezmoi filename prefixes). Most entries deploy as live symlinks on Unix.
- Keep repo-only agent guidance here. Before editing global agent templates
  under `templates/agents/`, note that rendered copies change user-level
  behavior across harnesses.
- Applying changes to `$HOME` (`mise dot apply`, `mise bootstrap`,
  `mise run bootstrap`) is a separate, user-approved step. Preview with
  `mise run dot-diff` (runs `mise dot diff` plus `scripts/merge-managed.ts --diff`)
  before applying; otherwise report that the repo changed and remains unapplied.
- Live-agent hot dotfiles cutover: run `mise bootstrap --skip tools` while agent
  CLIs are active. After structural dotfiles layout changes, confirm both Mac
  (`mise run dot-diff`) and `t3flare` (`t3flare-settings.get_status` /
  `check_skill_updates`).

## Managed Surfaces

- TypeScript tooling is a pnpm workspace (`home/.pi/agent` + root). Verify
  package-local changes with that package's scripts; verify shared tooling and
  cross-package changes from the root.
- Tern config lives in `tern/` (`tern/plugins/` deployed via a single
  `symlink-each` entry with macOS/Linux/Windows variants; `tern/settings.managed.json`
  merged by `scripts/merge-managed.ts`).
- Native recursive merges live in `merges/` (`gemini-settings.json`,
  `antigravity-cli-settings.json`, `hex/settings.managed*.json`).
- Non-recursive / custom JSON merges are applied by `scripts/merge-managed.ts`:
  - T3 Code settings: edit `merges/t3/settings.managed.json` (server),
    `merges/t3/client-settings.managed.json` (desktop), and
    `merges/t3/keybindings.managed.json` (merged by `(command, when)`).
  - Tern settings: edit `tern/settings.managed.json`.
- Third-party setup scripts: inspect `get-started.md`/setup scripts before
  running so they cannot silently inject vendor skills into `~/.agents/skills`
  or unmanaged global CLIs outside `.config/mise/config.toml`.
- Theme variants live in `themes/` (with wallpapers listed in
  `themes/wallpapers.toml`): adding one or changing what a variant touches →
  `themes/docs/adding-a-variant.md`.
- `skills`-CLI-managed skill changes are complete only when
  `home/.agents/skills/` and the provenance lockfile at
  `home/.local/state/skills/.skill-lock.json` agree. Local `ian-voice`,
  `.ardia-skill` vendor skills (`ardia`, `cua-driver`), and the `rex` CLI stub
  are not tracked in `.skill-lock.json`.
- Global agent instructions live in `templates/agents/GLOBAL_AGENTS.md.tera`;
  `templates/agents/{opencode,gemini,pi}-AGENTS.md.tera` include it.

## Agent skills

### Issue tracker

Issues and PRDs are tracked in GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage uses the five canonical labels. See `docs/agents/triage-labels.md`.

### Domain docs

This repository uses multiple domain contexts: Pi agent configuration and Theming.
See `docs/agents/domain.md`.
