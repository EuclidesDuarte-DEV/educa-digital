import http from 'node:http';
import crypto from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadLocalEnvFiles } from './envLoader.js';

import { renderWhatsappConnectPage } from '../../src/services/whatsappAdminPage.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function timingSafeEqualText(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  if (!left.length || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(html);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 16384) {
      throw new Error('Payload excede limite permitido.');
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function extractBearer(req) {
  const auth = String(req.headers.authorization || '');
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function extractAdminToken(req) {
  const headerToken = String(req.headers['x-admin-token'] || '').trim();
  if (headerToken) return headerToken;
  return extractBearer(req);
}

function normalizePhoneDigits(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits;
  }
  return '';
}

function formatOtpMessage(code) {
  return (
    `Educa+ Digital: seu código de acesso é *${code}*. ` +
    'Ele expira em 5 minutos. Por segurança, nunca compartilhe este código.'
  );
}

export function createGatewayServer({
  manager,
  gatewayToken,
  adminToken,
  apiToken = process.env.WHATSAPP_API_TOKEN || '',
  logger = console
} = {}) {
  return http.createServer(async (req, res) => {
    let url;
    try { url = new URL(req.url || '/', 'http://127.0.0.1'); }
    catch { return sendJson(res, 400, { ok: false, message: 'Requisição inválida.' }); }
    const path = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'POST' && path === '/send-otp') {
        const expectedToken = String(apiToken || '').trim();
        const providedToken = extractBearer(req);
        if (!expectedToken || expectedToken.startsWith('troque-por-') || !timingSafeEqualText(providedToken, expectedToken)) {
          return sendJson(res, 401, { ok: false, message: 'Não autorizado.' });
        }

        let body;
        try {
          body = await readJsonBody(req);
        } catch {
          return sendJson(res, 400, { ok: false, message: 'JSON inválido.' });
        }

        const phone = normalizePhoneDigits(body?.phone);
        const code = String(body?.code ?? '').trim();
        if (!phone || !/^\d{6}$/.test(code)) {
          return sendJson(res, 400, {
            ok: false,
            message: 'Campos phone e code válidos são obrigatórios.'
          });
        }

        await manager.sendText(phone, formatOtpMessage(code));
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'GET' && path === '/admin/whatsapp-connect') {
        return sendHtml(res, 200, renderWhatsappConnectPage({ basePath: '/admin/whatsapp-connect' }));
      }

      if (path.startsWith('/admin/whatsapp-connect/')) {
        if (!adminToken || adminToken.startsWith('troque-por-')) {
          return sendJson(res, 503, {
            ok: false,
            message: 'WHATSAPP_ADMIN_TOKEN não configurado no servidor.'
          });
        }
        const provided = extractAdminToken(req);
        if (!timingSafeEqualText(provided, adminToken)) {
          return sendJson(res, 401, {
            ok: false,
            message: 'Senha de administrador inválida.'
          });
        }

        if (method === 'GET' && path === '/admin/whatsapp-connect/status') {
          return sendJson(res, 200, { ok: true, ...manager.getStatus() });
        }

        if (method === 'POST' && path === '/admin/whatsapp-connect/disconnect') {
          const status = await manager.disconnectAndReset();
          return sendJson(res, 200, { ok: true, ...status });
        }

        if (method === 'POST' && path === '/admin/whatsapp-connect/test-message') {
          const body = await readJsonBody(req);
          const digits = String(body.phone || '').replace(/\D/g, '');
          const normalized = (digits.length === 10 || digits.length === 11)
            ? `55${digits}`
            : digits;
          if (normalized.length < 12 || normalized.length > 13) {
            return sendJson(res, 400, {
              ok: false,
              message: 'Digite um celular válido com DDD para enviar o teste.'
            });
          }
          await manager.sendText(
            normalized,
            'Educa+ Digital: teste de conexão realizado com sucesso! Este número está pronto para enviar códigos de acesso.'
          );
          return sendJson(res, 200, {
            ok: true,
            message: 'Mensagem de teste enviada pelo WhatsApp conectado.'
          });
        }

        return sendJson(res, 404, { ok: false, message: 'Rota administrativa não encontrada.' });
      }

      if (path.startsWith('/internal/')) {
        if (!gatewayToken || gatewayToken.startsWith('troque-por-')) return sendJson(res, 503, { ok: false, message: 'Canal interno indisponível.' });
        {
          const provided = extractBearer(req);
          if (!timingSafeEqualText(provided, gatewayToken)) {
            return sendJson(res, 401, { ok: false, message: 'Token interno inválido.' });
          }
        }

        if (method === 'GET' && path === '/internal/health') {
          return sendJson(res, 200, { ok: true, service: 'whatsapp-baileys-gateway' });
        }

        if (method === 'GET' && path === '/internal/status') {
          return sendJson(res, 200, { ok: true, ...manager.getStatus() });
        }

        if (method === 'POST' && path === '/internal/send') {
          const body = await readJsonBody(req);
          if (!body.phone || !body.message) {
            return sendJson(res, 400, { ok: false, message: 'Campos phone e message são obrigatórios.' });
          }
          const delivery = await manager.sendText(body.phone, body.message);
          return sendJson(res, 200, { ok: true, ...delivery });
        }

        if (method === 'POST' && path === '/internal/disconnect') {
          const status = await manager.disconnectAndReset();
          return sendJson(res, 200, { ok: true, ...status });
        }
      }

      return sendJson(res, 404, { ok: false, message: 'Recurso não encontrado.' });
    } catch (error) {
      logger.error('[WhatsApp Gateway] Erro no processamento da solicitação.');
      return sendJson(res, 500, {
        ok: false,
        message: 'Serviço de WhatsApp indisponível. Confira a conexão do aparelho.'
      });
    }
  });
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
}

if (isMainModule()) {
  loadLocalEnvFiles(ROOT_DIR);

  const port = Number(process.env.WHATSAPP_GATEWAY_PORT || 3030);
  const host = process.env.WHATSAPP_GATEWAY_HOST || '127.0.0.1';
  const sessionDir = process.env.WHATSAPP_SESSION_DIR || resolve(ROOT_DIR, 'whatsapp-session');
  const gatewayToken = process.env.WHATSAPP_GATEWAY_TOKEN || '';
  const apiToken = process.env.WHATSAPP_API_TOKEN || '';
  const adminToken = process.env.WHATSAPP_ADMIN_TOKEN || '';

  const { BaileysManager } = await import('./baileysManager.js');
  const manager = new BaileysManager({ sessionDir });
  const server = createGatewayServer({ manager, gatewayToken, adminToken, apiToken });

  server.listen(port, host, () => {
    console.log(`[WhatsApp Gateway] Rodando em http://${host}:${port}`);
    console.log(`[WhatsApp Gateway] Painel admin em http://${host}:${port}/admin/whatsapp-connect`);
    if (!adminToken || adminToken.startsWith('troque-por-')) {
      console.warn('[WhatsApp Gateway] AVISO: WHATSAPP_ADMIN_TOKEN não definido. Configure no .env para acessar o painel.');
    }
    void manager.connect().catch((error) => {
      console.error('[WhatsApp Gateway] Falha ao iniciar Baileys:', error?.message || error);
    });
  });
}
