@echo off
rem Double-click this file to run Build Ledger on this PC.
rem It opens in your browser at http://localhost:5173 . Close this window to stop it.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing for the first time, this takes a minute...
  call npm install
)
call npm run build
start "" http://localhost:5173
node server\local-server.mjs
