##===================================
## ~/.config/zsh-agent/.zshenv
##===================================
# Agent-only zsh startup (via ZDOTDIR). Agents like `agy acp` run commands in
# zsh; let non-matching globs pass through literally for their shell tool.

## User Environment
if [ -f "$HOME/.zshenv" ]; then
  source "$HOME/.zshenv"
fi

## Agent glob behavior
setopt NO_NOMATCH
