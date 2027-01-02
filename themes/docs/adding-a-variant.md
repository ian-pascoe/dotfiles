# Adding a theme variant

A variant is a folder `themes/<variant>/` (deployed to `~/.themes/`) plus
entries in three shared files. `themes/themes.test.ts` checks every piece below; the
variant is done when `pnpm test` is green and `pnpm check-nvim <variant>`
applies its colorscheme with no error.

Name variants in kebab case. A family's dark variant usually takes the family
name (`horizon`, light `horizon-bright`); see `themes/GLOSSARY.md` for families and
modes.

## 1. Per-app files: the generator

1. Seed a roles file from Ghostty's bundled theme when one exists (catalog:
   `/Applications/Ghostty.app/Contents/Resources/ghostty/themes/`):
   `pnpm new-variant seed <variant> --ghostty "<Name>" [--family <family>]`.
   Without a Ghostty theme, seed a template and fill the terminal colors from
   the theme's upstream terminal or VS Code colors.
2. Tune `themes/tools/roles/<variant>.json` against the real theme
   (upstream Neovim plugin palette, VS Code theme): seeded semantic roles are
   blends and guesses. In light variants, darken `muted`, `dim` and `comment`
   until they read on the background.
3. When an upstream port exists (bat `.tmTheme`, yazi flavor), drop it in and
   pin it to a commit with a source comment, as `themes/dawnfox/bat.tmTheme` does.
4. `pnpm new-variant generate <variant>` writes every missing per-app file.
   It skips files that exist, so upstream files from step 3 survive; `--force`
   regenerates. Yazi flavor symlinks are synced by `mise run sync-theme-links`.

## 2. Shared files the generator leaves to you

- **Neovim**, `home/.config/nvim/lua/plugins/colorscheme.lua`: a `theme_specs`
  entry for a new plugin, or an alias line when the plugin is already used
  (one entry per repo; the test enforces it). Read the plugin's source for its
  setup API, colorscheme names and transparency option. Then run
  `pnpm check-nvim <variant>...`: it loads each variant in a sandboxed
  headless Neovim and fails when the colorscheme does not apply (LazyVim
  silently falls back to `habamax`).
- **hunk**, `home/.config/shell/interactive.sh`: a `case` line mapping the
  variant to the closest name in `themes/tools/hunk-themes.txt`, unless
  the variant's own name is in that list. Refresh the list after upgrading
  hunk with `pnpm hunk-themes`.
- **Wallpaper**, `themes/wallpapers.toml`: an entry `[<variant>]` with
  `files = [{ name = "background-1.jpg", url = "..." }]` and its credit line in
  the header list. If an image has no public source, place it under
  `themes/<variant>/backgrounds/` instead; `themes/themes.test.ts` accepts
  either. Pick a Pexels or free (not Unsplash+) Unsplash photo matching
  the variant's mode and palette, unused elsewhere in the file. Photo quality
  and palette fit come first; among strong candidates prefer Christian
  imagery, then nature, cityscape, technology, and keep church and chapel
  shots a minority of the set. Wikimedia and Pixabay block automated
  downloaders. Look at the photo before choosing (fetch
  `https://images.pexels.com/photos/<id>/pexels-photo-<id>.jpeg?w=640`, or
  `.png` for some newer uploads, and read the image).

## Several variants at once

Give each parallel agent its own variants and have it write the shared-file
pieces as snippets in a scratch folder; merge them in one pass, since
concurrent edits to the shared files collide. Commit one variant or family
per commit, as the history does.
