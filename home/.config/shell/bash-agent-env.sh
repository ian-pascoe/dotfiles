##=========================================
## ~/.config/shell/bash-agent-env.sh
##=========================================
# Non-interactive bash startup for CLI agents (via BASH_ENV). Keeps agent
# shells on PATH ready without loading interactive config.

[ -n "${BASH_VERSION:-}" ] || return 0

if [ -n "${_BASH_AGENT_ENV_LOADED:-}" ]; then
  return 0
fi

# Stripped environments (e.g. `env -i ... bash`) may not provide HOME.
if [ -z "${HOME:-}" ]; then
  HOME=~
fi
if [ -z "${HOME:-}" ] || [ "${HOME}" = "~" ]; then
  _bash_agent_env_source="${BASH_SOURCE[0]:-}"
  case "$_bash_agent_env_source" in
  */.config/shell/bash-agent-env.sh)
    HOME="${_bash_agent_env_source%/.config/shell/bash-agent-env.sh}"
    ;;
  esac
  unset _bash_agent_env_source
fi
if [ -n "${HOME:-}" ] && [ "${HOME}" != "~" ]; then
  export HOME
fi

## User Profile
if [ -n "${HOME:-}" ] && [ -f "$HOME/.profile" ]; then
  source "$HOME/.profile"
fi

## Keep the system locale; LC_ALL may be inherited from a parent process.
unset LC_ALL

## Keep background `git status` (prompts, editors) from rewriting Syncthing-shared indexes
export GIT_OPTIONAL_LOCKS=0

## Path Helpers
if [ -n "${HOME:-}" ] && [ -f "$HOME/.config/shell/path.bash" ]; then
  source "$HOME/.config/shell/path.bash"
fi

## Apply Base Path Order
if command -v _bash_apply_base_path_order &>/dev/null; then
  _bash_apply_base_path_order
fi

export _BASH_AGENT_ENV_LOADED=1
