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
    const req = new Request(`http://127.0.0.1:8787${path}`, {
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
    assert.equal((await requestWhatsappOtp({phone:'65999992222',requestIp:'10.0.0.1',env:{},whatsappService,store,nowSeconds:()=>now+30})).status,429);
    now += 61;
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
    assert.match(ver1.json.deletion_code,/^[a-f0-9]{32}$/);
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

    const progressRes = await request('/api/progresso?phone=5565999994444');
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
      new Request('http://127.0.0.1:8787/auth/whatsapp/request-code', {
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
      new Request('http://127.0.0.1:8787/auth/whatsapp/verify-code', {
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
    assert.match(first.values.WHATSAPP_GATEWAY_TOKEN, /^[a-f0-9]{64}$/);
    assert.match(first.values.OTP_HASH_PEPPER, /^[a-f0-9]{64}$/);
    assert.match(first.values.WHATSAPP_ADMIN_TOKEN, /^educa-[a-f0-9]{64}$/);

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

test('produção recusa fallback e console mesmo com flag indevida',async()=>{
 const logs=[];const service=createWhatsappService({NODE_ENV:'production',OTP_DEV_FALLBACK:'true',WHATSAPP_PROVIDER:'console'},{logger:{info:(...args)=>logs.push(args),warn:(...args)=>logs.push(args)}});
 const res=await service.sendOtpCode({phone:'5565999990000',code:'123456'});assert.equal(res.delivered,false);assert.equal(logs.length,0);
});
test('gateway não configurado não expõe status, QR ou envio',async()=>{
 const server=createGatewayServer({manager:{getStatus(){assert.fail('acesso indevido');}},gatewayToken:'',adminToken:''});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{const res=await fetch('http://127.0.0.1:'+server.address().port+'/internal/status');assert.equal(res.status,503);}finally{await new Promise(resolve=>server.close(resolve));}
});
test('Worker público sem segredos não aceita OTP de console nem login demonstrativo',async()=>{
 const {db,env}=createWorkerClient();try{
 const req=(path,body)=>new Request('https://educa.example'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await worker.fetch(req('/auth/whatsapp/request-code',{phone:'65999990000'}),env)).status,503);
 assert.equal((await worker.fetch(req('/api/login/codigo',{phone:'65999990000'}),env)).status,403);
 }finally{db.close();}
});

test('Worker público com gateway de teste: cookie, conta antiga, isolamento, reenvio e exclusão por finalidade',async t=>{
  const random=()=>crypto.randomBytes(32).toString('hex');
  const admin=random(), gateway=random(), pepper=random();
  const {db,env}=createWorkerClient({NODE_ENV:'production',WHATSAPP_PROVIDER:'baileys',
    WHATSAPP_ADMIN_TOKEN:admin,WHATSAPP_GATEWAY_TOKEN:gateway,WHATSAPP_GATEWAY_URL:'https://gateway.example',
    OTP_HASH_PEPPER:pepper});
  t.after(()=>db.close());
  const sent=new Map();
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.Authorization,'Bearer '+gateway);
    if(url.endsWith('/send')){
      const {phone,message}=JSON.parse(init.body);
      sent.set(phone.slice(2),message.match(/\*(\d{6})\*/)?.[1]);
    }
    return Response.json({ok:true,connected:false,token:gateway,debug:pepper,lastError:admin});
  });
  const a='65900000001', b='65900000002';
  db.prepare('INSERT INTO usuarios(nome,numero) VALUES(?,?)').run('Antiga',b);
  async function call(path,body,cookie='',method=body?'POST':'GET',headers={}){
    const req=new Request('https://educa.example'+path,{method,headers:{cookie,'CF-Connecting-IP':body?.phone===b?'192.0.2.2':'192.0.2.1',
      'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
    const res=await worker.fetch(req,env);
    const raw=await res.text();
    assert.ok(![gateway,admin,pepper].some(value=>raw.includes(value)));
    const data=JSON.parse(raw);
    for(const key of ['level_token','access_token','deletion_code','demo_code','code'])assert.equal(data[key],undefined);
    return {status:res.status,data,cookie:res.headers.get('set-cookie')};
  }
  const request=(phone,purpose,cookie='')=>call('/auth/whatsapp/request-code',{phone,purpose},cookie);
  const verify=phone=>call('/auth/whatsapp/verify-code',{phone,code:sent.get(phone)});
  const age=()=>db.exec('UPDATE otp_codes SET created_at=created_at-65');
  const erase=(phone,cookie='',confirm_again=true)=>call('/api/privacidade/excluir',{phone,code:sent.get(phone),confirm:true,confirm_again},cookie);
  const panel='/admin/whatsapp-connect/status';
  assert.equal((await call(panel)).status,401);
  const authorized=()=>call(panel,null,'','GET',{'X-Admin-Token':admin});
  assert.equal((await authorized()).status,200);
  assert.equal((await call('/api/progresso?phone='+a)).status,401);
  assert.equal((await request(a)).status,200);
  assert.equal((await request(a)).status,429);
  assert.equal((await erase(a)).status,401);
  assert.equal((await request(a,'delete')).status,401);
  assert.equal((await call('/auth/whatsapp/session')).status,401);
  const first=await verify(a);
  assert.equal(first.status,200);
  assert.match(first.cookie,/HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await verify(a)).status,400);
  const cookie=first.cookie.split(';')[0];
  assert.equal((await call('/auth/whatsapp/session',null,cookie)).data.phone,a);
  assert.equal((await request(b)).status,200);
  const legacy=await verify(b);
  assert.equal(legacy.data.name,'Antiga');
  const other=legacy.cookie.split(';')[0];
  const event={phone:a,activity_code:'pix-key',event:'complete'};
  assert.equal((await call('/api/progresso',event,other)).status,403);
  assert.equal((await call('/api/progresso',event,cookie)).status,200);
  const prefs={phone:a,tamanho_fonte:'extra_grande',alto_contraste:true,narracao_automatica:true};
  assert.equal((await call('/api/perfil-acessibilidade',prefs,other,'PATCH')).status,403);
  assert.equal((await call('/api/perfil-acessibilidade',prefs,cookie,'PATCH')).status,200);
  assert.equal((await call('/api/perfil-acessibilidade?phone='+a,null,other)).status,403);
  age();
  await request(a);
  const again=(await verify(a)).cookie.split(';')[0];
  assert.equal((await call('/api/progresso',null,again)).data.atividades[0].concluido,1);
  assert.equal((await call('/api/perfil-acessibilidade',null,again)).data.perfil.alto_contraste,1);
  assert.equal((await call('/api/modo-livre/nivel',{eventId:'demo-ficticio-123',outcome:'safe'},again)).data.xp,20);
  age();
  assert.equal((await request(a,'delete',other)).status,403);
  assert.equal((await request(a,'delete',again)).status,200);
  assert.equal((await verify(a)).status,400);
  assert.equal((await erase(a)).status,401);
  assert.equal((await erase(a,other)).status,403);
  assert.equal((await erase(a,again,false)).status,400);
  assert.equal((await erase(a,again)).status,200);
  assert.equal((await erase(a,again)).status,401);
  assert.equal((await call('/auth/whatsapp/session',null,again)).status,401);
  for(const c of [cookie,again])assert.equal((await call('/api/progresso',null,c)).status,401);
  for(const table of ['progresso','modo_livre_xp','modo_livre_xp_events','perfil_acessibilidade'])assert.equal(db.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
  assert.equal((await call('/api/progresso',null,other)).status,200);
  assert.equal(db.prepare('SELECT numero FROM usuarios').get().numero,b);
  assert.equal((await request(b,'delete',other)).status,200);
  assert.equal((await erase(b,other)).status,200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM usuarios').get().n,0);
  delete env.WHATSAPP_GATEWAY_URL;
  assert.equal((await authorized()).data.configured,false);
});

test('Gateway preserva chaves Signal cifradas após fechar e rejeita chave errada',async()=>{
  const {openSecureState}=await import('../services/whatsappService/secureState.js');
  const dir=mkdtempSync(join(tmpdir(),'educa-session-')), file=join(dir,'session.sqlite');
  const key=crypto.randomBytes(32).toString('hex');
  try {
    const session=openSecureState(file,key);
    session.state.creds.me={id:'usuario-ficticio'};
    await session.saveCreds();
    await session.state.keys.set({session:{amostra:Buffer.from('material-ficticio')}});
    session.close();
    const saved=readFileSync(file);
    assert.ok(!saved.includes('usuario-ficticio') && !saved.includes('material-ficticio'));
    assert.throws(()=>openSecureState(file,crypto.randomBytes(32).toString('hex')));
    const resumed=openSecureState(file,key);
    assert.equal(resumed.state.creds.me.id,'usuario-ficticio');
    assert.equal((await resumed.state.keys.get('session',['amostra'])).amostra.toString(),'material-ficticio');
    resumed.close();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('Reconectar mantém a sessão e descarta eventos de um socket antigo',async()=>{
  const {BaileysManager}=await import('../services/whatsappService/baileysManager.js');
  const {EventEmitter}=await import('node:events');
  const dir=mkdtempSync(join(tmpdir(),'educa-reconnect-'));
  const sockets=[];
  const manager=new BaileysManager({sessionDir:dir,sessionKey:crypto.randomBytes(32).toString('hex'),
    socketFactory:({auth})=>{
      const socket={auth,ev:new EventEmitter(),end(){},user:{id:'5565000000000:1@s.whatsapp.net'}};
      sockets.push(socket);return socket;
    }});
  try {
    await manager.connect();
    sockets[0].ev.emit('connection.update',{connection:'open'});
    assert.ok(manager.getStatus().connected);
    sockets[0].ev.emit('connection.update',{connection:'close'});
    assert.ok(manager.reconnectTimer);
    await manager.reconnect();
    assert.equal(sockets[0].auth.creds.registrationId,sockets[1].auth.creds.registrationId);
    sockets[0].ev.emit('connection.update',{connection:'open'});
    assert.equal(manager.getStatus().connected,false);
    sockets[1].ev.emit('connection.update',{connection:'open'});
    assert.ok(manager.getStatus().connected);
  }finally{clearTimeout(manager.reconnectTimer);manager.storage?.close();rmSync(dir,{recursive:true,force:true});}
});
