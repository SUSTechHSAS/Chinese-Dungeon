@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" "%~dp0tools\native-ai-players.mjs" %*
) else (
  node "%~dp0tools\native-ai-players.mjs" %*
)
set "DungeonAiExitCode=%errorlevel%"
if not "%DungeonAiExitCode%"=="0" pause
popd
exit /b %DungeonAiExitCode%
