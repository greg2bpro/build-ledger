# Runs Build Ledger locally with no console window, and puts an icon in the system tray.
# Tray icon: double-click or "Open" to open the app, "Stop" to shut it down.
# Started by "Start Build Ledger.vbs" (double-click that file).

$ErrorActionPreference = 'Stop'
# Any problem is written here, since there is no window to show it.
trap { "$(Get-Date -Format s) $_" | Out-File -Append (Join-Path $env:TEMP 'build-ledger-tray.log'); break }
$root = Split-Path -Parent $PSScriptRoot
$port = 5173
$url = "http://localhost:$port/"
Set-Location $root

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Already running? Just open it.
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
  Start-Process $url
  exit
}

# First run installs packages; every run rebuilds so code changes are picked up (takes a second).
if (-not (Test-Path (Join-Path $root 'node_modules'))) {
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c npm install' -WindowStyle Hidden -Wait
}
Start-Process -FilePath 'cmd.exe' -ArgumentList '/c npm run build' -WindowStyle Hidden -Wait

$server = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c node server/local-server.mjs' -WindowStyle Hidden -PassThru

# Wait up to 20 seconds for the server to answer, then open the browser.
for ($i = 0; $i -lt 40; $i++) {
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { break }
  Start-Sleep -Milliseconds 500
}
Start-Process $url

# Tray icon
$png = Join-Path $root 'public\icons\icon-192.png'
$tray = New-Object System.Windows.Forms.NotifyIcon
if (Test-Path $png) {
  $bmp = New-Object System.Drawing.Bitmap $png
  $tray.Icon = [System.Drawing.Icon]::FromHandle($bmp.GetHicon())
} else {
  $tray.Icon = [System.Drawing.SystemIcons]::Application
}
$tray.Text = "Build Ledger (running at $url)"
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$open = $menu.Items.Add('Open Build Ledger')
$stop = $menu.Items.Add('Stop Build Ledger')
$tray.ContextMenuStrip = $menu

$open.add_Click({ Start-Process $url })
$tray.add_DoubleClick({ Start-Process $url })
$stop.add_Click({
  & taskkill.exe /PID $server.Id /T /F | Out-Null
  $tray.Visible = $false
  $tray.Dispose()
  [System.Windows.Forms.Application]::Exit()
})

# If the server stops by itself, remove the tray icon too.
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 3000
$timer.add_Tick({
  if ($server.HasExited) {
    $tray.Visible = $false
    $tray.Dispose()
    [System.Windows.Forms.Application]::Exit()
  }
})
$timer.Start()

$tray.ShowBalloonTip(3000, 'Build Ledger', 'Running in the background. Right-click this icon to stop it.', [System.Windows.Forms.ToolTipIcon]::Info)
[System.Windows.Forms.Application]::Run()
