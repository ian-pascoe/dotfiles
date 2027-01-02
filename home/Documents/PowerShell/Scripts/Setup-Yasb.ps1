#Requires -RunAsAdministrator

. (Join-Path $PSScriptRoot "Register-StartupTask.ps1")

try {
  $taskName = "YASB"
  $cmd = "$env:SCOOP\apps\yasb\current\yasb.exe"
  if (-not (Test-Path $cmd)) {
    throw "Yasb command not found"
  }

  Register-StartupTask -TaskName $taskName -ExecutablePath $cmd -Description "YASB Status Bar Startup" -StopProcessName "YasbBar"
} catch {
  Write-Log -Message "Failed to setup YASB: $_" -Level Error
  throw
}
