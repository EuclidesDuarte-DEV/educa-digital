import crypto from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PLACEHOLDER_VALUES = new Set([
  '',
  'troque-por-um-token-interno-forte',
  'troque-por-um-token-api-otp-forte',
  'troque-por-uma-senha-admin-forte',
  'troque-por-um-segredo-aleatorio-otp'
]);

function parseEnvContent(content) {
  const result = {};
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) result[key] = value;
  }
  return result;
}

function readEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  return parseEnvContent(readFileSync(filePath, 'utf8'));
}

function formatEnvFile(values) {
  const orderedKeys = [
    'NODE_ENV',
    'WHATSAPP_PROVIDER',
    'WHATSAPP_GATEWAY_URL',
    'WHATSAPP_GATEWAY_PORT',
    'WHATSAPP_GATEWAY_TOKEN',
    'WHATSAPP_API_TOKEN',
    'WHATSAPP_ADMIN_TOKEN',
    'WHATSAPP_SESSION_DIR',
    'OTP_DEV_FALLBACK',
    'OTP_HASH_PEPPER',
    'AUTH_JWT_SECRET'
  ];

  const lines = [];
  const written = new Set();
  for (const key of orderedKeys) {
    if (key in values) {
      lines.push(`${key}=${values[key] ?? ''}`);
      written.add(key);
    }
  }
  for (const [key, value] of Object.entries(values)) {
    if (!written.has(key)) {
      lines.push(`${key}=${value ?? ''}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function isPlaceholder(value) {
  return PLACEHOLDER_VALUES.has(String(value || '').trim());
}

function generateAdminPasscode() {
  return `educa-${crypto.randomBytes(16).toString('hex')}`;
}

export async function ensureWhatsappEnv({
  rootDir = ROOT_DIR,
  interactive = false,
  promptAdminToken = null,
  logger = console
} = {}) {
  const envPath = join(rootDir, '.env');
  const devVarsPath = join(rootDir, '.dev.vars');

  const existingEnv = readEnvFile(envPath);
  const existingDevVars = readEnvFile(devVarsPath);
  const merged = {
    NODE_ENV: 'development',
    WHATSAPP_PROVIDER: 'baileys',
    WHATSAPP_GATEWAY_URL: 'http://127.0.0.1:3030',
    WHATSAPP_GATEWAY_PORT: '3030',
    WHATSAPP_SESSION_DIR: './whatsapp-session',
    OTP_DEV_FALLBACK: 'false',
    AUTH_JWT_SECRET: '',
    ...existingDevVars,
    ...existingEnv
  };

  let changed = !existsSync(envPath) || !existsSync(devVarsPath);
  let generatedAdminToken = false;

  if (isPlaceholder(merged.WHATSAPP_GATEWAY_TOKEN)) {
    merged.WHATSAPP_GATEWAY_TOKEN = crypto.randomBytes(24).toString('hex');
    changed = true;
  }

  if (isPlaceholder(merged.WHATSAPP_API_TOKEN)) {
    merged.WHATSAPP_API_TOKEN = crypto.randomBytes(24).toString('hex');
    changed = true;
  }

  if (isPlaceholder(merged.OTP_HASH_PEPPER)) {
    merged.OTP_HASH_PEPPER = crypto.randomBytes(24).toString('hex');
    changed = true;
  }

  if (isPlaceholder(merged.WHATSAPP_ADMIN_TOKEN)) {
    let chosen = '';
    if (interactive) {
      if (typeof promptAdminToken === 'function') {
        chosen = String(await promptAdminToken()).trim();
      } else {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        try {
          const answer = await rl.question(
            'Digite a senha que você quer usar no painel /admin/whatsapp-connect (ou aperte Enter para gerar automaticamente): '
          );
          chosen = answer.trim();
        } finally {
          rl.close();
        }
      }
    }
    merged.WHATSAPP_ADMIN_TOKEN = chosen || generateAdminPasscode();
    generatedAdminToken = !chosen;
    changed = true;
  }

  const serialized = formatEnvFile(merged);
  const currentEnvText = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
  const currentDevVarsText = existsSync(devVarsPath) ? readFileSync(devVarsPath, 'utf8') : '';

  if (currentEnvText !== serialized) {
    writeFileSync(envPath, serialized, { encoding: 'utf8', mode: 0o600 });
    changed = true;
  }
  if (currentDevVarsText !== serialized) {
    writeFileSync(devVarsPath, serialized, { encoding: 'utf8', mode: 0o600 });
    changed = true;
  }

  if (changed) {
    logger.log('[Setup WhatsApp] Arquivos .env e .dev.vars configurados e sincronizados.');
  }

  return {
    envPath,
    devVarsPath,
    changed,
    generatedAdminToken,
    values: merged
  };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
}

if (isMainModule()) {
  const auto = process.argv.includes('--auto');
  ensureWhatsappEnv({ rootDir: ROOT_DIR, interactive: !auto })
    .then((result) => {
      console.log('');
      console.log('=== Configuração pronta ===');
      console.log('A senha está em WHATSAPP_ADMIN_TOKEN no arquivo .env local.');
      console.log('Agora rode: npm run dev:whatsapp');
      console.log('');
    })
    .catch((error) => {
      console.error('[Setup WhatsApp] Erro:', error?.message || error);
      process.exit(1);
    });
}
