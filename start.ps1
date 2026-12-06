# Windows student entry point. WSL2 Ubuntu runs the Midnight toolchain.
# Does not request or handle any wallet secrets in PowerShell.
param([switch]$CompileOnly, [switch]$Check, [switch]$Express, [switch]$Gui, [switch]$Menu)
$ErrorActionPreference = 'Stop'
Write-Host 'Coxy Midnight Developer Toolkit v2.2.2 - Windows WSL2 launcher'
if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) {
    Write-Host 'Windows Subsystem for Linux is missing.'
    Write-Host 'Open PowerShell as Administrator and run: wsl --install -d Ubuntu'
    Write-Host 'Restart Windows if requested. Then open Ubuntu and finish setting up your Linux user.'
    exit 2
}
$distros = (& wsl.exe --list --quiet 2>$null) -join "`n"
if ($distros -notmatch 'Ubuntu') {
    Write-Host 'Ubuntu is missing. Run in an Administrator PowerShell: wsl --install -d Ubuntu'
    exit 2
}
$winDir = (Resolve-Path $PSScriptRoot).Path
$linuxDir = (& wsl.exe -d Ubuntu -- wslpath -a -u "$winDir" 2>$null).Trim()
if ($LASTEXITCODE -ne 0 -or -not $linuxDir) {
    Write-Host 'Could not map this project directory into WSL. Try copying the project into the Ubuntu home directory.'
    exit 2
}
# Pass the working directory as a positional Bash argument, not shell source.
# This safely handles student folder names with spaces/apostrophes.
$arguments = @('-d', 'Ubuntu', '--', 'bash', '-c', 'cd "$1" && shift && exec bash ./start.sh "$@"', 'coxy-student', $linuxDir)
if ($CompileOnly) { $arguments += '--compile-only' }
if ($Check) { $arguments += '--check' }
if ($Express) { $arguments += '--express' }
if ($Gui) { $arguments += '--gui' }
if ($Menu) { $arguments += '--menu' }
& wsl.exe @arguments
exit $LASTEXITCODE
