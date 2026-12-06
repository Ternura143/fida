@echo off
rem Fida 钓场 - Windows: 一条命令把游戏放到公网上（临时链接）。
rem
rem   双击 share_slimshi.bat              打包 + 起服务 + 开隧道，打印公网链接
rem   share_slimshi.bat --stop            只停掉本脚本起的进程
rem   share_slimshi.bat --status          看当前状态
rem   share_slimshi.bat --no-pack         跳过打包（用上次的构建，秒开）
rem   share_slimshi.bat --port 8831       指定本地端口
rem
rem 需要：Python 3（python.org，安装时勾选 Add to PATH）；ssh.exe 是 Windows 10/11 自带的。
rem cloudflared.exe 第一次会自己下到 %%LOCALAPPDATA%%\fida_publish_slimshi\。
rem 隧道顺序：cloudflared -> localhost.run -> pinggy，哪个通用哪个。
setlocal
set "HERE=%~dp0"
set "PS1=%HERE%share_helper_slimshi.ps1"
if not exist "%PS1%" (
  echo 找不到 %PS1% - 请把 share_helper_slimshi.ps1 和这个 bat 放在同一个文件夹。
  pause
  exit /b 1
)
set "ARGS="
:parse
if "%~1"=="" goto run
if /i "%~1"=="--stop"    ( set "ARGS=%ARGS% -Stop"           & shift & goto parse )
if /i "%~1"=="--status"  ( set "ARGS=%ARGS% -Status"         & shift & goto parse )
if /i "%~1"=="--no-pack" ( set "ARGS=%ARGS% -NoPack"         & shift & goto parse )
if /i "%~1"=="--port"    ( set "ARGS=%ARGS% -Port %~2"       & shift & shift & goto parse )
echo 不认识的参数：%1   --stop / --status / --no-pack / --port N
exit /b 2
:run
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%" %ARGS%
if errorlevel 1 pause
endlocal
