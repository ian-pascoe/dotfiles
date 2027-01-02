##=========================================
## ~/.config/shell/interactive.sh
##=========================================
# Shared interactive config for bash and zsh. Keep this file valid in both;
# use $_shell_name for tools that emit shell-specific init scripts.

if [ -n "${ZSH_VERSION:-}" ]; then
  _shell_name='zsh'
elif [ -n "${BASH_VERSION:-}" ]; then
  _shell_name='bash'
else
  return 0
fi

## Init Script Cache (_shell_init_cache)
if [ -f "$HOME/.config/shell/init-cache.sh" ]; then
  source "$HOME/.config/shell/init-cache.sh"
fi

## Editor
if command -v nvim &>/dev/null; then
  alias vim='nvim'
fi

# Inside a Rex session, use neopane, matching $EDITOR in ~/.profile.
if [ -n "${REX_SESSION:-}" ] && command -v neopane &>/dev/null; then
  alias nvim='neopane'
fi

## LSD
if command -v lsd &>/dev/null; then
  alias ls='lsd'
fi
alias l='ls'
alias ll='ls -l'
alias lla='ls -lA'
alias la='ls -A'
alias lt='ls --tree'
alias ltla='ls -lA --tree'

## Bat
if command -v bat &>/dev/null; then
  alias cat='bat --style=plain --paging=never'
fi

## Yazi
if command -v yazi &>/dev/null; then
  alias y='yazi'
fi

## Lazygit
if command -v lazygit &>/dev/null; then
  alias lg='lazygit'
fi

## Terraform
if command -v terraform &>/dev/null; then
  alias tf='terraform'
fi

## Brewfile
if command -v brew &>/dev/null; then
  brew() {
    command brew "$@"
    case "$1" in
    install | uninstall | remove | upgrade)
      command brew bundle dump --force --no-cargo --no-go --no-npm --no-uv --file="$HOME/Brewfile"
      ;;
    esac
  }
fi

## Hunk
if command -v hunk &>/dev/null; then
  hunk() {
    if [[ "$1" == "diff" ]]; then
      shift
      local _hunk_theme
      _hunk_theme="$(basename "$(readlink ~/.config/theme)")"
      command hunk diff \
        --watch \
        --transparent-bg \
        --mode stack \
        --wrap \
        --theme "$(
          case "$_hunk_theme" in
          catppuccin) echo catppuccin-mocha ;;
          gruvbox) echo gruvbox-dark-medium ;;
          kanagawa) echo kanagawa-wave ;;
          everforest) echo everforest-dark ;;
          dracula) echo dracula ;;
          solarized) echo solarized-dark ;;
          one-dark) echo one-dark-pro ;;
          vesper) echo vesper ;;
          flexoki) echo github-dark-default ;;
          cyberdream) echo github-dark-high-contrast ;;
          carbonfox) echo github-dark-default ;;
          vague) echo min-dark ;;
          moonfly) echo vitesse-black ;;
          monokai-pro) echo monokai ;;
          oxocarbon) echo github-dark-default ;;
          melange) echo vitesse-dark ;;
          matte-black) echo vitesse-black ;;
          osaka-jade) echo everforest-dark ;;
          eldritch) echo synthwave-84 ;;
          black-metal) echo vitesse-black ;;
          modus-operandi) echo github-light-high-contrast ;;
          modus-vivendi) echo github-dark-high-contrast ;;
          zenbones-light) echo github-light ;;
          miasma) echo gruvbox-dark-soft ;;
          iceberg) echo github-dark-dimmed ;;
          mellow) echo vitesse-black ;;
          kanso) echo kanagawa-dragon ;;
          nightfly) echo material-theme-ocean ;;
          duskfox) echo rose-pine-moon ;;
          terafox) echo poimandres ;;
          ristretto) echo monokai ;;
          gruvbox-material) echo gruvbox-dark-medium ;;
          sonokai) echo monokai ;;
          nordic) echo nord ;;
          solarized-osaka) echo solarized-dark ;;
          tokyodark) echo tokyo-night ;;
          jellybeans) echo gruvbox-dark-hard ;;
          bluloco) echo github-dark-dimmed ;;
          embark) echo dracula ;;
          no-clown-fiesta) echo vesper ;;
          kanagawa-paper) echo kanagawa-dragon ;;
          boo) echo red ;;
          retro-82) echo night-owl ;;
          ethereal) echo tokyo-night ;;
          hackerman) echo vitesse-black ;;
          lumon) echo github-dark-dimmed ;;
          tokyo-night-day) echo github-light-default ;;
          gruvbox-light | gruvbox-material-light) echo gruvbox-light-medium ;;
          kanso-pearl) echo kanagawa-lotus ;;
          melange-light) echo vitesse-light ;;
          dawnfox) echo rose-pine-dawn ;;
          cyberdream-light) echo github-light-high-contrast ;;
          flexoki-light | oxocarbon-light) echo github-light-default ;;
          iceberg-light | bluloco-light) echo github-light ;;
          monokai-pro-light | no-clown-fiesta-light) echo min-light ;;
          zenbones-dark) echo min-dark ;;
          github-dark) echo github-dark-default ;;
          github-light) echo github-light-default ;;
          vscode-dark) echo dark-plus ;;
          vscode-light) echo light-plus ;;
          xcode-dark) echo github-dark-default ;;
          xcode-light) echo github-light-default ;;
          darcula) echo ayu-dark ;;
          cobalt2) echo night-owl ;;
          shades-of-purple) echo material-theme-palenight ;;
          light-owl) echo night-owl-light ;;
          everblush) echo everforest-dark ;;
          material-ocean) echo material-theme-ocean ;;
          material-lighter) echo material-theme-lighter ;;
          palenight) echo material-theme-palenight ;;
          alabaster) echo min-light ;;
          alabaster-dark) echo min-dark ;;
          selenized-dark) echo solarized-dark ;;
          selenized-light) echo solarized-light ;;
          nightfox) echo github-dark-dimmed ;;
          dayfox) echo solarized-light ;;
          nordfox) echo nord ;;
          bamboo) echo everforest-dark ;;
          bamboo-light) echo everforest-light ;;
          zenburn) echo gruvbox-dark-soft ;;
          *) echo "$_hunk_theme" ;;
          esac
        )" \
        "$@"
    else
      command hunk "$@"
    fi
  }
