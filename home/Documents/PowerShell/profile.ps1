function Test-Command {
  param (
    [Parameter(Mandatory = $true)]
    [string]$Name
  )
  return Get-Command $Name -ErrorAction SilentlyContinue
}

# Run screen reader fix if available
if (Test-Command -Name "Fix-ScreenReader") {
  Fix-ScreenReader
}

# Import Modules and External Profiles
foreach ($moduleName in @("PSReadLine", "Terminal-Icons", "PowerShell-Yaml")) {
  if (-not (Get-Module -ListAvailable -Name $moduleName)) {
    Install-Module -Name $moduleName -Scope CurrentUser -Force -AllowClobber -ErrorAction SilentlyContinue
  }
  Import-Module $moduleName -ErrorAction SilentlyContinue
}

Import-Module gsudoModule -ErrorAction SilentlyContinue

if (-not (Test-Command -Name Refresh-EnvironmentVariables)) {
  Install-Script -Name Refresh-EnvironmentVariables -Force -Scope CurrentUser -ErrorAction SilentlyContinue
}

function Write-Log {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Message,
    [ValidateSet("Info", "Debug", "Success", "Warning", "Error")]
    [string]$Level = "Info"
  )
  
  if ($Level -eq "Debug" -and -not $env:PS_DEBUG) {
    return
  }

  $styles = @{
    Info = @{ Color = "Cyan"; Prefix = "[INFO]" }
    Success = @{ Color = "Green"; Prefix = "[SUCCESS]" }
    Warning = @{ Color = "Yellow"; Prefix = "[WARNING]" }
    Error = @{ Color = "Red"; Prefix = "[ERROR]" }
    Debug = @{ Color = "Blue"; Prefix = "[DEBUG]" }
  }
  $style = $styles[$Level]
  Write-Host "$($style.Prefix) $Message" -ForegroundColor $style.Color
}

function Invoke-WithErrorHandling {
  param(
    [Parameter(Mandatory = $true)]
    [scriptblock]$ScriptBlock,
    [Parameter(Mandatory = $true)]
    [string]$ErrorMessage,
    [switch]$ContinueOnError = $false
  )
  
  try {
    & $ScriptBlock
    return $true
  } catch {
    Write-Log -Message "$ErrorMessage : $_" -Level Error
    if (-not $ContinueOnError) {
      throw
    }
    return $false
  }
}

