<#
.SYNOPSIS
  Sets the current theme by creating symbolic links to the selected theme's resources.
.DESCRIPTION
  This script resolves a theme family or variant name to a theme variant (the same rules as the theme-resolve
  script, through the Themes module), then links that variant from the user's .themes directory to the current theme
  configuration directory. It also updates themes for various applications including bat, btop, GlazeWM, k9s, lsd,
  T3 Code, yazi, YASB and Zed, and sets the Windows app and system appearance: light for a variant with a light.mode
  file. WezTerm watches the link itself. T3 Code publishes the variant's t3code.json and switches its
  connected clients to it.
  A family name uses the saved mode (~/.local/state/theme/mode, or under XDG_STATE_HOME) unless a mode is given.
  The mode is saved when one is given or a variant name is used; a family with no variant in the wanted mode falls
  back to its only variant and keeps the saved mode.
  The WSL distribution follows: it runs its own set-theme with the variant. A set-theme run in WSL starts this script
  in turn with -SkipWsl, so the theme can be switched from either side.
.PARAMETER ThemeName
  The theme family or variant to set. HTML tags and spaces will be sanitized.
.PARAMETER Mode
  light or dark; defaults to the saved mode.
.PARAMETER SkipWsl
  Leaves the WSL distribution alone (set when WSL's set-theme runs this script).
#>
param(
  [Parameter(Mandatory = $true)]
  [ArgumentCompleter({
      param($commandName, $parameterName, $wordToComplete)
      Get-ThemeFamily | ForEach-Object Name | Where-Object { $_ -like "$wordToComplete*" }
    })]
  [string]$ThemeName,

  [ValidateSet("light", "dark")]
  [string]$Mode,

  [switch]$SkipWsl
)

Import-Module (Join-Path $HOME Documents PowerShell Modules Themes) -ErrorAction Stop

$THEME_NAME = $ThemeName -replace '<[^>]+>', '' -replace ' ', '-'
$THEME_NAME = $THEME_NAME.ToLower()

$SavedMode = Get-SavedThemeMode
$WantedMode = if ($Mode) { $Mode } else { $SavedMode }

# Errors for unknown names come from Resolve-Theme.
$Resolved = Resolve-Theme $THEME_NAME $WantedMode
$IsFamily = Test-ThemeFamily $THEME_NAME

if (-not $IsFamily) {
  # A variant name decides the mode itself.
  if ($Mode -and $Mode -ne $Resolved.Mode) {
    Write-Warning "$($Resolved.Name) is a $($Resolved.Mode) variant; ignoring mode $Mode"
  }
  $NewMode = $Resolved.Mode
} elseif ($Resolved.Mode -eq $WantedMode) {
  $NewMode = $WantedMode
} else {
  Write-Host "$THEME_NAME has no $WantedMode variant; using $($Resolved.Name) and keeping mode $SavedMode"
  $NewMode = $SavedMode
}
if ($NewMode -ne $SavedMode) {
  Save-ThemeMode $NewMode
}

$THEME_NAME = $Resolved.Name
$THEME_PATH = $Resolved.Path
$CURRENT_THEME_DIR = Get-CurrentThemeLink
$env:CURRENT_THEME_DIR = $CURRENT_THEME_DIR
if ([Environment]::GetEnvironmentVariable("CURRENT_THEME_DIR", "User") -ne $CURRENT_THEME_DIR) {
  [Environment]::SetEnvironmentVariable("CURRENT_THEME_DIR", $CURRENT_THEME_DIR, "User")
}

Write-Host "Linking new theme: $THEME_NAME"
Set-ThemeLink -Target $THEME_PATH -Link $CURRENT_THEME_DIR

# Windows appearance follows the variant used, before apps reload.
$PersonalizeKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
$UseLight = if ($Resolved.Mode -eq "light") { 1 } else { 0 }
Set-ItemProperty -Path $PersonalizeKey -Name AppsUseLightTheme -Value $UseLight -Type DWord
Set-ItemProperty -Path $PersonalizeKey -Name SystemUsesLightTheme -Value $UseLight -Type DWord

function Ensure-Directory {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Path
  )
  if (-not (Test-Path $Path)) {
    New-Item -ItemType Directory -Path $Path | Out-Null
  }
}

function Set-ThemeDirectoryLink {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Directory,
    [Parameter(Mandatory = $true)]
    [string]$Name,
    [Parameter(Mandatory = $true)]
    [string]$Target
  )
  Ensure-Directory -Path $Directory
  Set-ThemeLink -Target $Target -Link (Join-Path $Directory $Name)
}

# bat
$BatConfigDir = if ($env:BAT_CONFIG_DIR) { $env:BAT_CONFIG_DIR } else { Join-Path (Get-ThemeConfigHome) "bat" }
Set-ThemeDirectoryLink -Directory (Join-Path $BatConfigDir "themes") -Name "current.tmTheme" -Target (Join-Path $CURRENT_THEME_DIR "bat.tmTheme")
bat cache --build

