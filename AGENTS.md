# Chezmoi Dotfiles Instructions

- Chezmoi source names encode target paths and attributes: for example,
  `dot_config/` deploys to `~/.config/`. Check `.chezmoiignore` for repo-only and
  OS-specific paths.
- Define fetched plugins and assets in `.chezmoiexternal.toml`; keep their
  downloaded contents external.
- Keep repo-only agent guidance here. Before editing another `AGENTS.md`, check
  whether chezmoi manages its target; managed copies change user-level behavior.
- Deployment is a separate, user-approved step. Scope `chezmoi apply` to the
  changed targets after explicit direction or confirmed proposal; otherwise
  report that the source changed but the targets remain unapplied.

## Managed Surfaces

- TypeScript tooling is a pnpm workspace. Verify package-local changes with that
  package's scripts; verify shared tooling and cross-package changes from the
  root.
- Edit Tern config in `tern/`. Each OS's Tern config directory in the source
  state holds only stubs that include it; add a stub to every OS tree when
  adding a file (`tern/os-trees.test.ts` checks).
- T3 Code settings: edit the managed entries in `t3/settings.managed.json`
  (server), `t3/client-settings.managed.json` (desktop), and
  `t3/keybindings.managed.json` (keybindings, merged by `(command, when)`);
  keys and bindings left out are T3 Code's own state and defaults.
- Zed: edit `dot_config/zed/` (managed whole); Windows's
  `AppData/Roaming/Zed/` holds only stubs that include it
  (`dot_config/zed/zed.test.ts` checks). Check keymap actions against
  `zed --dump-all-actions`.
- Theme variants: adding one or changing what a variant touches →
  `dot_themes/docs/adding-a-variant.md`.
- Installed skill changes are complete only when `dot_agents/skills/` and the
  provenance lockfile at `dot_local/state/skills/dot_skill-lock.json` agree.
- Global agent instructions live in `GLOBAL_AGENTS.md.tmpl` (repo-only);
  `dot_pi/agent/AGENTS.md.tmpl`, `dot_gemini/AGENTS.md.tmpl`, and
  `dot_config/opencode/AGENTS.md.tmpl` are stubs that include it.

## Agent skills

### Issue tracker

Issues and PRDs are tracked in GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage uses the five canonical labels. See `docs/agents/triage-labels.md`.

### Domain docs

This repository uses multiple domain contexts: Pi agent configuration and Theming.
See `docs/agents/domain.md`.
