@echo off
setlocal
cd /d "%~dp0"
if not exist ".env" (
 echo [ERRO] Inicie INICIAR_EDUCA_WHATSAPP.cmd primeiro.
 pause
 exit /b 1
)
powershell.exe -NoProfile -Command "$line = Get-Content -LiteralPath '.env' | Where-Object { $_ -match '^WHATSAPP_ADMIN_TOKEN=' } | Select-Object -First 1; if (-not $line) { exit 1 }; $value = $line.Substring($line.IndexOf('=')+1).Trim(); if (-not $value -or $value -like 'troque-*') { exit 1 }; Set-Clipboard -Value $value"
if errorlevel 1 (
 echo [ERRO] Token nao localizado ou clipboard indisponivel.
 pause
 exit /b 1
)
echo Senha ADMIN copiada sem imprimir o valor. Cole somente no painel autorizado.
echo Limpe o historico da area de transferencia do Windows apos usar.
pause
