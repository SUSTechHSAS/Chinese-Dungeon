@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" "%~dp0tools\play-game.mjs" --recover 1 %*
) else (
  node "%~dp0tools\play-game.mjs" --recover 1 %*
)
set "DungeonExitCode=%errorlevel%"
if not "%DungeonExitCode%"=="0" pause
popd
exit /b %DungeonExitCode%
