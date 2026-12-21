# Starts the converter hidden every time you sign in to Windows (no administrator rights needed).
# It puts a tiny launcher in your Startup folder. Run with -Remove to undo.
param([switch]$Remove)
$startup = [Environment]::GetFolderPath("Startup")
$launcher = Join-Path $startup "ShomerConverter.vbs"
if ($Remove) { Remove-Item $launcher -ErrorAction SilentlyContinue; Write-Host "Removed $launcher"; exit }
$cmd = Join-Path $PSScriptRoot "run-converter.cmd"
Set-Content -Path $launcher -Encoding ASCII -Value "CreateObject(""WScript.Shell"").Run ""cmd /c """"$cmd"""""", 0, False"
Write-Host "Installed: $launcher"
Start-Process wscript.exe -ArgumentList "`"$launcher`""
Write-Host "Started. Log: $(Join-Path $PSScriptRoot '..\logs\converter.log')"
