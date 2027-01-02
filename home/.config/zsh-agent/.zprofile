##===================================
## ~/.config/zsh-agent/.zprofile
##===================================
# Agent-only zsh login startup (via ZDOTDIR). Runs after /etc/zprofile so macOS
# path_helper does not leave /usr/bin ahead of Blood and offrig shims.

## User Login Profile
if [ -f "$HOME/.zprofile" ]; then
  source "$HOME/.zprofile"
elif command -v _zsh_apply_base_path_order >/dev/null 2>&1; then
  _zsh_apply_base_path_order
fi
