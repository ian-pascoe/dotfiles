_bash_prepend_path() {
  local existing_only="$1"
  shift

  local dir existing found
  local new_path=()
  local path_parts=()

  IFS=':' read -r -a path_parts <<<"${PATH:-}"

  for dir in "$@"; do
    if [ "$existing_only" -eq 1 ] && [ ! -d "$dir" ]; then
      continue
    fi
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

_bash_prepend_path_existing() {
  _bash_prepend_path 1 "$@"
}

_bash_apply_base_path_order() {
  # Only Linux has Linuxbrew. On macOS any lookup under /home wakes the
  # automounter, ~18ms each, and this runs several times per shell.
  local linuxbrew=()
  case "$OSTYPE" in
  linux*) linuxbrew=(/home/linuxbrew/.linuxbrew/bin /home/linuxbrew/.linuxbrew/sbin) ;;
  esac

  # Blood shims (`blood-tools shim --all`) shadow mise/Homebrew/system namesakes
  # when ~/.blood/shims exists (macOS BSD or t3flare Linux GNU underneath).
  _bash_prepend_path_existing \
    "$HOME/.blood/shims" \
    "$HOME/.local/bin" \
    "${XDG_DATA_HOME:-$HOME/.local/share}/mise/shims" \
    "${XDG_CACHE_HOME:-$HOME/.cache}/.bun/bin" \
    "$HOME/.local/share/pnpm/bin" \
    "$HOME/.npm-global/bin" \
    "$HOME/.cargo/bin" \
    /opt/homebrew/opt/curl/bin \
    /opt/homebrew/bin \
    /opt/homebrew/sbin \
    ${linuxbrew[@]+"${linuxbrew[@]}"}

  # Offrig shims take precedence over Blood/mise/Homebrew/tool bins when offrig is
  # installed, even before the shim dir exists (`offrig shim ls` checks PATH).
  if command -v offrig &>/dev/null; then
    _bash_prepend_path 0 "${XDG_DATA_HOME:-$HOME/.local/share}/offrig/shims"
  fi
}
