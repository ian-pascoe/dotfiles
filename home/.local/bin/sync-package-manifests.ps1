# Native Windows entry point for the shared Python inventory exporter.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$exporter = Join-Path $PSScriptRoot 'sync-package-manifests'
if (-not (Test-Path -LiteralPath $exporter -PathType Leaf)) {
    [Console]::Error.WriteLine("Exporter payload not found: $exporter")
    exit 1
}

. (Join-Path (Split-Path $PSScriptRoot -Parent) 'lib\Invoke-PythonManifestTool.ps1')
Invoke-PythonManifestTool -ToolPath $exporter -ToolArguments $args
