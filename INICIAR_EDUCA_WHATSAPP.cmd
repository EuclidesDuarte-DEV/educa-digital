@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado. Instale o Node.js 20+ e tente novamente.
  pause
  exit /b 1
)

if not exist "node_modules\@whiskeysockets\baileys" (
  echo [SETUP] Instalando dependencias do projeto...
  call npm install
  if errorlevel 1 (
    echo [ERRO] Falha no npm install.
    pause
    exit /b 1
  )
)

node scripts\iniciar-educa-whatsapp.mjs
if errorlevel 1 (
  echo.
  echo [AVISO] O servidor foi encerrado com erro.
  pause
)
