import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureWhatsappEnv } from './setup-whatsapp-otp.mjs';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';
const NPM_BIN = IS_WINDOWS ? 'npm.cmd' : 'npm';
const NPX_BIN = IS_WINDOWS ? 'npx.cmd' : 'npx';
const WRANGLER_JS = join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const NO_BROWSER = process.argv.includes('--no-browser');

const children = [];
let shuttingDown = false;

function waitForPort(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolveReady) => {
    const attempt = () => {
      if (shuttingDown) return resolveReady(false);
      const socket = net.createConnection({ port, host: '127.0.0.1' });
      socket.setTimeout(500);
      socket.once('connect', () => {
        socket.destroy();
        resolveReady(true);
      });
      const retry = () => {
        socket.destroy();
        if (Date.now() >= deadline) return resolveReady(false);
        setTimeout(attempt, 400);
      };
      socket.once('error', retry);
      socket.once('timeout', retry);
    };
    attempt();
  });
}

function pipePrefixed(stream, prefix, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length) target.write(`${prefix} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length) target.write(`${prefix} ${buffer}\n`);
  });
}

function startService(label, bin, args, { useShell = false, extraEnv = {} } = {}) {
  const child = spawn(bin, args, {
    cwd: ROOT_DIR,
    env: { ...process.env, ...extraEnv },
    shell: useShell,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  children.push(child);
  pipePrefixed(child.stdout, `[${label}]`, process.stdout);
  pipePrefixed(child.stderr, `[${label}]`, process.stderr);
  child.on('error', () => { if (!shuttingDown) { console.error(`[${label}] Não foi possível iniciar o processo.`); shutdown(1); } });
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[${label}] Encerrou inesperadamente (código ${code ?? 'desconhecido'}).`);
      shutdown(code || 1);
    }
  });
  return child;
}

function openBrowser(url) {
  if (NO_BROWSER) return;
  try {
    if (IS_WINDOWS) {
      spawn('cmd.exe', ['/d', '/c', 'start', '""', url], {
        cwd: ROOT_DIR,
        stdio: 'ignore',
        detached: true,
        windowsHide: true
      }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    } else {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
    }
  } catch {
    /* Se não conseguir abrir automaticamente, a URL já é exibida no terminal. */
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      if (IS_WINDOWS && child.pid) {
        spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true
        });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      /* ignora erro ao encerrar processo filho */
    }
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function main() {
  console.log('=== Educa+ Digital · Inicializador WhatsApp OTP ===');
  const setup = await ensureWhatsappEnv({ rootDir: ROOT_DIR, interactive: false });
  const gatewayPort = Number(setup.values.WHATSAPP_GATEWAY_PORT || 3030);
  const webPort = 8787;

  console.log('[DB] Preparando banco D1 local...');
  const dbInit = existsSync(WRANGLER_JS)
    ? spawnSync(process.execPath, [WRANGLER_JS, 'd1', 'execute', 'educa-digital', '--local', '--file=./banco/schema.sql'], {
        cwd: ROOT_DIR,
        stdio: 'inherit'
      })
    : spawnSync(NPM_BIN, ['run', 'db:init:local'], {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        shell: IS_WINDOWS
      });
  if (dbInit.status !== 0) {
    console.error('[DB] Falha ao inicializar D1 local.');
    process.exit(dbInit.status || 1);
  }

  console.log('[INICIO] Subindo serviço Baileys e servidor local Wrangler (--local)...');
  startService('WHATSAPP', process.execPath, ['services/whatsappService/server.js']);
  if (existsSync(WRANGLER_JS)) {
    startService('WEB', process.execPath, [WRANGLER_JS, 'dev', '--local', '--ip', '127.0.0.1', '--port', String(webPort)]);
  } else {
    startService('WEB', NPX_BIN, ['wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(webPort)], { useShell: IS_WINDOWS });
  }

  const [waUp, webUp] = await Promise.all([
    waitForPort(gatewayPort, 20000),
    waitForPort(webPort, 25000)
  ]);

  const adminUrl = `http://127.0.0.1:${webPort}/admin/whatsapp-connect`;
  console.log('');
  console.log('==========================================================');
  console.log(`Site local:           http://127.0.0.1:${webPort}`);
  console.log(`Painel QR WhatsApp:   ${adminUrl}`);
  console.log('Senha do painel: consulte WHATSAPP_ADMIN_TOKEN no arquivo .env privado. Nunca compartilhe.');
  if (!waUp || !webUp) {
    console.log('Aviso: algum serviço ainda está finalizando a inicialização.');
  }
  console.log('Pressione Ctrl+C neste terminal para encerrar tudo.');
  console.log('==========================================================');
  console.log('');

  if (webUp) {
    openBrowser(adminUrl);
  }
}

main().catch((error) => {
  console.error('[INICIO] Erro fatal:', error?.message || error);
  shutdown(1);
});
