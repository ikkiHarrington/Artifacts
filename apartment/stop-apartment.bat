@echo off
rem ============================================================
rem 裏で動いている駐車場・アパート管理(apartment)のサーバーを止める
rem
rem 使い方: このファイルをダブルクリックする
rem - ポートで待ち受けている node のプロセスだけを止める(ほかのプログラムは止めない)
rem - 環境変数 APARTMENT_PORT でポートを指定できる(既定 3002)
rem - 環境変数 APARTMENT_NO_PAUSE=1 なら最後に一時停止しない
rem ============================================================
chcp 65001 >nul
setlocal
if not defined APARTMENT_PORT set "APARTMENT_PORT=3002"

powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort %APARTMENT_PORT% -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if (-not $c) { Write-Output '駐車場・アパート管理は動いていません。'; exit 0 }; $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue; if (-not $p -or $p.ProcessName -ne 'node') { Write-Output ('ポート %APARTMENT_PORT% はほかのプログラム(' + $p.ProcessName + ')が使っているため、止めませんでした。'); exit 1 }; Stop-Process -Id $p.Id -Force; Write-Output '駐車場・アパート管理を停止しました。'"
set "RESULT=%ERRORLEVEL%"

if not defined APARTMENT_NO_PAUSE pause
exit /b %RESULT%