function Test-ScheduledTaskNeedsUpdate {
  param(
    [Parameter(Mandatory = $true)]
    [string]$TaskName,
    [Parameter(Mandatory = $true)]
    [string]$ExecutablePath,
    [string]$Arguments = ""
  )
  
  $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  if (-not $task) {
    return $true
  }
  
  $action = $task.Actions | Select-Object -First 1
  if (-not $action) {
    return $true
  }
  
  # Normalize paths for comparison
  $currentExe = $action.Execute.TrimEnd('\', '/').Replace('/', '\')
  $newExe = $ExecutablePath.TrimEnd('\', '/').Replace('/', '\')
  
  if ($currentExe -ne $newExe) {
    return $true
  }
  
  if ($action.Arguments -ne $Arguments) {
    return $true
  }
  
  return $false
}

function Update-PowerShell {
  Invoke-WithErrorHandling -ErrorMessage "Failed to update Powershell" -ScriptBlock {
    Write-Log -Message "Checking for PowerShell updates..." -Level Info
    $updateNeeded = $false
    $currentVersion = $PSVersionTable.PSVersion.ToString()
    $gitHubApiUrl = "https://api.github.com/repos/PowerShell/PowerShell/releases/latest"
    
    try {
      $latestReleaseInfo = Invoke-RestMethod -Uri $gitHubApiUrl -TimeoutSec 10 -ErrorAction Stop
    } catch {
      Write-Log -Message "Failed to check for PowerShell updates (network timeout or API error)" -Level Warning
      return
    }

    try {
      $latestVersion = $latestReleaseInfo.tag_name.TrimStart('v', 'V')
      $parseVersion = {
        param([string]$Text)
        $clean = $Text.Trim()
        if ($clean -notmatch '^(?<core>\d+(?:\.\d+){0,3})(?:-(?<pre>[0-9A-Za-z.-]+))?(?:\+.*)?$') {
          throw "Invalid version '$Text'"
        }
        $parts = @($Matches['core'] -split '\.')
        while ($parts.Count -lt 4) {
          $parts += '0'
        }
        [pscustomobject]@{
          Version = [version]($parts -join '.')
          Prerelease = $Matches['pre']
        }
      }
      $currentParsed = & $parseVersion $currentVersion
      $latestParsed = & $parseVersion $latestVersion
      $isNewer = $currentParsed.Version -lt $latestParsed.Version
      if ($currentParsed.Version -eq $latestParsed.Version) {
        # A stable release is newer than a prerelease of the same core version.
        $isNewer = [bool]$currentParsed.Prerelease -and -not $latestParsed.Prerelease
        if ($currentParsed.Prerelease -and $latestParsed.Prerelease) {
          $isNewer = [string]::Compare($currentParsed.Prerelease, $latestParsed.Prerelease, [StringComparison]::OrdinalIgnoreCase) -lt 0
        }
      }
      if ($isNewer) {
        $updateNeeded = $true
      }
    } catch {
      Write-Log -Message "Failed to compare PowerShell versions '$currentVersion' and '$latestVersion': $_" -Level Warning
      return
    }

    if ($updateNeeded) {
      Write-Log -Message "Updating PowerShell..." -Level Info
      # Check if PowerShell is installed via winget
      $wingetList = winget list --id Microsoft.PowerShell --exact 2>&1
      $isInstalled = $wingetList -match "Microsoft\.PowerShell"
      
      if ($isInstalled) {
        Start-Process powershell.exe -ArgumentList "-NoProfile -Command winget upgrade Microsoft.PowerShell --accept-source-agreements --accept-package-agreements" -Wait -NoNewWindow
      } else {
        Start-Process powershell.exe -ArgumentList "-NoProfile -Command winget install Microsoft.PowerShell --accept-source-agreements --accept-package-agreements" -Wait -NoNewWindow
      }
      Write-Log -Message "PowerShell has been updated. Please restart your shell to reflect changes" -Level Success
    } else {
      Write-Log -Message "Your PowerShell is up to date." -Level Info
    }
  }
}

$miseActivated = $false
if (Test-Command -Name "mise") {
  mise activate pwsh | Out-String | Invoke-Expression
  $miseActivated = $true
}

# starship init
if (Test-Command -Name "starship") {
  Invoke-Expression (& { (starship init powershell --print-full-init | Out-String) })

  if ($miseActivated) {
    function global:Invoke-Starship-PreCommand {
      _mise_hook 
    }
  }
}

# zoxide
if (Test-Command -Name "zoxide") {
  Invoke-Expression (& { (zoxide init powershell | Out-String) })
  
  function zd {
    if ($args.Count -eq 0) {
      Set-Location $HOME
    } elseif (Test-Path -Path $args[0] -PathType Container) {
      Set-Location $args[0]
    } else {
      z @args
      if ($LASTEXITCODE -eq 0 -or $?) {
        Write-Host -NoNewline "`u{F17A9} "
        Write-Host (Get-Location).Path
      } else {
        Write-Error "Error: Directory not found"
      }
    }
  }
  
  Set-Alias -Name cd -Value zd -Option AllScope
}

# lsd
if (Test-Command -Name "lsd") {
  Set-Alias -Name ls -Value lsd -Option AllScope
  function ll {
    lsd -l $args
  }
  function lla {
    lsd -lA $args
  }
}

# bat
if (Test-Command -Name "bat") {
  function Get-FileList {
    bat --paging=never $args
  }
  Set-Alias -Name cat -Value Get-FileList -Option AllScope
}

# fd-find
if (Test-Command -Name "fd") {
  Set-Alias -Name find -Value fd -Option AllScope
}

# ripgrep
if (Test-Command -Name "rg") {
  Set-Alias -Name grep -Value rg -Option AllScope
}

if (Test-Command -Name "yazi") {
  function y {
    $tmp = (New-TemporaryFile).FullName
    yazi $args --cwd-file="$tmp"
    $cwd = Get-Content -Path $tmp -Encoding UTF8
    if (-not [String]::IsNullOrEmpty($cwd) -and $cwd -ne $PWD.Path) {
      Set-Location -LiteralPath (Resolve-Path -LiteralPath $cwd).Path
    }
    Remove-Item -Path $tmp
  }
}

## Utility functions

# File System Utilities
function touch {
  param(
    [Parameter(Mandatory=$true)]
    [string]$file
  )
  "" | Out-File -FilePath $file -Encoding ASCII
}

function New-Link {
  param(
    [string]$Target,
    [string]$Link,
    [switch]$Force = $false,
    [ValidateSet("HardLink", "SymbolicLink")]
    [string]$LinkType = "HardLink"
  )
  if ($Force -and (Test-Path $Link)) {
    Remove-Item $Link -Recurse -Force
  }
  New-Item -Path $Link -ItemType $LinkType -Value $Target
}

function ln {
  param(
    [Parameter(Mandatory=$true)]
    [string]$target,
    [Parameter(Mandatory=$true)]
    [string]$link,
    [switch]$f,
    [switch]$s=$false
  )
  if ($s) {
    New-Link -Target $target -Link $link -LinkType SymbolicLink -Force:$f
  } else {
    New-Link -Target $target -Link $link -LinkType HardLink -Force:$f
  }
}

function rm {
  param(
    [Parameter(Mandatory=$true, Position=0)]
    [string[]]$Path,
    [switch]$r,
    [switch]$f,
    [switch]$rf,
    [switch]$fr
  )
  if ($rf -or $fr) {
    $r = $true
    $f = $true
  }
  foreach ($p in $Path) {
    Remove-Item -LiteralPath $p -Recurse:$r -Force:$f
  }
}

function df {
  Get-Volume
}

function unzip {
  param(
    [Parameter(Mandatory=$true)]
    [string]$file
  )
  Write-Output("Extracting", $file, "to", $pwd)
  $fullFile = Get-ChildItem -Path $pwd -Filter $file | ForEach-Object { $_.FullName }
  Expand-Archive -Path $fullFile -DestinationPath $pwd
}

function trash {
  param(
    [Parameter(Mandatory=$true)]
    [string]$path
  )
  $fullPath = (Resolve-Path -Path $path).Path
  $item = Get-Item $fullPath
  $parentPath = if ($item.PSIsContainer) { $item.Parent.FullName } else { $item.DirectoryName }

  $shell = New-Object -ComObject 'Shell.Application'
  $shellItem = $shell.NameSpace($parentPath).ParseName($item.Name)

  if ($shellItem) {
    $shellItem.InvokeVerb('delete')
    Write-Log -Message "Item '$fullPath' has been moved to the Recycle Bin." -Level Success
  } else {
    Write-Log -Message "Error: Could not find the item '$fullPath' to trash." -Level Error
  }
}

function Get-WslDistro {
  if ($env:WSL_DISTRO) {
    return $env:WSL_DISTRO
  }
  return "Debian"
}

function Get-WSLPath {
  param(
    [Parameter(Mandatory=$true)]
    [string]$windowsPath
  )
  $escapedPath = $windowsPath.Replace('\', '\\')
  $wslPath = wsl -d (Get-WslDistro) -- wslpath -a "$escapedPath"
  return $wslPath
}

# Network Utilities
function Get-PubIP {
  try {
    (Invoke-WebRequest -Uri http://ifconfig.me/ip -TimeoutSec 10 -ErrorAction Stop).Content
  } catch {
    Write-Log -Message "Failed to retrieve public IP address (network timeout or service unavailable)" -Level Error
    return $null
  }
}

function flushdns {
  Clear-DnsClientCache
  Write-Log -Message "DNS has been flushed" -Level Success
}

function Assert-Administrator {
  param(
    [string]$Action = "perform this operation"
  )
  $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  if (-not $isAdmin) {
    throw "Administrator privileges required to $Action"
  }
}

# Environment Utilities
function Get-EffectiveEnvironmentValue {
  <#
  .SYNOPSIS
    Gets the effective value of an environment variable by merging Machine, User, and Process scopes.
  
  .DESCRIPTION
    For list-style variables (like PATH), merges values from all three scopes with deduplication.
    For scalar variables, returns the most specific scope (Process > User > Machine).
  
  .PARAMETER Name
    The name of the environment variable.
  
  .PARAMETER ExplicitMergeNames
    Array of variable names that should always be treated as lists and merged.
  
  .PARAMETER Separator
    Separator to detect in list-style variables.
  
  .PARAMETER ForceMerge
    Forces merge mode even if variable doesn't appear to be a list.
  #>
  [CmdletBinding()]
  param(
    [Parameter(Mandatory=$true)]
    [string]$Name,

    [string[]]
    $ExplicitMergeNames = @('PATH','PATHEXT','PSMODULEPATH'),

    [string]
    $Separator = ';',

    [switch]$ForceMerge
  )

  try {
    $nameUpper = $Name.ToUpperInvariant()
    $proc  = [Environment]::GetEnvironmentVariable($Name, 'Process')
    $user  = [Environment]::GetEnvironmentVariable($Name, 'User')
    $mach  = [Environment]::GetEnvironmentVariable($Name, 'Machine')

    $explicitMergeUpper = $ExplicitMergeNames | ForEach-Object { $_.ToUpperInvariant() }
    if ($nameUpper -in $explicitMergeUpper) {
      $shouldMerge = $true
    } elseif ($ForceMerge) {
      $shouldMerge = $true
    } else {
      # Auto-detect separator / multi-value
      $containsList = $false
      foreach ($val in @($proc,$user,$mach) | Where-Object { $_ }) {
        $split = $val -split [Regex]::Escape($Separator) |
          Where-Object { $_.Trim() }

        if ($split.Count -gt 1) {
          $containsList = $true
          break
        }
      }
      $shouldMerge = $containsList
    }

    if (-not $shouldMerge) {
      if ($proc) {
        return $proc 
      }
      if ($user) {
        return $user 
      }
      return $mach
    }

    # Use ArrayList for better performance (O(1) add vs O(n) for array +=)
    $pieces = [System.Collections.ArrayList]::new()
    # Use HashSet for O(1) duplicate detection
    $seen = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)

    $add = {
      param($val)
      if (-not $val) {
        return 
      }
      $val -split [Regex]::Escape($Separator) |
        ForEach-Object { $_.Trim() } |
        Where-Object { $_ } |
        ForEach-Object {
          if ($seen.Add($_)) {
            [void]$pieces.Add($_)
          }
        }
    }

    # Machine -> User -> Process order (Process takes precedence in position)
    $add.Invoke($mach)
    $add.Invoke($user)
    $add.Invoke($proc)

    if ($pieces.Count -eq 0) {
      return $null 
    }
    return ($pieces -join $Separator)
  } catch {
    Write-Log -Message "Error getting environment variable '$Name': $_" -Level Error
    throw
  }
}

function Set-EnvironmentVariable {
  <#
  .SYNOPSIS
    Sets an environment variable with optional persistence.
  
  .DESCRIPTION
    Sets an environment variable at the specified scope. When persisting,
    automatically updates the Process scope with the effective merged value.
  
  .PARAMETER Name
    The name of the environment variable.
  
  .PARAMETER Value
    The value to set.
  
  .PARAMETER Persist
    If specified, persists the variable to User or Machine registry.
  
  .PARAMETER Level
    The scope to persist to (User or Machine). Only used when -Persist is specified.
  #>
  [CmdletBinding(SupportsShouldProcess)]
  param(
    [Parameter(Mandatory=$true)]
    [string]$Name,
    
    [Parameter(Mandatory=$true)]
    [AllowEmptyString()]
    [string]$Value,
    
    [switch]$Persist,
    
    [ValidateSet("Process", "User", "Machine")]
    [string]$Level = 'User'
  )

  try {
    if (-not $Persist -and $Level -ne 'User') {
      Write-Log -Message "Level parameter ignored when Persist is not specified" -Level Warning
    }

    if ($Persist) {
      if ($Level -eq 'Machine') {
        Assert-Administrator -Action "set Machine-level environment variables"
      }

      if ($PSCmdlet.ShouldProcess("$Level level", "Set environment variable '$Name' = '$Value'")) {
        [Environment]::SetEnvironmentVariable($Name, $Value, $Level)
        Write-Log -Message "Set $Level-level '$Name' = '$Value'" -Level Info

        $effective = Get-EffectiveEnvironmentValue -Name $Name
        Set-Item -Force -Path "env:$Name" -Value $effective
        Write-Log -Message "Updated Process-level '$Name' with effective value" -Level Info
      }
    } else {
      if ($PSCmdlet.ShouldProcess("Process level", "Set environment variable '$Name' = '$Value'")) {
        Set-Item -Force -Path "env:$Name" -Value $Value
        Write-Log -Message "Set Process-level '$Name' = '$Value'" -Level Info
      }
    }
  } catch {
    Write-Log -Message "Error setting environment variable '$Name': $_" -Level Error
    throw
  }
}

function Test-ValueInEnvironmentVariable {
  <#
  .SYNOPSIS
    Tests if a value exists in an environment variable.
  
  .DESCRIPTION
    Checks if a specific value exists in a list-style environment variable.
    Performs case-insensitive, normalized path comparison.
  
  .PARAMETER Value
    The value to search for.
  
  .PARAMETER Name
    The name of the environment variable.
  
  .PARAMETER Separator
    The separator used in the environment variable.
  #>
  [CmdletBinding()]
  param(
    [Parameter(Mandatory=$true)]
    [string]$Value,
    
    [Parameter(Mandatory=$true)]
    [string]$Name,
    
    [string]$Separator = ";"
  )

  try {
    $effective = Get-EffectiveEnvironmentValue -Name $Name -Separator $Separator
    if (-not $effective) {
      return $false 
    }

    $normalized = $Value.TrimEnd('\','/').Replace('/', '\')
    $valueSet = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
    
    $effective -split [Regex]::Escape($Separator) |
      ForEach-Object {
        $_.Trim().TrimEnd('\','/').Replace('/', '\')
      } |
      Where-Object { $_ } |
      ForEach-Object {
        [void]$valueSet.Add($_)
      }

    return $valueSet.Contains($normalized)
  } catch {
    Write-Log -Message "Error testing value in environment variable '$Name': $_" -Level Error
    throw
  }
}

function Add-ToEnvironmentVariable {
  <#
  .SYNOPSIS
    Adds a value to a list-style environment variable.
  
  .DESCRIPTION
    Adds a value to an environment variable like PATH, avoiding duplicates.
    Automatically updates both the persisted scope and Process scope.
  
  .PARAMETER Value
    The value to add.
  
  .PARAMETER Name
    The name of the environment variable.
  
  .PARAMETER Prepend
    If specified, adds the value to the beginning instead of the end.
  
  .PARAMETER Level
    The scope to persist to (User or Machine).
  
  .PARAMETER Separator
    The separator to use between values.
  #>
  [CmdletBinding(SupportsShouldProcess)]
  param(
    [Parameter(Mandatory=$true)]
    [string]$Value,
    
    [Parameter(Mandatory=$true)]
    [string]$Name,
    
    [switch]$Prepend,
    
    [ValidateSet("User", "Machine")]
    [string]$Level = 'User',
    
    [string]$Separator = ";"
  )

  try {
    if ($Level -eq 'Machine') {
      Assert-Administrator -Action "add a value to a Machine-level environment variable"
    }

    if (Test-ValueInEnvironmentVariable -Value $Value -Name $Name -Separator $Separator) {
      Write-Log -Message "'$Value' already exists in $Name" -Level Info
      return $false
    }

    if ($PSCmdlet.ShouldProcess("$Level level '$Name'", "Add value '$Value'")) {
      $currentPersisted = [Environment]::GetEnvironmentVariable($Name, $Level)
      
      $newPersisted = if ($Prepend) {
        if ($currentPersisted) {
          "$Value$Separator$currentPersisted"
        } else {
          $Value
        }
      } else {
        if ($currentPersisted) {
          "$currentPersisted$Separator$Value"
        } else {
          $Value
        }
      }

      [Environment]::SetEnvironmentVariable($Name, $newPersisted, $Level)
      Write-Log -Message "Added '$Value' to $Level-level '$Name'" -Level Info

      $effective = Get-EffectiveEnvironmentValue -Name $Name -Separator $Separator
      Set-Item -Force -Path "env:$Name" -Value $effective
      Write-Log -Message "Updated Process-level '$Name' with effective value" -Level Info

      return $true
    }
    
    return $false
  } catch {
    Write-Log -Message "Error adding to environment variable '$Name': $_" -Level Error
    throw
  }
}

function export {
  param(
    [Parameter(Mandatory=$true)]
    [string]$name,
    [Parameter(Mandatory=$true)]
    [string]$value,
    [switch]$p=$false
  )
  Set-EnvironmentVariable -Name $name -Value $value -Persist:$p
}

function which {
  param(
    [Parameter(Mandatory=$true)]
    [string]$name
  )
  Get-Command $name | Select-Object -ExpandProperty Definition
}

function pkill {
  param(
    [Parameter(Mandatory=$true)]
    [string]$name
  )
  Get-Process $name -ErrorAction SilentlyContinue | Stop-Process
}

function pgrep {
  param(
    [Parameter(Mandatory=$true)]
    [string]$name
  )
  Get-Process $name
}

function head {
  param($Path, $n = 10)
  Get-Content $Path -Head $n
}

function tail {
  param($Path, $n = 10, [switch]$f = $false)
  Get-Content $Path -Tail $n -Wait:$f
}

function sysinfo {
  Get-ComputerInfo
}

function Clear-Cache {
  Write-Log -Message "Clearing cache..." -Level Info

  Write-Log -Message "Clearing Windows Prefetch..." -Level Info
  Remove-Item -Path "$env:SystemRoot\Prefetch\*" -Force -ErrorAction SilentlyContinue

  Write-Log -Message "Clearing Windows Temp..." -Level Info
  Remove-Item -Path "$env:SystemRoot\Temp\*" -Recurse -Force -ErrorAction SilentlyContinue

  Write-Log -Message "Clearing User Temp..." -Level Info
  Remove-Item -Path "$env:TEMP\*" -Recurse -Force -ErrorAction SilentlyContinue

  Write-Log -Message "Clearing Internet Explorer Cache..." -Level Info
  Remove-Item -Path "$env:LOCALAPPDATA\Microsoft\Windows\INetCache\*" -Recurse -Force -ErrorAction SilentlyContinue

  Write-Log -Message "Cache clearing completed." -Level Success
}

# Quick Access to Editing the Profile
function Edit-Profile {
  nvim $PROFILE.CurrentUserAllHosts
}
Set-Alias -Name ep -Value Edit-Profile

function Update-Scoop {
  scoop update -a
  scoop cleanup -a
}

function Update-AllPackages {
  winget upgrade --all
  Update-Scoop
}

function winutil {
  Invoke-RestMethod https://christitus.com/win | Invoke-Expression
}

function debian {
  wsl -d (Get-WslDistro) --cd ~
}

# Enhanced PowerShell Experience
# Enhanced PSReadLine Configuration
$PSReadLineOptions = @{
  BellStyle = 'None'
  EditMode = 'Windows'
  HistoryNoDuplicates = $true
  HistorySearchCursorMovesToEnd = $true
  MaximumHistoryCount = 10000
  PredictionSource = 'History'
  PredictionViewStyle = 'InlineView'
}
Set-PSReadLineOption @PSReadLineOptions

# Custom key handlers
Set-PSReadLineKeyHandler -Key UpArrow -Function HistorySearchBackward
Set-PSReadLineKeyHandler -Key DownArrow -Function HistorySearchForward
Set-PSReadLineKeyHandler -Key Tab -Function MenuComplete
Set-PSReadLineKeyHandler -Chord 'Ctrl+d' -Function DeleteChar
Set-PSReadLineKeyHandler -Chord 'Ctrl+w' -Function BackwardDeleteWord
Set-PSReadLineKeyHandler -Chord 'Alt+d' -Function DeleteWord
Set-PSReadLineKeyHandler -Chord 'Ctrl+LeftArrow' -Function BackwardWord
Set-PSReadLineKeyHandler -Chord 'Ctrl+RightArrow' -Function ForwardWord
Set-PSReadLineKeyHandler -Chord 'Ctrl+z' -Function Undo
Set-PSReadLineKeyHandler -Chord 'Ctrl+y' -Function Redo

# Custom functions for PSReadLine
Set-PSReadLineOption -AddToHistoryHandler {
  param($line)
  $sensitive = @('password', 'secret', 'token', 'apikey', 'connectionstring')
  $hasSensitive = $sensitive | Where-Object { $line -match $_ }
  return ($null -eq $hasSensitive)
}

# Dotnet CLI Autocompletion
$scriptblock = {
  param($wordToComplete, $commandAst, $cursorPosition)
  dotnet complete --position $cursorPosition $commandAst.ToString() |
    ForEach-Object {
      [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
    }
}
Register-ArgumentCompleter -Native -CommandName dotnet -ScriptBlock $scriptblock

# 1Password service account for CLI agents
# Scopes standalone agent CLIs to the Agents vault without desktop prompts while
# keeping interactive `op` in this shell on the 1Password desktop app.
function Invoke-WithAgentOpToken {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Command,
    [Parameter(ValueFromRemainingArguments = $true)]
    [object[]]$Arguments
  )
  $tokenFile = Join-Path $HOME '.config/op/agent-service-account-token'
  $exe = Get-Command -Name $Command -CommandType Application -ErrorAction Stop | Select-Object -First 1
  if (-not $env:OP_SERVICE_ACCOUNT_TOKEN -and (Test-Path -LiteralPath $tokenFile -PathType Leaf)) {
    $previous = $env:OP_SERVICE_ACCOUNT_TOKEN
    try {
      $env:OP_SERVICE_ACCOUNT_TOKEN = (Get-Content -Raw -LiteralPath $tokenFile).Trim()
      & $exe @Arguments
    } finally {
      if ($null -eq $previous) {
        Remove-Item Env:OP_SERVICE_ACCOUNT_TOKEN -ErrorAction SilentlyContinue
      } else {
        $env:OP_SERVICE_ACCOUNT_TOKEN = $previous
      }
    }
  } else {
    & $exe @Arguments
  }
}

if (Get-Command -Name 'agy' -CommandType Application -ErrorAction SilentlyContinue) {
  # Inside Tern's ACP chat integration, `agy acp` starts new sessions in
  # `default` mode instead of the TUI's `auto` default; pass `--mode auto`
  # through `tern acp` unless the caller picked a mode or opted out of TSP.
  function global:agy {
    if ($env:TERN_ACP -and $env:TERN_TSP -ne '0' -and (Get-Command -Name $env:TERN_ACP -CommandType Application -ErrorAction SilentlyContinue)) {
      $hasMode = $false
      foreach ($arg in $args) {
        if ($arg -eq '--') { break }
        if ($arg -eq '--mode' -or $arg -like '--mode=*' -or $arg -eq '--dangerously-skip-permissions') {
          $hasMode = $true
          break
        }
      }
      if ($hasMode) {
        Invoke-WithAgentOpToken $env:TERN_ACP acp '--typed=agy' @args
      } else {
        Invoke-WithAgentOpToken $env:TERN_ACP acp '--typed=agy' '--mode' 'auto' @args
      }
    } else {
      Invoke-WithAgentOpToken 'agy' @args
    }
  }
}

foreach ($agentCmd in @('opencode', 'pi', 'claude', 'codex', 'hermes')) {
  if (Get-Command -Name $agentCmd -CommandType Application -ErrorAction SilentlyContinue) {
    Set-Item -Path "Function:global:$agentCmd" -Value ([scriptblock]::Create("Invoke-WithAgentOpToken '$agentCmd' @args"))
  }
}
Remove-Variable -Name agentCmd -ErrorAction SilentlyContinue
