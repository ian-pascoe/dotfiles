#Requires -RunAsAdministrator

. (Join-Path $PSScriptRoot "Register-StartupTask.ps1")

try {
  $taskName = "GlazeWM"
  $glazewmExe = "$env:SCOOP\apps\glazewm\current\cli\glazewm.exe"
  if (-not (Test-Path $glazewmExe)) {
    throw "GlazeWM command not found"
  }

  $cliCmd = "$glazewmExe start"
  $executor = "Powershell.exe"
  $arguments = "-NoProfile -WindowStyle Hidden -Command `"$cliCmd`""
  Register-StartupTask -TaskName $taskName -ExecutablePath $executor -Arguments $arguments -Description "Glaze Window Manager Startup" -StopProcessName "glazewm"
} catch {
  Write-Log -Message "Failed to setup GlazeWM: $_" -Level Error
  throw
}
