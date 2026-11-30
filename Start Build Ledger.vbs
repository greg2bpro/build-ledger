' Double-click to run Build Ledger on this PC with no black window.
' A Build Ledger icon appears in the system tray (bottom right, maybe under the ^ arrow).
' Right-click it to open the app or stop it.
Set fso = CreateObject("Scripting.FileSystemObject")
here = fso.GetParentFolderName(WScript.ScriptFullName)
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & here & "\scripts\tray-launcher.ps1"""
CreateObject("WScript.Shell").Run cmd, 0, False
