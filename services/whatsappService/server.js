import http from 'node:http';
import crypto from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadLocalEnvFiles } from './envLoader.js';
import { BaileysManager } from './baileysManager.js';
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
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy':'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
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

export function createGatewayServer({ manager, gatewayToken, adminToken, logger = console } = {}) {
  let minute=0, sends=0;
  return http.createServer({requestTimeout:15000,headersTimeout:10000}, async (req, res) => {
    try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const path = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

      if (method==='POST') {
        const now=Math.floor(Date.now()/60000);
        if (now!==minute) { minute=now; sends=0; }
        if (++sends>60) return sendJson(res,429,{ok:false,message:'Limite de solicitações.'});
      }
      if (method==='POST' && (path==='/internal/reconnect'||path==='/admin/whatsapp-connect/reconnect')) {
        const authorized=path.startsWith('/internal/') ? timingSafeEqualText(extractBearer(req),gatewayToken) : timingSafeEqualText(extractAdminToken(req),adminToken);
        if(!authorized)return sendJson(res,401,{ok:false});
        return sendJson(res,200,{ok:true,...await manager.reconnect()});
      }
      if (method === 'GET' && path === '/admin/whatsapp-connect') {
        return sendHtml(res, 200, renderWhatsappConnectPage({ basePath: '/admin/whatsapp-connect' }));
      }

      if (path.startsWith('/admin/whatsapp-connect/')) {
        if (!adminToken) {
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
        if (!gatewayToken) return sendJson(res,503,{ok:false,message:'Gateway não configurado.'});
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
          if (!/^55\d{10,11}$/.test(body.phone) || typeof body.message!=='string' || !body.message || body.message.length>400) {
            return sendJson(res, 400, { ok: false, message: 'Campos phone e message são obrigatórios.' });
          }
          await manager.sendText(body.phone, body.message);
          return sendJson(res, 200, { ok: true });
        }

        if (method === 'POST' && path === '/internal/disconnect') {
          const status = await manager.disconnectAndReset();
          return sendJson(res, 200, { ok: true, ...status });
        }
      }

      return sendJson(res, 404, { ok: false, message: 'Recurso não encontrado.' });
    } catch (error) {
      logger.error('[WhatsApp Gateway] Falha ao processar solicitação.');
      return sendJson(res, 500, {
        ok: false,
        message: 'Erro interno no serviço de WhatsApp.'
      });
    }
  });
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
}

if (isMainModule()) {
  process.umask(0o077);
  const production=process.env.NODE_ENV==='production';
  if (!production) loadLocalEnvFiles(ROOT_DIR);

  const port = Number(process.env.WHATSAPP_GATEWAY_PORT || 3030);
  const host = process.env.WHATSAPP_GATEWAY_HOST || '127.0.0.1';
  const sessionDir = process.env.WHATSAPP_SESSION_DIR || resolve(ROOT_DIR, 'whatsapp-session');
  const gatewayToken = process.env.WHATSAPP_GATEWAY_TOKEN || '';
  const adminToken = production ? '' : process.env.WHATSAPP_ADMIN_TOKEN || '';
  const sessionKey = process.env.WHATSAPP_SESSION_KEY;
  if(production && (host!=='127.0.0.1' || gatewayToken.length<32 || !/^[a-f0-9]{64}$/i.test(sessionKey) || sessionKey===gatewayToken)){
    throw Error('Configuração de produção incompleta ou inválida.');
  }
  if (!resolve(sessionDir).endsWith('/whatsapp-session') && !resolve(sessionDir).endsWith('\\whatsapp-session')) throw Error('A pasta de sessão deve se chamar whatsapp-session.');

  const manager = new BaileysManager({ sessionDir, sessionKey });
  const server = createGatewayServer({ manager, gatewayToken, adminToken });

  server.listen(port, host, () => {
    console.log(`[WhatsApp Gateway] Rodando em http://${host}:${port}`);
    if (!production) console.log(`[WhatsApp Gateway] Painel admin em http://${host}:${port}/admin/whatsapp-connect`);
    if (!production && !adminToken) {
      console.warn('[WhatsApp Gateway] AVISO: WHATSAPP_ADMIN_TOKEN não definido. Configure no .env para acessar o painel.');
    }
    void manager.connect().catch((error) => {
      console.error('[WhatsApp Gateway] Falha de conexão. Nova tentativa agendada.');
    });
  });
}
