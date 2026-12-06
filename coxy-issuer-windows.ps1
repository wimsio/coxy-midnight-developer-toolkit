# Coxy Midnight Developer Toolkit v2.0.1 - Windows entry point.
# Uses the official Windows development environment: Ubuntu inside WSL2.
# Runs the same Bash toolkit as Linux; does not handle wallet credentials.
$ToolkitArguments = @($args)

$ErrorActionPreference = 'Stop'

function Stop-WithGuidance([string] $Explanation) {
    Write-Host ('[Coxy Windows] ' + $Explanation) -ForegroundColor Yellow
    Write-Host 'Install Ubuntu WSL2 in an Administrator PowerShell: wsl --install -d Ubuntu'
    Write-Host 'Restart Windows if prompted; open Ubuntu once to create your Linux user.'
    Write-Host 'Install Docker Desktop and enable Settings > Resources > WSL Integration > Ubuntu.'
    Write-Host 'See STUDENT-LAB.md for the complete Windows checklist.'
    exit 1
}

if (-not (Get-Command 'wsl.exe' -ErrorAction SilentlyContinue)) {
    Stop-WithGuidance 'Windows Subsystem for Linux is not installed.'
}

# Check Ubuntu/Linux startup before trying to use a project path.
& wsl.exe --exec bash -c 'command -v bash >/dev/null'
if ($LASTEXITCODE -ne 0) {
    Stop-WithGuidance 'No working default WSL Linux distribution was detected.'
}

$bundleWindows = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$converted = @(& wsl.exe --exec wslpath -a -u $bundleWindows)
if ($LASTEXITCODE -ne 0 -or $converted.Count -eq 0) {
    Stop-WithGuidance 'Could not translate the Windows ZIP folder into a WSL path.'
}
$bundleLinux = $converted[0].Trim()
if (-not $bundleLinux.StartsWith('/')) {
    Stop-WithGuidance 'WSL returned an invalid Linux project path.'
}

if ($null -eq $ToolkitArguments -or $ToolkitArguments.Count -eq 0) {
    $ToolkitArguments = @('--help')
}
Write-Host '[Coxy Windows] Running through WSL Linux. Native Windows Compact is not supported.'
& wsl.exe --exec bash ($bundleLinux + '/coxy-issuer.sh') @ToolkitArguments
exit $LASTEXITCODE
