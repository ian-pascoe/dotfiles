##=========================================
## ~/.config/shell/path.zsh
##=========================================

typeset -gU path PATH

_zsh_prepend_path_existing() {
  local dir
  local -a dirs

  for dir in "$@"; do
    [[ -d "$dir" ]] || continue
    path=(${path:#$dir})
    dirs+=("$dir")
  done

  ((${#dirs[@]} == 0)) && return
  path=("${dirs[@]}" "${path[@]}")
}

_zsh_apply_base_path_order() {
  # Only Linux has Linuxbrew. On macOS any lookup under /home wakes the
  # automounter, ~18ms each, and this runs several times per shell.
  local -a linuxbrew
  case "$OSTYPE" in
  linux*) linuxbrew=(/home/linuxbrew/.linuxbrew/bin /home/linuxbrew/.linuxbrew/sbin) ;;
  esac

  # On macOS, GNU tools shadow their BSD namesakes (the BSD ones stay at
  # /usr/bin/<name>) so commands written for Linux, including agents', work.
  local -a gnubin
  case "$OSTYPE" in
  darwin*)
    local pkg
    for pkg in coreutils findutils gnu-sed grep gawk gnu-tar make; do
      gnubin+=("/opt/homebrew/opt/$pkg/libexec/gnubin")
    done
    # Keg-only: no gnubin, and Homebrew never links it into its bin.
    gnubin+=(/opt/homebrew/opt/gnu-getopt/bin)
    ;;
  esac

  _zsh_prepend_path_existing \
    "$HOME/.local/bin" \
    "${XDG_DATA_HOME:-$HOME/.local/share}/mise/shims" \
    "${XDG_CACHE_HOME:-$HOME/.cache}/.bun/bin" \
    "$HOME/.local/share/pnpm/bin" \
    "$HOME/.npm-global/bin" \
    "$HOME/.cargo/bin" \
    /opt/homebrew/opt/curl/bin \
    "${gnubin[@]}" \
    /opt/homebrew/bin \
    /opt/homebrew/sbin \
    "${linuxbrew[@]}"

  # Offrig shims take precedence over mise/Homebrew/tool bins when offrig is
  # installed, even before the shim dir exists (`offrig shim ls` checks PATH).
  if command -v offrig &>/dev/null; then
    local offrig_shim_dir="${XDG_DATA_HOME:-$HOME/.local/share}/offrig/shims"
    path=("$offrig_shim_dir" "${(@)path:#$offrig_shim_dir}")
  fi
}