fi

## Completions
# zsh loads omp's and bun's from the completion cache (completions.zsh) on first use.
if [ "$_shell_name" = bash ]; then
  _shell_init_cache omp-completions.bash omp completions bash &&
    source "$_shell_init_file"
  # bun picks the shell from $SHELL, not an argument. If bun is missing it
  # prints nothing, so there is nothing to source.
  _shell_init_cache bun-completions.bash env SHELL=bash bun completions &&
    source "$_shell_init_file"
fi

_shell_init_cache "hermes-completion.$_shell_name" hermes completion "$_shell_name" &&
  source "$_shell_init_file"

# set-theme and set-theme-all take a theme family from list-themes, then a mode;
# set-theme-all also takes -n/--dry-run before them, random-theme-all takes only
# that, and set-mode takes a mode or toggle.
if command -v set-theme &>/dev/null; then
  if [ "$_shell_name" = zsh ]; then
    # _arguments runs $(list-themes) itself when completing.
    # shellcheck disable=SC2016
    _set_theme() {
      _arguments '1:family:($(list-themes))' '2:mode:(light dark)'
    }
    # shellcheck disable=SC2016
    _set_theme_all() {
      _arguments '(-n --dry-run)'{-n,--dry-run}'[check each machine without changing it]' \
        '1:family:($(list-themes))' '2:mode:(light dark)'
    }
    _random_theme_all() {
      _arguments '(-n --dry-run)'{-n,--dry-run}'[check each machine without changing it]'
    }
    _set_mode() {
      _arguments '1:mode:(light dark toggle)'
    }
    compdef _set_theme set-theme
    compdef _set_theme_all set-theme-all
    compdef _random_theme_all random-theme-all
    compdef _set_mode set-mode
  else
    _set_theme() {
      local cur=${COMP_WORDS[COMP_CWORD]} i position=0
      if [[ $cur == -* && ${COMP_WORDS[0]} == set-theme-all ]]; then
        mapfile -t COMPREPLY < <(compgen -W '-n --dry-run' -- "$cur")
        return
      fi
      # Complete the family, then the mode, counting only words after any options.
      for ((i = 1; i < COMP_CWORD; i++)); do
        [[ ${COMP_WORDS[i]} == -* ]] || ((position++))
      done
      case $position in
      0) mapfile -t COMPREPLY < <(compgen -W "$(list-themes)" -- "$cur") ;;
      1) mapfile -t COMPREPLY < <(compgen -W 'light dark' -- "$cur") ;;
      esac
    }
    _set_mode() {
      [[ $COMP_CWORD -eq 1 ]] || return
      mapfile -t COMPREPLY < <(compgen -W 'light dark toggle' -- "${COMP_WORDS[COMP_CWORD]}")
    }
    complete -F _set_theme set-theme set-theme-all
    complete -F _set_mode set-mode
    complete -W '-n --dry-run' random-theme-all
  fi