# btop
$BtopTheme = Join-Path $CURRENT_THEME_DIR "btop.theme"
Set-ThemeDirectoryLink -Directory "$env:SCOOP\apps\btop\current\themes" -Name "current.theme" -Target $BtopTheme
$BtopPersistedThemesDir = "$env:SCOOP\persist\btop\themes"
Set-ThemeLink -Target $BtopTheme -Link (Join-Path $BtopPersistedThemesDir "current.theme")

# glazewm
$glazewmSettingsFile = Join-Path $HOME ".glzr\glazewm\config.yaml"
$glazewmSettingsContent = Get-Content $glazewmSettingsFile -Raw | ConvertFrom-Yaml
$glazewmThemeFile = Join-Path $CURRENT_THEME_DIR "glazewm.yaml"
$glazewmThemeContent = Get-Content $glazewmThemeFile -Raw | ConvertFrom-Yaml
$glazewmSettingsContent.window_effects.focused_window.border.color = $glazewmThemeContent.window_effects.focused_window.border.color
$glazewmSettingsContent.window_effects.other_windows.border.color = $glazewmThemeContent.window_effects.other_windows.border.color
$glazewmUpdatedSettingsContent = $glazewmSettingsContent | ConvertTo-Yaml
$glazewmUpdatedSettingsContent -replace "`r`n", "`n" | Set-Content $glazewmSettingsFile -NoNewline
glazewm command wm-reload-config

# k9s
Set-ThemeDirectoryLink -Directory "$env:LOCALAPPDATA\k9s\skins" -Name "current.yaml" -Target (Join-Path $CURRENT_THEME_DIR "k9s.yaml")

# lsd
$LsdColors = Join-Path $CURRENT_THEME_DIR "lsd.yaml"
$LsdLink = Join-Path (Get-ThemeConfigHome) "lsd\colors.yaml"
Set-ThemeLink -Target $LsdColors -Link $LsdLink

# T3 Code publishes the file into its themes folder under one fixed id, so
# switching replaces the previous variant's theme instead of piling them up.
$T3Command = Get-Command t3 -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
$T3Bin = if ($T3Command) { $T3Command.Source } else { Join-Path $HOME ".t3\bin\t3.cmd" }
$T3Theme = Join-Path $THEME_PATH "t3code.json"
if ((Test-Path $T3Bin -PathType Leaf) -and (Test-Path $T3Theme -PathType Leaf)) {
  & $T3Bin theme set --id dotfiles $T3Theme | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "T3 Code theme not set"
  }
}

# yazi
$YaziTheme = Join-Path $CURRENT_THEME_DIR "yazi\theme.toml"
$YaziLink = "$env:YAZI_CONFIG_HOME\theme.toml"
Set-ThemeLink -Target $YaziTheme -Link $YaziLink

$YaziFlavorsDir = Join-Path $CURRENT_THEME_DIR "yazi\flavors"
if (Test-Path $YaziFlavorsDir -PathType Container) {
  $YaziConfigFlavors = "$env:YAZI_CONFIG_HOME\flavors"
  Ensure-Directory -Path $YaziConfigFlavors
  Get-ChildItem -Path $YaziFlavorsDir | ForEach-Object {
    Set-ThemeDirectoryLink -Directory $YaziConfigFlavors -Name $_.Name -Target $_.FullName
  }
}

# tern: Tern loads custom themes from %APPDATA%\Tern\themes\current.json.
$TernDir = Join-Path $env:APPDATA "Tern"
if (Test-Path $TernDir -PathType Container) {
  Set-ThemeDirectoryLink -Directory (Join-Path $TernDir "themes") -Name "current.json" -Target (Join-Path $CURRENT_THEME_DIR "tern.json")
}

# zed: Zed watches its themes folder, so a new link there makes it reload.
$ZedDir = Join-Path $env:APPDATA "Zed"
if (Test-Path $ZedDir -PathType Container) {
  Set-ThemeDirectoryLink -Directory (Join-Path $ZedDir "themes") -Name "dotfiles.json" -Target (Join-Path $CURRENT_THEME_DIR "zed.json")
}

& "$PSScriptRoot\Set-BG.ps1" -BackgroundIndex 1

# WSL follows; THEME_FROM_WINDOWS keeps its set-theme from starting this script again.
if (-not $SkipWsl -and (Get-Command wsl -ErrorAction SilentlyContinue)) {
  wsl -d (Get-ThemeWslDistro) --exec env THEME_FROM_WINDOWS=1 zsh -lc 'export PATH="$HOME/.local/bin:$PATH"; set-theme "$@"' zsh $THEME_NAME
}

# Reload YASB last: it restarts its process.
yasbc reload --silent
exit 0
