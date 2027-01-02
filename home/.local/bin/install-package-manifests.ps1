# Native Windows entry point for the shared Python installer.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$installer = Join-Path $PSScriptRoot 'install-package-manifests'
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) {
    [Console]::Error.WriteLine("Installer payload not found: $installer")
    exit 1
}

. (Join-Path (Split-Path $PSScriptRoot -Parent) 'lib\Invoke-PythonManifestTool.ps1')
Invoke-PythonManifestTool -ToolPath $installer -ToolArguments $args
