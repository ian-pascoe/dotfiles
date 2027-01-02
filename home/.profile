##=========================================
## .profile
##=========================================

## Locale
if [ -r /etc/default/locale ]; then
  . /etc/default/locale
  export LANG
fi

## XDG Directories
export XDG_CACHE_HOME="$HOME/.cache"
export XDG_CONFIG_HOME="$HOME/.config"
export XDG_DATA_HOME="$HOME/.local/share"
export XDG_BIN_HOME="$HOME/.local/bin"
export XDG_STATE_HOME="$HOME/.local/state"
export XDG_DESKTOP_DIR="$HOME/Desktop"
export XDG_DOCUMENTS_DIR="$HOME/Documents"
export XDG_DOWNLOAD_DIR="$HOME/Downloads"
export XDG_MUSIC_DIR="$HOME/Music"
export XDG_PICTURES_DIR="$HOME/Pictures"
export XDG_VIDEOS_DIR="$HOME/Videos"
export XDG_PUBLICSHARE_DIR="$HOME/Public"
export XDG_TEMPLATES_DIR="$HOME/Templates"

## Telemetry Opt-Outs (KEY=VALUE lines, exported)
if [ -f "$HOME/.config/shell/telemetry.env" ]; then
  set -a
  . "$HOME/.config/shell/telemetry.env"
  set +a
fi

## OpenCode
export OPENCODE_ENABLE_EXA=true
export OPENCODE_EXPERIMENTAL=false
export OPENCODE_EXPERIMENTAL_LSP_TOOL=true
export OPENCODE_EXPERIMENTAL_OXFMT=true

## Pi
export PI_CACHE_RETENTION=long

## Blood
export BLOOD_DAEMON=1
export BLOOD_CACHE_MAX_GB=2
if [ "$(uname -s)" = "Darwin" ] && [ "$(uname -m)" = "arm64" ]; then
  export BLOOD_DEV_BACKEND=arm64
fi

## Editor
if [ -n "${REX_SESSION:-}" ] && command -v neopane &>/dev/null; then
  export EDITOR='neopane'
elif command -v nvim &>/dev/null; then
  export EDITOR='nvim'
else
  export EDITOR='vim'
fi

## Node
export PNPM_HOME="$HOME/.local/share/pnpm"
