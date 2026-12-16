import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../src/worker.js';
import { createWhatsappService } from '../src/services/whatsappService.js';
import {
  createD1OtpStore,
  hashOtpCode,
  normalizeBrazilianPhone,
  requestWhatsappOtp,
  toLocalBrazilianPhone,
  verifyWhatsappOtp
} from '../src/services/otpAuthService.js';
import { createGatewayServer } from '../services/whatsappService/server.js';
import { ensureWhatsappEnv } from '../scripts/setup-whatsapp-otp.mjs';

const SCHEMA_SQL = readFileSync(new URL('../banco/schema.sql', import.meta.url), 'utf8');

function createMockD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA_SQL);
  const d1 = {
    prepare(sql) {
      const bound = (args) => ({
        bind: (...next) => bound(next),
        first: async () => db.prepare(sql).get(...args) || null,
        run: async () => {
          const res = db.prepare(sql).run(...args);
          return {
            success: true,
            meta: {
              changes: Number(res.changes || 0),
              last_row_id: Number(res.lastInsertRowid || 0)
            }
          };
        },
        all: async () => ({ results: db.prepare(sql).all(...args) })
      });
      return bound([]);
    },
    async batch(items) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const item of items) out.push(await item.run());
        db.exec('COMMIT');
        return out;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  };
  return { db, d1 };
}

