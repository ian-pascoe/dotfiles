#Requires -RunAsAdministrator

. (Join-Path $PSScriptRoot "Register-StartupTask.ps1")

try {
  $taskName = "VcXsrv"
  $cmd = "$env:SCOOP\apps\vcxsrv\current\xlaunch.exe"
  if (-not (Test-Path $cmd)) {
    throw "VcXsrv command not found"
  }
  $cmdArgs = "-run `"$env:XDG_CONFIG_HOME\vcxsrv\config.xlaunch`""
  Register-StartupTask -TaskName $taskName -ExecutablePath $cmd -Arguments $cmdArgs -Description "VcXsrv X Server Startup" -StopProcessName "vcxsrv"
} catch {
  Write-Log -Message "Failed to setup VcXsrv: $_" -Level Error
  throw
}
