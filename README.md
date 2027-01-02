# dotfiles

Ian Pascoe's dotfiles for macOS, Linux (including WSL and `t3flare` containers),
and Windows, managed with [`mise dot`](https://mise.jdx.dev/) and
`mise bootstrap`.

## Install

On macOS or Linux, install `mise` and bootstrap these dotfiles into
`~/src/dotfiles`:

```sh
curl -fsSL https://mise.run | sh
mise bootstrap --from ian-pascoe/dotfiles --from-dir ~/src/dotfiles --config-dir .config/mise
```

On Windows (PowerShell):

```powershell
winget install jdx.mise # or: scoop install mise
mise bootstrap --from ian-pascoe/dotfiles --from-dir "$HOME\src\dotfiles" --config-dir .config/mise
```

On `t3flare` containers (where `MISE_GLOBAL_CONFIG_FILE` is set):

```sh
env -u MISE_GLOBAL_CONFIG_FILE mise bootstrap \
  --from ian-pascoe/dotfiles \
  --from-dir /root/src/dotfiles \
  --config-dir .config/mise \
  -E t3flare --yes
```

### Prerequisites

- [Git](https://git-scm.com/)
- [mise](https://mise.jdx.dev/) (`>= v2026.12.22`)
- A native package manager: [Homebrew](https://brew.sh/) on macOS, APT on
  Linux, or [Scoop](https://scoop.sh/) on Windows.

## Day-2 Usage

```sh
mise run dot-diff    # preview dotfile + managed JSON merge diffs
mise dot apply       # apply symlinks, templates, and native merges
mise run bootstrap   # run post-dotfiles idempotent tasks (merges, theme links, wallpapers, caches)
mise bootstrap --yes # converge everything (tools, macOS defaults/launchd, dotfiles, tasks)
```

`upgrade-all` upgrades packages across every package manager and pulls
`~/src/dotfiles`.

## What's inside

| Area              | Tools                                                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| Shells            | Zsh, Bash, PowerShell, [Starship](https://starship.rs/) prompt                                        |
| Editor            | [Neovim](https://neovim.io/) ([LazyVim](https://www.lazyvim.org/))                                    |
| Terminals         | Ghostty, WezTerm, Tern, Rex, Herdr                                                                    |
| Window management | AeroSpace, JankyBorders, Karabiner-Elements, Hammerspoon (macOS); GlazeWM, YASB, AutoHotkey (Windows) |
| CLI tools         | bat, btop, fastfetch, k9s, lsd, yazi, spotify-player                                                  |
| Coding agents     | [Pi](https://github.com/badlogic/pi-mono) config, extensions, and skills                              |
| Themes            | 100+ coordinated themes with wallpapers, in light and dark variants                                   |

## Layout

Files use their real target names and git executable bits—no filename mangling.

| Path            | Purpose                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `.config/mise/` | `config.toml` (`[settings]` + `[tools]`), `config.macos.toml` (macOS bootstrap), and `conf.d/` (`dotfiles`, `merges`, `tasks`) |
| `home/`         | Static dotfiles mirroring `~` (`.config/`, `.local/bin/`, `.pi/`, `.agents/`, `Library/`, `Documents/`)                        |
| `templates/`    | Tera v2 templates (global agent instructions, `offrig`, `~/.ssh/config`)                                                       |
| `merges/`       | Managed JSON/TOML fragments for native `merge = true` and `merge-managed.ts`                                                   |
| `tern/`         | Shared Tern plugins and `settings.managed.json` (deployed across all 3 OSes)                                                   |
| `themes/`       | Theme variants deployed to `~/.themes` + `wallpapers.toml`                                                                     |
| `scripts/`      | Cross-platform Node TypeScript bootstrap tasks and tests                                                                       |
| `Brewfile`      | macOS Homebrew packages                                                                                                        |
| `docs/`         | Design notes, specs, and research                                                                                              |

## Packages

Shared CLI tools and runtimes are declared in
[`.config/mise/config.toml`](.config/mise/config.toml) and installed by
`mise bootstrap`. OS packages live in the native package manager's manifest:

- macOS: [`Brewfile`](Brewfile)
- Linux: [`home/.config/packages/apt.txt`](home/.config/packages/apt.txt)
- Windows: [`home/.config/scoop/scoopfile.json`](home/.config/scoop/scoopfile.json)

See [docs/package-ownership.md](docs/package-ownership.md) for which manager
owns what. `install-package-manifests` installs from the manifests, and
`sync-package-manifests` snapshots what each host has installed without
changing the manifests.

## Themes

Every themed app reads its theme through `~/.config/theme`, a link to the
active variant in `~/.themes/`. Switch themes with:

```sh
list-themes                       # list available themes
set-theme tokyo-night             # switch theme family, keeping the saved mode
set-theme gruvbox light           # switch family and mode
set-mode toggle                   # switch light/dark for the current theme
random-theme                      # pick a random theme
```

Windows has PowerShell equivalents (`Set-Theme.ps1`, `List-Themes.ps1`, ...).
To add a theme, see
[themes/docs/adding-a-variant.md](themes/docs/adding-a-variant.md).

## Development

Repo tooling (formatting, linting, tests for themes and scripts) is a
[pnpm](https://pnpm.io/) workspace driven by [Vite+](https://viteplus.dev/)
(`vp`), configured in `vite.config.ts`:

```sh
pnpm install        # also installs the pre-commit hook
pnpm format         # vp fmt
pnpm lint           # vp lint
pnpm typecheck      # tsc, then each package's typecheck via vp run
pnpm test           # vp test run
vp check            # format + lint + type-aware checks in one pass
```

## Acknowledgements

- [mise](https://mise.jdx.dev/) by Jeff Dickey
- Wallpaper sources and credits are listed in
  [`themes/wallpapers.toml`](themes/wallpapers.toml)

## License

My own work in this repo is licensed under the [MIT License](LICENSE).

Third-party content keeps its original license and is not covered by it:

- Agent skills in `home/.agents/skills/` and `home/.gemini/config/skills/` from
  other authors. Sources for `skills`-CLI-managed skills are recorded in
  [`home/.local/state/skills/.skill-lock.json`](home/.local/state/skills/.skill-lock.json);
  `ian-voice` is Ian's own skill, `ardia` and `cua-driver` carry `.ardia-skill`
  manifests, and `rex` is an installed CLI stub.
- Wallpapers, whether stored in `themes/*/backgrounds/` or listed in
  [`themes/wallpapers.toml`](themes/wallpapers.toml).
- Color palettes ported from upstream themes, which belong to their authors.
