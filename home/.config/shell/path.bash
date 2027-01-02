##=========================================
## ~/.config/shell/path.bash
##=========================================

_bash_prepend_path_existing() {
  local dir existing found
  local new_path=()
  local path_parts=()

  IFS=':' read -r -a path_parts <<<"${PATH:-}"

  for dir in "$@"; do
    [ -d "$dir" ] || continue
    found=0
    for existing in ${new_path[@]+"${new_path[@]}"}; do
      if [ "$existing" = "$dir" ]; then
        found=1
        break
      fi
    done
    if [ "$found" -eq 0 ]; then
      new_path+=("$dir")
    fi
  done

  for dir in ${path_parts[@]+"${path_parts[@]}"}; do
    [ -n "$dir" ] || continue
    found=0
    for existing in ${new_path[@]+"${new_path[@]}"}; do
      if [ "$existing" = "$dir" ]; then
        found=1
        break
      fi
    done
    if [ "$found" -eq 0 ]; then
      new_path+=("$dir")
    fi
  done

  PATH=$(
    IFS=:
    if [ ${#new_path[@]} -gt 0 ]; then
      printf '%s' "${new_path[*]}"
    fi
  )
  export PATH
}

_bash_apply_base_path_order() {
  # Only Linux has Linuxbrew. On macOS any lookup under /home wakes the
  # automounter, ~18ms each, and this runs several times per shell.
  local linuxbrew=()
  case "$OSTYPE" in
  linux*) linuxbrew=(/home/linuxbrew/.linuxbrew/bin /home/linuxbrew/.linuxbrew/sbin) ;;
  esac

  # On macOS, GNU tools shadow their BSD namesakes (the BSD ones stay at
  # /usr/bin/<name>) so commands written for Linux, including agents', work.
  local gnubin=()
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

  _bash_prepend_path_existing \
    "$HOME/.local/bin" \
    "${XDG_DATA_HOME:-$HOME/.local/share}/mise/shims" \
    "${XDG_CACHE_HOME:-$HOME/.cache}/.bun/bin" \
    "$HOME/.local/share/pnpm/bin" \
    "$HOME/.npm-global/bin" \
    "$HOME/.cargo/bin" \
    /opt/homebrew/opt/curl/bin \
    ${gnubin[@]+"${gnubin[@]}"} \
    /opt/homebrew/bin \
    /opt/homebrew/sbin \
    ${linuxbrew[@]+"${linuxbrew[@]}"}

  # Offrig shims take precedence over mise/Homebrew/tool bins when offrig is
  # installed, even before the shim dir exists (`offrig shim ls` checks PATH).
  if command -v offrig &>/dev/null; then
    local offrig_shim_dir="${XDG_DATA_HOME:-$HOME/.local/share}/offrig/shims"
    local new_path=("$offrig_shim_dir")
    local path_parts=()
    local dir
    IFS=':' read -r -a path_parts <<<"${PATH:-}"
    for dir in ${path_parts[@]+"${path_parts[@]}"}; do
      if [ -n "$dir" ] && [ "$dir" != "$offrig_shim_dir" ]; then
        new_path+=("$dir")
      fi
    done
    PATH=$(
      IFS=:
      printf '%s' "${new_path[*]}"
    )
    export PATH
  fi
}
