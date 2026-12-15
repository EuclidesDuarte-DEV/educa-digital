@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado. Instale o Node.js 24 LTS e tente novamente.
  pause
  exit /b 1
)

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo [ERRO] Atualize o Node.js para a versao 24 LTS ou superior.
  pause
  exit /b 1
)

if not exist "node_modules\wrangler\bin\wrangler.js" goto instalar
if exist "node_modules\@whiskeysockets\baileys" goto iniciar
:instalar
(
  echo [SETUP] Instalando dependencias do projeto...
  call npm ci
  if errorlevel 1 (
    echo [ERRO] Falha no npm ci.
    pause
    exit /b 1
  )
)

:iniciar
node scripts\iniciar-educa-whatsapp.mjs
if errorlevel 1 (
  echo.
  echo [AVISO] O servidor foi encerrado com erro.
  pause
)
