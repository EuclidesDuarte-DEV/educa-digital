@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale Node.js 24 LTS. & exit /b 1)
where cloudflared >nul 2>nul || (echo Instale cloudflared pelo site oficial da Cloudflare. & exit /b 1)
if not exist node_modules\wrangler\bin\wrangler.js (call npm ci || exit /b 1)
node scripts\iniciar-gateway-whatsapp-temporario.mjs %*
exit /b %errorlevel%
