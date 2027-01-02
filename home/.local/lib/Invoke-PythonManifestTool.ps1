function Invoke-PythonManifestTool {
  param(
    [Parameter(Mandatory = $true)]
    [string]$ToolPath,
    [string[]]$ToolArguments = @()
  )

  foreach ($name in @('python3', 'python', 'py')) {
    $command = Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $command -or $command.Source -match '[\\/]WindowsApps[\\/]') {
      continue
    }
    $prefix = @()
    if ($name -eq 'py') { $prefix = @('-3') }
    try {
      & $command.Source @prefix -c 'import sys; sys.exit(sys.version_info < (3, 9))' *> $null
      if ($LASTEXITCODE -ne 0) { continue }
    } catch {
      continue
    }
    & $command.Source @prefix $ToolPath @ToolArguments
    exit $LASTEXITCODE
  }

  [Console]::Error.WriteLine('Python 3.9+ is required. Install it with Mise and ensure python3, python, or py is on PATH.')
  exit 1
}
