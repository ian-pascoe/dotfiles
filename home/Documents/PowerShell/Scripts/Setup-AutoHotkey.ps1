#Requires -RunAsAdministrator

. (Join-Path $PSScriptRoot "Register-StartupTask.ps1")

try {
  $autohotkeyPath = "$env:XDG_CONFIG_HOME\autohotkey"
  $ahkExePath = "$env:SCOOP\apps\autohotkey\current\v2\AutoHotkey64.exe"
  if (-not (Test-Path $ahkExePath)) {
    throw "AutoHotkey command not found"
  }

  $ahkScripts = Get-ChildItem -Path $autohotkeyPath -Filter "*.ahk" -ErrorAction Stop
  foreach ($script in $ahkScripts) {
    $taskName = "AutoHotkey_$($script.BaseName)"
    $arguments = "`"$($script.FullName)`""
    Register-StartupTask -TaskName $taskName -ExecutablePath $ahkExePath -Arguments $arguments -Description "AutoHotkey script: $($script.Name)"
  }
} catch {
  Write-Log -Message "Failed to setup AutoHotkey: $_" -Level Error
  throw
}