fi

## FZF
_shell_init_cache "fzf.$_shell_name" fzf --"$_shell_name" &&
  source "$_shell_init_file"

## Zoxide
if _shell_init_cache "zoxide.$_shell_name" zoxide init "$_shell_name"; then
  source "$_shell_init_file"
  zd() {
    if [ $# -eq 0 ]; then
      builtin cd ~ && zoxide add "$(pwd)" && return
    elif [ -d "$1" ]; then
      builtin cd "$1" && zoxide add "$(pwd)" && return
    else
      z "$@" && printf '\U000F17A9 ' && pwd || echo "Error: Directory not found"
    fi
  }
  alias cd='zd'
fi

## 1Password service account for CLI agents
# Scopes standalone agent CLIs to the Agents vault without desktop prompts while
# keeping interactive `op` in this shell on the 1Password desktop app.
_run_with_agent_op_token() {
  local _op_token_file="${XDG_CONFIG_HOME:-$HOME/.config}/op/agent-service-account-token"
  if [ -z "${OP_SERVICE_ACCOUNT_TOKEN:-}" ] && [ -r "$_op_token_file" ]; then
    OP_SERVICE_ACCOUNT_TOKEN="$(tr -d '\r\n' <"$_op_token_file")" command "$@"
  else
    command "$@"
  fi
}
if command -v agy &>/dev/null; then
  _run_agy() {
    if [ -f "$HOME/.config/zsh-agent/.zshenv" ]; then
      _run_with_agent_op_token env "ZDOTDIR=${ZDOTDIR:-$HOME/.config/zsh-agent}" "$@"
    else
      _run_with_agent_op_token "$@"
    fi
  }
  # Inside Tern's ACP chat integration, `agy acp` starts new sessions in
  # `default` mode instead of the TUI's `auto` default; pass `--mode auto`
  # through `tern acp` unless the caller picked a mode or opted out of TSP.
  agy() {
    if [ -n "${TERN_ACP:-}" ] && [ "${TERN_TSP:-}" != "0" ] &&
      { [ -x "$TERN_ACP" ] || command -v "$TERN_ACP" &>/dev/null; }; then
      local _arg _has_mode=0
      for _arg in "$@"; do
        case "$_arg" in
        --)
          break
          ;;
        --mode | --mode=* | --dangerously-skip-permissions)
          _has_mode=1
          break
          ;;
        esac
      done
      if [ "$_has_mode" -eq 0 ]; then
        _run_agy "$TERN_ACP" acp --typed=agy --mode auto "$@"
      else
        _run_agy "$TERN_ACP" acp --typed=agy "$@"
      fi
    else
      _run_agy agy "$@"
    fi
  }
fi
if command -v opencode &>/dev/null; then
  opencode() {
    if [ -f "$HOME/.config/shell/bash-agent-env.sh" ]; then
      _run_with_agent_op_token env "BASH_ENV=${BASH_ENV:-$HOME/.config/shell/bash-agent-env.sh}" opencode "$@"
    else
      _run_with_agent_op_token opencode "$@"
    fi
  }
fi
if command -v pi &>/dev/null; then
  pi() { _run_with_agent_op_token pi "$@"; }
fi
if command -v claude &>/dev/null; then
  claude() { _run_with_agent_op_token claude "$@"; }
fi
if command -v codex &>/dev/null; then
  codex() { _run_with_agent_op_token codex "$@"; }
fi
if command -v hermes &>/dev/null; then
  hermes() { _run_with_agent_op_token hermes "$@"; }
fi

unset _shell_name
