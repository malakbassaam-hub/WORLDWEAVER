# Starts WORLDWEAVER with live Gemini. Windows PowerShell 5.1 compatible.
#   powershell -ExecutionPolicy Bypass -File .\scripts\start-live.ps1
# The key is read with hidden input, kept only in this process, and never printed, logged or written.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$port = 5173

Write-Host ''
Write-Host 'WORLDWEAVER live start' -ForegroundColor Cyan
Write-Host ('Folder : ' + (Get-Location).Path)
$branch = (git branch --show-current) 2>$null
Write-Host ('Branch : ' + $branch)
if ($branch -ne 'integration/quality-gate-1125') {
  Write-Host 'This is not the integration branch (integration/quality-gate-1125). Stop and tell Kiro.' -ForegroundColor Red
  exit 1
}
if (-not (Test-Path (Join-Path $root 'node_modules'))) {
  Write-Host 'node_modules is missing. Run: npm install' -ForegroundColor Red
  exit 1
}

# Port check. If something else already uses the port, say what it is and stop: Vite would silently move to
# another port and the page you open would belong to the older server.
$busy = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
if ($busy) {
  $p = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $busy.OwningProcess) -ErrorAction SilentlyContinue
  Write-Host ("Port $port is already in use by process " + $busy.OwningProcess + ' (' + $p.Name + ').') -ForegroundColor Red
  if ($p.CommandLine) { Write-Host ('  ' + $p.CommandLine.Substring(0, [Math]::Min(160, $p.CommandLine.Length))) }
  Write-Host 'Close that window (Ctrl+C in it) or end that process yourself, then run this script again. Nothing was stopped.' -ForegroundColor Yellow
  exit 1
}

Remove-Item Env:GEMINI_MODEL, Env:DIRECTOR_MODE -ErrorAction SilentlyContinue
$secure = Read-Host -Prompt 'Gemini API key (input hidden, then press Enter)' -AsSecureString
if ($secure.Length -eq 0) { Write-Host 'No key entered. Nothing started.' -ForegroundColor Red; exit 1 }
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr); Remove-Variable secure, bstr }
$env:DIRECTOR_MODE = 'live'
# Silences a long, harmless Vite warning about import file extensions that otherwise floods the window.
$env:VITE_CONFIG_NATIVE_IGNORE_WARNING = 'true'

Write-Host ''
Write-Host 'Starting. Wait for these two lines:' -ForegroundColor Green
Write-Host '  [director] mode=LIVE ... key=configured'
Write-Host ('  Local:   http://127.0.0.1:' + $port + '/')
Write-Host 'Then open that address in Chrome. Leave this window open. Ctrl+C stops the server.'
Write-Host ''
npm run dev -- --port $port --strictPort
