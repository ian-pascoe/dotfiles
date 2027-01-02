function Register-StartupTask {
  param(
    [Parameter(Mandatory = $true)]
    [string]$TaskName,
    [Parameter(Mandatory = $true)]
    [string]$ExecutablePath,
    [string]$Arguments = "",
    [Parameter(Mandatory = $true)]
    [string]$Description,
    [string]$StopProcessName = ""
  )

  if (-not (Test-ScheduledTaskNeedsUpdate -TaskName $TaskName -ExecutablePath $ExecutablePath -Arguments $Arguments)) {
    Write-Log -Message "Scheduled task $TaskName is up to date" -Level Info
    return
  }

  Write-Log -Message "Creating/updating scheduled task: $TaskName" -Level Info

  $existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  if ($existingTask) {
    if ($existingTask.State -eq 'Running') {
      Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 500
    }
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  }

  if ($StopProcessName) {
    Stop-Process -Name $StopProcessName -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 500
  }

  $action = if ($Arguments) {
    New-ScheduledTaskAction -Execute $ExecutablePath -Argument $Arguments
  } else {
    New-ScheduledTaskAction -Execute $ExecutablePath
  }
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
  $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Highest
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew

  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description $Description | Out-Null

  Write-Log -Message "Created scheduled task: $TaskName" -Level Success
}