function createWorkerClient(envOverrides = {}) {
  const { db, d1 } = createMockD1();
  const env = {
    DB: d1,
    NODE_ENV: 'development',
    WHATSAPP_PROVIDER: 'console',
    OTP_DEV_FALLBACK: 'true',
    WHATSAPP_ADMIN_TOKEN: 'admin-secret-test-123',
    AUTH_JWT_SECRET: 'jwt-secret-test-123',
    ASSETS: {
      fetch: async (req) => new Response(`ASSET:${new URL(req.url).pathname}`, { status: 200 })
    },
    ...envOverrides
  };

  async function request(path, { method = 'GET', body, headers = {} } = {}) {
    const req = new Request(`https://educa.example${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const res = await worker.fetch(req, env);
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  return { db, env, request };
}

test('normalização de telefone brasileiro DDI+DDD+Número', () => {
  assert.equal(normalizeBrazilianPhone('(65) 99999-9999'), '5565999999999');
  assert.equal(normalizeBrazilianPhone('65999999999'), '5565999999999');
  assert.equal(normalizeBrazilianPhone('+55 65 99999-9999'), '5565999999999');
  assert.equal(normalizeBrazilianPhone('6533221100'), '556533221100');
  assert.equal(toLocalBrazilianPhone('5565999999999'), '65999999999');
  assert.equal(normalizeBrazilianPhone('123'), null);
  assert.equal(normalizeBrazilianPhone('00999999999'), null);
  assert.equal(normalizeBrazilianPhone('abc'), null);
});

test('request-code salva apenas SHA-256, invalida anteriores e aplica rate limit por telefone e IP', async () => {
  const { db, d1 } = createMockD1();
  const store = createD1OtpStore(d1);
  const sentMessages = [];
  let now = 1700000000;

  const whatsappService = {
    async sendOtpCode({ phone, code, expiresInMinutes }) {
      sentMessages.push({ phone, code, expiresInMinutes });
      return { delivered: true, delivery: 'mock' };
    }
  };

  try {
    const res1 = await requestWhatsappOtp({
      phone: '(65) 99999-1111',
      requestIp: '203.0.113.10',
      env: { OTP_HASH_PEPPER: 'pepper-test' },
      whatsappService,
      store,
      nowSeconds: () => now
    });
    assert.equal(res1.status, 200);
    assert.equal(res1.body.phone, '5565999991111');
    assert.equal(res1.body.code, undefined);
    assert.equal(res1.body.demo_code, undefined);
    assert.equal(sentMessages.length, 1);
    assert.match(sentMessages[0].code, /^\d{6}$/);

    const rowsAfter1 = db.prepare('SELECT * FROM otp_codes ORDER BY id ASC').all();
    assert.equal(rowsAfter1.length, 1);
    assert.equal(rowsAfter1[0].used, 0);
    assert.equal(rowsAfter1[0].attempts, 0);
    assert.notEqual(rowsAfter1[0].code_hash, sentMessages[0].code);
    assert.equal(
      rowsAfter1[0].code_hash,
      await hashOtpCode('5565999991111', sentMessages[0].code, 'pepper-test')
    );

    now += 65;
    const res2 = await requestWhatsappOtp({
      phone: '65999991111',
      requestIp: '203.0.113.11',
      env: { OTP_HASH_PEPPER: 'pepper-test' },
      whatsappService,
      store,
      nowSeconds: () => now
    });
    assert.equal(res2.status, 200);

    const rowsAfter2 = db.prepare('SELECT used FROM otp_codes ORDER BY id ASC').all();
    assert.equal(rowsAfter2[0].used, 1, 'Código anterior deve ser invalidado ao gerar novo');
    assert.equal(rowsAfter2[1].used, 0);

    now += 65;
    const res3 = await requestWhatsappOtp({
      phone: '5565999991111',
      requestIp: '203.0.113.12',
      env: { OTP_HASH_PEPPER: 'pepper-test' },
      whatsappService,
      store,
      nowSeconds: () => now
    });
    assert.equal(res3.status, 200);

    now += 10;
    const res4BlockedByPhone = await requestWhatsappOtp({
      phone: '65999991111',
      requestIp: '203.0.113.13',
      env: { OTP_HASH_PEPPER: 'pepper-test' },
      whatsappService,
      store,
      nowSeconds: () => now
    });
    assert.equal(res4BlockedByPhone.status, 429);
    assert.ok(res4BlockedByPhone.body.retry_after_seconds > 0);

    // Rate limit por IP com telefones diferentes (3 envios em 10 min)
    for (let i = 1; i <= 3; i += 1) {
      const okIp = await requestWhatsappOtp({
        phone: `6598888000${i}`,
        requestIp: '198.51.100.55',
        env: { OTP_HASH_PEPPER: 'pepper-test' },
        whatsappService,
        store,
        nowSeconds: () => now + i
      });
      assert.equal(okIp.status, 200);
    }
    const blockedByIp = await requestWhatsappOtp({
      phone: '65988880009',
      requestIp: '198.51.100.55',
      env: { OTP_HASH_PEPPER: 'pepper-test' },
      whatsappService,
      store,
      nowSeconds: () => now + 5
    });
    assert.equal(blockedByIp.status, 429);

    // Após janela de 10 minutos, libera novo envio
    now += 601;
    const afterWindow = await requestWhatsappOtp({
      phone: '65999991111',
      requestIp: '203.0.113.13',
      env: { OTP_HASH_PEPPER: 'pepper-test' },
      whatsappService,
      store,
      nowSeconds: () => now
    });
    assert.equal(afterWindow.status, 200);
  } finally {
    db.close();
  }
});

test('verify-code valida expiração (5 min), bloqueio após 5 erros e consumo único', async () => {
  const { db, d1 } = createMockD1();
  const store = createD1OtpStore(d1);
  let lastCode = '';
  let now = 1700010000;

  const whatsappService = {
    async sendOtpCode({ code }) {
      lastCode = code;
      return { delivered: true, delivery: 'mock' };
    }
  };

  const findOrCreateUser = async ({ normalizedPhone }) => ({
    id: 42,
    nome: 'Participante',
    numero: normalizedPhone
  });

  try {
    // 1. Expiração após 5 minutos
    await requestWhatsappOtp({
      phone: '65999992222',
      requestIp: '10.0.0.1',
      env: {},
      whatsappService,
      store,
      nowSeconds: () => now
    });
    const expiredRes = await verifyWhatsappOtp({
      phone: '65999992222',
      code: lastCode,
      env: {},
      store,
      findOrCreateUser,
      nowSeconds: () => now + 301
    });
    assert.equal(expiredRes.status, 400);
    assert.equal(expiredRes.body.expired, true);

    // 2. Máximo de 5 tentativas incorretas
    now += 400;
    await requestWhatsappOtp({
      phone: '65999992222',
      requestIp: '10.0.0.1',
      env: {},
      whatsappService,
      store,
      nowSeconds: () => now
    });
    const wrongCode = lastCode === '000000' ? '000001' : '000000';
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const failRes = await verifyWhatsappOtp({
        phone: '65999992222',
        code: wrongCode,
        env: {},
        store,
        findOrCreateUser,
        nowSeconds: () => now + 10
      });
      assert.equal(failRes.status, 400);
      assert.equal(failRes.body.remaining_attempts, 5 - attempt);
    }
    const fifthFail = await verifyWhatsappOtp({
      phone: '65999992222',
      code: wrongCode,
      env: {},
      store,
      findOrCreateUser,
      nowSeconds: () => now + 15
    });
    assert.equal(fifthFail.status, 429);
    assert.equal(fifthFail.body.max_attempts_reached, true);

    // Mesmo digitando o código correto após o bloqueio, deve falhar
    const afterLock = await verifyWhatsappOtp({
      phone: '65999992222',
      code: lastCode,
      env: {},
      store,
      findOrCreateUser,
      nowSeconds: () => now + 20
    });
    assert.equal(afterLock.status, 400);

    // 3. Sucesso e uso único
    now += 65; // o reenvio tem intervalo mínimo de um minuto
    await requestWhatsappOtp({
      phone: '65999992222',
      requestIp: '10.0.0.1',
      env: { AUTH_JWT_SECRET: 'super-secret-jwt' },
      whatsappService,
      store,
      nowSeconds: () => now
    });
    const successRes = await verifyWhatsappOtp({
      phone: '65999992222',
      code: lastCode,
      env: { AUTH_JWT_SECRET: 'super-secret-jwt' },
      store,
      findOrCreateUser,
      issueSession: async () => 'a'.repeat(64),
      nowSeconds: () => now + 10
    });
    assert.equal(successRes.status, 200);
    assert.equal(successRes.body.ok, true);
    assert.equal(successRes.body.level_token, 'a'.repeat(64));
    assert.ok(successRes.body.access_token.split('.').length === 3);

    const reuseRes = await verifyWhatsappOtp({
      phone: '65999992222',
      code: lastCode,
      env: { AUTH_JWT_SECRET: 'super-secret-jwt' },
      store,
      findOrCreateUser,
      nowSeconds: () => now + 15
    });
    assert.equal(reuseRes.status, 400);
  } finally {
    db.close();
  }
});

test('Worker integra /auth/whatsapp/* com criação de usuário, compatibilidade com conta legada e JWT', async () => {
  const originalInfo = console.info;
  const capturedLogs = [];
  console.info = (...args) => capturedLogs.push(args.join(' '));

  const { db, request } = createWorkerClient();
  try {
    // Novo usuário via Worker
    const req1 = await request('/auth/whatsapp/request-code', {
      method: 'POST',
      body: { phone: '(65) 99999-3333' }
    });
    assert.equal(req1.status, 200);
    assert.equal(req1.json.phone, '5565999993333');
    assert.equal(req1.json.delivery, 'console');

    const logMatch = capturedLogs.join('\n').match(/5565999993333:\s*(\d{6})/);
    assert.ok(logMatch, 'Em dev, código deve ser impresso no console do servidor');
    const code1 = logMatch[1];

    const ver1 = await request('/auth/whatsapp/verify-code', {
      method: 'POST',
      body: { phone: '65999993333', code: code1, name: 'Ana Maria' }
    });
    assert.equal(ver1.status, 200);
    assert.equal(ver1.json.ok, true);
    assert.equal(ver1.json.name, 'Ana Maria');
    assert.equal(ver1.json.phone, '65999993333');
    assert.match(ver1.json.deletion_code, /^[a-f0-9]{32}$/);
    assert.match(ver1.json.level_token, /^[a-f0-9]{64}$/);
    assert.ok(ver1.json.access_token);

    const newUserRow = db.prepare('SELECT id, nome, numero FROM usuarios WHERE numero = ?').get('65999993333');
    assert.ok(newUserRow);
    assert.ok(
      db.prepare('SELECT usuario_id FROM perfil_acessibilidade WHERE usuario_id = ?').get(newUserRow.id)
    );

    // Usuário legado salvo sem DDI 55 (65999994444) deve manter progresso
    db.prepare('INSERT INTO usuarios (nome, numero) VALUES (?, ?)').run('Seu José', '65999994444');
    const legacyUser = db.prepare('SELECT id FROM usuarios WHERE numero = ?').get('65999994444');
    db.prepare('INSERT INTO progresso (usuario_id, atividade_codigo, concluido) VALUES (?, ?, 1)').run(
      legacyUser.id,
      'pix-key'
    );

    const reqLegacy = await request('/auth/whatsapp/request-code', {
      method: 'POST',
      body: { phone: '65999994444' }
    });
    assert.equal(reqLegacy.status, 200);
    const legacyMatch = capturedLogs.join('\n').match(/5565999994444:\s*(\d{6})/);
    assert.ok(legacyMatch);

    const verLegacy = await request('/auth/whatsapp/verify-code', {
      method: 'POST',
      body: { phone: '5565999994444', code: legacyMatch[1] }
    });
    assert.equal(verLegacy.status, 200);
    assert.equal(verLegacy.json.name, 'Seu José');

    assert.equal(verLegacy.json.deletion_code, undefined);
    assert.equal((await request('/api/progresso?phone=5565999994444')).status,401);
    const headers = { Authorization: 'Bearer '+verLegacy.json.level_token };
    assert.equal((await request('/api/progresso?phone=65999993333',{headers})).status,403);
    const progressRes = await request('/api/progresso?phone=5565999994444',{headers});
    assert.equal(progressRes.status, 200);
    assert.equal(progressRes.json.atividades[0].atividade_codigo, 'pix-key');
  } finally {
    console.info = originalInfo;
    db.close();
  }
});

test('Worker funciona com armazenamento em memória quando env.DB não está configurado', async () => {
  const originalInfo = console.info;
  const capturedLogs = [];
  console.info = (...args) => capturedLogs.push(args.join(' '));

  try {
    const envNoDb = {
      NODE_ENV: 'development',
      WHATSAPP_PROVIDER: 'console',
      OTP_DEV_FALLBACK: 'true',
      AUTH_JWT_SECRET: 'jwt-mem-secret',
      ASSETS: { fetch: async () => new Response('ok') }
    };

    const reqRes = await worker.fetch(
      new Request('https://educa.example/auth/whatsapp/request-code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: '65999995555' })
      }),
      envNoDb
    );
    assert.equal(reqRes.status, 200);
    const match = capturedLogs.join('\n').match(/5565999995555:\s*(\d{6})/);
    assert.ok(match);

    const verifyRes = await worker.fetch(
      new Request('https://educa.example/auth/whatsapp/verify-code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: '65999995555', code: match[1] })
      }),
      envNoDb
    );
    assert.equal(verifyRes.status, 200);
    const body = await verifyRes.json();
    assert.equal(body.ok, true);
    assert.ok(body.access_token);
  } finally {
    console.info = originalInfo;
  }
});

test('whatsappService alterna entre baileys, evolution e fallback de dev sem vazar em produção', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body });
    return new Response(JSON.stringify({ ok: true, id: 'msg-1' }), { status: 200 });
  };

  const baileysAdapter = createWhatsappService(
    {
      NODE_ENV: 'production',
      WHATSAPP_PROVIDER: 'baileys',
      WHATSAPP_GATEWAY_URL: 'http://127.0.0.1:3030',
      WHATSAPP_GATEWAY_TOKEN: 'gw-secret'
    },
    { fetchImpl: mockFetch, logger: { info() {}, warn() {} } }
  );
  const baileysSend = await baileysAdapter.sendOtpCode({ phone: '5565999990000', code: '123456' });
  assert.equal(baileysSend.delivered, true);
  assert.equal(baileysSend.delivery, 'baileys');
  assert.equal(calls[0].url, 'http://127.0.0.1:3030/internal/send');
  assert.equal(calls[0].headers.Authorization, 'Bearer gw-secret');

  const evolutionAdapter = createWhatsappService(
    {
      NODE_ENV: 'production',
      WHATSAPP_PROVIDER: 'evolution',
      EVOLUTION_API_URL: 'https://evo.example.com',
      EVOLUTION_API_KEY: 'evo-key',
      EVOLUTION_INSTANCE: 'educa'
    },
    { fetchImpl: mockFetch, logger: { info() {}, warn() {} } }
  );
  const evoSend = await evolutionAdapter.sendOtpCode({ phone: '5565999990000', code: '654321' });
  assert.equal(evoSend.delivered, true);
  assert.equal(evoSend.delivery, 'evolution');
  assert.equal(calls[1].url, 'https://evo.example.com/message/sendText/educa');
  assert.equal(calls[1].headers.apikey, 'evo-key');

  const failingFetch = async () => {
    throw new Error('gateway offline');
  };
  const prodOffline = createWhatsappService(
    {
      NODE_ENV: 'production',
      OTP_DEV_FALLBACK: 'false',
      WHATSAPP_PROVIDER: 'baileys'
    },
    { fetchImpl: failingFetch, logger: { info() {}, warn() {} } }
  );
  const prodResult = await prodOffline.sendOtpCode({ phone: '5565999990000', code: '111222' });
  assert.equal(prodResult.delivered, false);

  const devOffline = createWhatsappService(
    {
      NODE_ENV: 'development',
      OTP_DEV_FALLBACK: 'true',
      WHATSAPP_PROVIDER: 'baileys'
    },
    { fetchImpl: failingFetch, logger: { info() {}, warn() {} } }
  );
  const devResult = await devOffline.sendOtpCode({ phone: '5565999990000', code: '111222' });
  assert.equal(devResult.delivered, true);
  assert.equal(devResult.delivery, 'console_fallback');
});

test('rotas /admin/whatsapp-connect protegem status, troca de número e teste de mensagem', async () => {
  const { db, request } = createWorkerClient();
  try {
    const htmlRes = await request('/admin/whatsapp-connect');
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.text, /Conectar número do WhatsApp/);
    assert.match(htmlRes.text, /Desconectar \/ Trocar Número/);
    assert.doesNotMatch(htmlRes.text, /admin-secret-test-123/);

    const unauthStatus = await request('/admin/whatsapp-connect/status');
    assert.equal(unauthStatus.status, 401);

    const okStatus = await request('/admin/whatsapp-connect/status', {
      headers: { 'X-Admin-Token': 'admin-secret-test-123' }
    });
    assert.equal(okStatus.status, 200);
    assert.equal(okStatus.json.connected, true);

    const okDisconnect = await request('/admin/whatsapp-connect/disconnect', {
      method: 'POST',
      headers: { 'X-Admin-Token': 'admin-secret-test-123' },
      body: {}
    });
    assert.equal(okDisconnect.status, 200);
    assert.equal(okDisconnect.json.connected, false);

    const okTestMsg = await request('/admin/whatsapp-connect/test-message', {
      method: 'POST',
      headers: { 'X-Admin-Token': 'admin-secret-test-123' },
      body: { phone: '(65) 99999-0000' }
    });
    assert.equal(okTestMsg.status, 200);
  } finally {
    db.close();
  }

  const noTokenClient = createWorkerClient({ WHATSAPP_ADMIN_TOKEN: '' });
  try {
    const missingConfig = await noTokenClient.request('/admin/whatsapp-connect/status');
    assert.equal(missingConfig.status, 503);
  } finally {
    noTokenClient.db.close();
  }
});

test('servidor Baileys gateway autentica /internal/* e /admin/whatsapp-connect/* corretamente', async () => {
  let state = {
    status: 'aguardando_qr',
    connected: false,
    phone: null,
    qrDataUrl: 'data:image/png;base64,FAKEQR',
    qrUpdatedAt: '2026-12-14T00:00:00.000Z',
    lastError: null
  };
  const sent = [];

  const fakeManager = {
    getStatus: () => ({ ...state }),
    async sendText(phone, message) {
      sent.push({ phone, message });
      return { jid: `${phone}@s.whatsapp.net` };
    },
    async disconnectAndReset() {
      state = {
        ...state,
        status: 'aguardando_qr',
        connected: false,
        phone: null,
        qrDataUrl: 'data:image/png;base64,NEWQR'
      };
      return { ...state };
    }
  };

  const server = createGatewayServer({
    manager: fakeManager,
    gatewayToken: 'gw-token-abc',
    adminToken: 'adm-token-xyz'
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const badGw = await fetch(`${baseUrl}/internal/status`);
    assert.equal(badGw.status, 401);

    const okGw = await fetch(`${baseUrl}/internal/status`, {
      headers: { Authorization: 'Bearer gw-token-abc' }
    });
    assert.equal(okGw.status, 200);
    const okGwJson = await okGw.json();
    assert.equal(okGwJson.qrDataUrl, 'data:image/png;base64,FAKEQR');

    const sendRes = await fetch(`${baseUrl}/internal/send`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer gw-token-abc',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ phone: '5565999990000', message: 'Código: 123456' })
    });
    assert.equal(sendRes.status, 200);
    assert.equal(sent.length, 1);

    const badAdmin = await fetch(`${baseUrl}/admin/whatsapp-connect/status`, {
      headers: { 'X-Admin-Token': 'wrong' }
    });
    assert.equal(badAdmin.status, 401);

    const resetAdmin = await fetch(`${baseUrl}/admin/whatsapp-connect/disconnect`, {
      method: 'POST',
      headers: { 'X-Admin-Token': 'adm-token-xyz' }
    });
    assert.equal(resetAdmin.status, 200);
    const resetJson = await resetAdmin.json();
    assert.equal(resetJson.qrDataUrl, 'data:image/png;base64,NEWQR');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('configuração de segurança e schema preservam codigos_acesso e tela de login', () => {
  const gitignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  const envExample = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.match(gitignore, /whatsapp-session\//);
  assert.match(gitignore, /\.wwebjs_auth\//);
  assert.match(envExample, /WHATSAPP_ADMIN_TOKEN=/);
  assert.match(envExample, /WHATSAPP_GATEWAY_TOKEN=/);
  assert.match(SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS codigos_acesso/);
  assert.match(SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS otp_codes/);

  // Garante que a biblioteca criptográfica nativa está disponível para os códigos de 6 dígitos
  assert.equal(typeof crypto.randomInt, 'function');
});

test('ensureWhatsappEnv gera e sincroniza .env e .dev.vars preservando senhas customizadas', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'educa-wa-setup-'));
  try {
    const first = await ensureWhatsappEnv({
      rootDir: tempRoot,
      interactive: false,
      logger: { log() {} }
    });
    assert.equal(first.changed, true);
    assert.equal(first.generatedAdminToken, true);
    assert.match(first.values.WHATSAPP_GATEWAY_TOKEN, /^[a-f0-9]{48}$/);
    assert.match(first.values.WHATSAPP_API_TOKEN, /^[a-f0-9]{48}$/);
    assert.notEqual(first.values.WHATSAPP_API_TOKEN,first.values.WHATSAPP_GATEWAY_TOKEN);
    assert.match(first.values.OTP_HASH_PEPPER, /^[a-f0-9]{48}$/);
    assert.match(first.values.WHATSAPP_ADMIN_TOKEN, /^educa-[a-f0-9]{32}$/);

    const envText = readFileSync(join(tempRoot, '.env'), 'utf8');
    const devVarsText = readFileSync(join(tempRoot, '.dev.vars'), 'utf8');
    assert.equal(envText, devVarsText);

    // Segunda execução mantém os mesmos tokens sem sobrescrever
    const second = await ensureWhatsappEnv({
      rootDir: tempRoot,
      interactive: false,
      logger: { log() {} }
    });
    assert.equal(second.changed, false);
    assert.equal(second.values.WHATSAPP_ADMIN_TOKEN, first.values.WHATSAPP_ADMIN_TOKEN);

    // Se havia placeholder no .env, substitui automaticamente
    writeFileSync(
      join(tempRoot, '.env'),
      'WHATSAPP_ADMIN_TOKEN=troque-por-uma-senha-admin-forte\nWHATSAPP_GATEWAY_TOKEN=custom-gw-123\n',
      'utf8'
    );
    const customPrompt = await ensureWhatsappEnv({
      rootDir: tempRoot,
      interactive: true,
      promptAdminToken: async () => 'minha-senha-admin',
      logger: { log() {} }
    });
    assert.equal(customPrompt.values.WHATSAPP_ADMIN_TOKEN, 'minha-senha-admin');
    assert.equal(customPrompt.values.WHATSAPP_GATEWAY_TOKEN, 'custom-gw-123');
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('interface de login está conectada aos endpoints /auth/whatsapp/* com reenvio de 60s', () => {
  const html = readFileSync(new URL('../public/html/index.html', import.meta.url), 'utf8');
  const trainingJs = readFileSync(new URL('../public/static/js/training.js', import.meta.url), 'utf8');

  assert.match(html, /id="quickPhone"/);
  assert.match(html, /id="returnCode"/);
  assert.match(html, /id="otpTargetPhone"/);
  assert.match(html, /id="resendCodeBtn"/);
  assert.match(html, /id="changePhoneBtn"/);
  assert.match(trainingJs, /\/auth\/whatsapp\/request-code/);
  assert.match(trainingJs, /\/auth\/whatsapp\/verify-code/);
  assert.match(trainingJs, /Reenviar código em \$\{remaining\}s/);
});

test('requestWhatsappOtp envia POST /send-otp via túnel com Bearer token e trata erros sem vazar segredos', async () => {
  const { db, d1 } = createMockD1();
  const store = createD1OtpStore(d1);
  const requests = [];

  try {
    const okRes = await requestWhatsappOtp({
      phone: '(65) 99999-7777',
      requestIp: '203.0.113.20',
      env: {
        WHATSAPP_TUNNEL_URL: 'https://otp-tunnel.example.com/',
        WHATSAPP_API_TOKEN: 'super-secret-api-token',
        OTP_HASH_PEPPER: 'pepper-tunnel'
      },
      store,
      fetchImpl: async (url, init) => {
        requests.push({ url, init });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
      nowSeconds: () => 1700020000
    });

    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.ok, true);
    assert.equal(okRes.body.delivery, 'whatsapp_tunnel');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'https://otp-tunnel.example.com/send-otp');
    assert.equal(requests[0].init.method, 'POST');
    assert.equal(requests[0].init.headers['Content-Type'], 'application/json');
    assert.equal(requests[0].init.headers.Authorization, 'Bearer super-secret-api-token');
    assert.ok(requests[0].init.signal instanceof AbortSignal);

    const sentPayload = JSON.parse(requests[0].init.body);
    assert.deepEqual(Object.keys(sentPayload).sort(), ['code', 'phone']);
    assert.equal(sentPayload.phone, '5565999997777');
    assert.match(sentPayload.code, /^\d{6}$/);
    assert.ok(!requests[0].url.includes(sentPayload.code));
    assert.ok(!requests[0].url.includes('super-secret-api-token'));

    const httpErrRes = await requestWhatsappOtp({
      phone: '(65) 99999-7778',
      requestIp: '203.0.113.21',
      env: {
        WHATSAPP_TUNNEL_URL: 'https://otp-tunnel.example.com',
        WHATSAPP_API_TOKEN: 'super-secret-api-token'
      },
      store,
      fetchImpl: async () => new Response('unauthorized super-secret-api-token', { status: 401 }),
      nowSeconds: () => 1700020010
    });

    assert.equal(httpErrRes.status, 503);
    assert.equal(httpErrRes.body.ok, false);
    assert.equal(httpErrRes.body.detail, undefined);
    assert.doesNotMatch(JSON.stringify(httpErrRes.body), /super-secret-api-token|otp-tunnel/i);

    const netErrRes = await requestWhatsappOtp({
      phone: '(65) 99999-7779',
      requestIp: '203.0.113.22',
      env: {
        WHATSAPP_TUNNEL_URL: 'https://otp-tunnel.example.com',
        WHATSAPP_API_TOKEN: 'super-secret-api-token'
      },
      store,
      fetchImpl: async () => {
        throw new Error('connect ETIMEDOUT super-secret-api-token');
      },
      nowSeconds: () => 1700020020
    });

    assert.equal(netErrRes.status, 503);
    assert.equal(netErrRes.body.ok, false);
    assert.equal(netErrRes.body.detail, undefined);
    assert.doesNotMatch(JSON.stringify(netErrRes.body), /ETIMEDOUT|super-secret-api-token/i);
  } finally {
    db.close();
  }
});

test('servidor Baileys POST /send-otp valida Bearer token com timingSafeEqual, body e envia mensagem', async () => {
  const sent = [];
  const fakeManager = {
    getStatus: () => ({ status: 'conectado', connected: true }),
    async sendText(phone, message) {
      sent.push({ phone, message });
      return { jid: `${phone}@s.whatsapp.net` };
    },
    async disconnectAndReset() {
      return { status: 'desconectado', connected: false };
    }
  };

  const server = createGatewayServer({
    manager: fakeManager,
    apiToken: 'api-otp-secret-999'
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const missingAuth = await fetch(`${baseUrl}/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '5565999990000', code: '123456' })
    });
    assert.equal(missingAuth.status, 401);

    const wrongAuth = await fetch(`${baseUrl}/send-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-errado'
      },
      body: JSON.stringify({ phone: '5565999990000', code: '123456' })
    });
    assert.equal(wrongAuth.status, 401);

    const badBody = await fetch(`${baseUrl}/send-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer api-otp-secret-999'
      },
      body: JSON.stringify({ phone: '123', code: 'abc' })
    });
    assert.equal(badBody.status, 400);

    const okSend = await fetch(`${baseUrl}/send-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer api-otp-secret-999'
      },
      body: JSON.stringify({ phone: '5565999990000', code: '654321' })
    });
    assert.equal(okSend.status, 200);
    assert.deepEqual(await okSend.json(), { ok: true });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].phone, '5565999990000');
    assert.match(sent[0].message, /654321/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Produção sem gateway não simula envio, nem aceita as antigas rotas de demonstração',async()=>{
  const {db,request}=createWorkerClient({APP_ENV:'production',OTP_DEV_FALLBACK:'true',WHATSAPP_ADMIN_TOKEN:''});
  try {
    const body={phone:'65900000001'};
    for (const path of ['/api/conta','/api/login/codigo','/api/login/confirmar']) {
      assert.equal((await request(path,{method:'POST',body})).status,410);
    }
    const res=await request('/auth/whatsapp/request-code',{method:'POST',body});
    assert.equal(res.status,503);
    assert.equal(res.json.ok,false);
    assert.equal(res.json.demo_code,undefined);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM otp_codes').get().n,0);
    assert.equal((await request('/api/progresso?phone='+body.phone)).status,401);
    const panel=await request('/admin/whatsapp-connect');
    assert.equal(panel.status,200);
    assert.equal(panel.headers.get('cache-control'),'no-store');
    assert.match(panel.text,/configurar a senha do painel/);
    assert.equal((await request('/admin/whatsapp-connect/status')).status,503);
  } finally { db.close(); }
});

test('Produção com túnel usa o gateway para painel e código, sem segredos na resposta', async()=>{
  const messages=[];
  const manager={
    getStatus(){return {connected:true,status:'conectado',phone:'5565000000000'};},
    async sendText(phone,text){messages.push({phone,text});},
    async disconnectAndReset(){return {connected:false,status:'desconectado'};}
  };
  const adminToken=crypto.randomBytes(24).toString('hex'),apiToken=crypto.randomBytes(24).toString('hex');
  const server=createGatewayServer({manager,adminToken,apiToken,logger:{error(){}}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const backend='http://127.0.0.1:'+server.address().port;
  const {db,request}=createWorkerClient({APP_ENV:'production',WHATSAPP_PROVIDER:'baileys',WHATSAPP_ADMIN_TOKEN:adminToken,
    WHATSAPP_TUNNEL_URL:'https://test.example',WHATSAPP_API_TOKEN:apiToken});
  const original=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{
    assert.equal(new URL(url).origin,'https://test.example');
    assert.equal(options.redirect,'error');
    return original(backend+new URL(url).pathname,options);
  };
  const phone='65900000001',headers={'X-Admin-Token':adminToken};
  try {
    assert.equal((await original(backend+'/internal/status')).status,503);
    assert.equal((await request('/admin/whatsapp-connect/status')).status,401);
    assert.equal((await request('/admin/whatsapp-connect/status',{headers})).json.connected,true);
    assert.equal((await request('/admin/whatsapp-connect/test-message',{method:'POST',headers,body:{phone}})).status,200);
    assert.equal((await request('/admin/whatsapp-connect/disconnect',{method:'POST',headers,body:{}})).json.connected,false);
    const send=()=>request('/auth/whatsapp/request-code',{method:'POST',body:{phone}});
    const concurrent=await Promise.all([send(),send()]);
    assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,429]);
    assert.equal(messages.length,2);
    const code=messages[1].text.match(/\*(\d{6})\*/)[1];
    assert.equal(messages[1].phone,'55'+phone);
    const sent=concurrent.find(r=>r.status===200);
    assert.equal(sent.json.code,undefined);
    assert.equal(sent.json.demo_code,undefined);
    assert.equal(sent.text.includes(apiToken),false);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM usuarios').get().n,0);
    const verify=()=>request('/auth/whatsapp/verify-code',{method:'POST',body:{phone,code}});
    const login=await verify();
    assert.equal(login.status,200);assert.ok(login.json.deletion_code);
    assert.equal((await verify()).status,400);
    const auth={Authorization:'Bearer '+login.json.level_token};
    const save=p=>request('/api/progresso',{method:'POST',headers:auth,body:{phone:p,activity_code:'pix-key',event:'complete'}});
    assert.equal((await save('65900000002')).status,403);
    assert.equal((await save(phone)).status,200);
    assert.equal((await request('/api/progresso',{headers:auth})).json.atividades[0].atividade_codigo,'pix-key');
    const del=await request('/api/privacidade/excluir',{method:'POST',body:{phone,deletion_code:login.json.deletion_code,confirm:true,confirm_again:true}});
    assert.equal(del.status,200);
    assert.equal((await request('/api/progresso',{headers:auth})).status,401);
  }finally{
    globalThis.fetch=original;db.close();
    await new Promise(r=>server.close(r));
  }
});

test('Túnel com retorno HTML ou falha não ativa o código e não divulga detalhes internos',async()=>{
  const {db,d1}=createMockD1();
  const store=createD1OtpStore(d1);
  try {
    const res=await requestWhatsappOtp({phone:'65900000003',requestIp:'192.0.2.15',
      env:{WHATSAPP_TUNNEL_URL:'https://test.example',WHATSAPP_API_TOKEN:'test-key'},store,
      fetchImpl:async()=>new Response('<html>Offline</html>',{status:200})});
    assert.equal(res.status,503);
    assert.equal(await store.getLatestActive('5565900000003'),null);
    assert.equal(res.body.detail,undefined);
  }finally{db.close();}
});
