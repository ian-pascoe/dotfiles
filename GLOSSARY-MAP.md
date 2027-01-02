# Glossary Map

Read the glossary for the source area being changed. For changes spanning
contexts, read every affected glossary. Cross-context architectural decisions
live in `docs/adr/`.

## Contexts

- **Pi agent configuration** (`home/.pi/agent/GLOSSARY.md`, not yet created):
  Pi settings, extensions, and runtime behavior under `home/.pi/agent/`
- [Theming](./themes/GLOSSARY.md): theme folders under `themes/`, the
  `set-theme` family of scripts in `home/.local/bin/`, and the per-app wiring to
  `~/.config/theme`

## Relationships

- **Theming → Pi agent configuration**: each theme variant ships a `pi.json`;
  Pi loads them from `~/.themes` and its `active-theme` extension applies the
  variant the current theme link points at.
