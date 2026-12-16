import { validHttpsOrigin } from './whatsappService.js';

const OTP_TTL_SECONDS = 300;
const RATE_LIMIT_WINDOW_SECONDS = 600;
const RATE_LIMIT_MAX_REQUESTS = 3;
const MAX_VERIFY_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const JWT_TTL_SECONDS = 90 * 86400;
const OTP_TUNNEL_TIMEOUT_MS = 8000;

const initializedDbs = new WeakMap();

export function normalizeBrazilianPhone(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  let normalized = digits;

  if (digits.length === 10 || digits.length === 11) {
    normalized = `55${digits}`;
  } else if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    normalized = digits;
  } else {
    return null;
  }

  const ddd = Number(normalized.slice(2, 4));
  if (ddd < 11 || ddd > 99) return null;

  return normalized;
}

export function toLocalBrazilianPhone(normalizedPhone) {
  const normalized = normalizeBrazilianPhone(normalizedPhone);
  if (!normalized) return null;
  return normalized.slice(2);
}

export function generateSecureOtpCode() {
  const max = 1000000;
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  let value;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return String(value % max).padStart(6, '0');
}

export async function hashOtpCode(phone, code, pepper = '') {
  const input = `${String(pepper || '')}:${String(phone)}:${String(code)}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function constantTimeEqual(a, b) {
  const left = new TextEncoder().encode(String(a ?? ''));
  const right = new TextEncoder().encode(String(b ?? ''));
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left[i] ^ right[i];
  }
  return diff === 0;
}

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function issueJwtToken(env, user, nowSeconds = Math.floor(Date.now() / 1000)) {
  const secret = String(env?.AUTH_JWT_SECRET || '').trim();
  if (!secret) return undefined;

  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        sub: String(user.id),
        phone: user.numero,
        name: user.nome,
      ...(user.deletionCode ? { deletion_code: user.deletionCode } : {}),
        iat: nowSeconds,
        exp: nowSeconds + JWT_TTL_SECONDS
      })
    )
  );
  const signingInput = `${header}.${payload}`;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}

export function createD1OtpStore(db) {
  async function ensureReady() {
    if (!initializedDbs.has(db)) {
      const setupTask = (async () => {
        const statements = [
          `CREATE TABLE IF NOT EXISTS otp_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT NOT NULL,
            code_hash TEXT NOT NULL,
            expires_at INTEGER NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1)),
            request_ip TEXT,
            created_at INTEGER NOT NULL
          )`,
          'CREATE INDEX IF NOT EXISTS idx_otp_codes_phone_created ON otp_codes(phone, created_at DESC)',
          'CREATE INDEX IF NOT EXISTS idx_otp_codes_ip_created ON otp_codes(request_ip, created_at DESC)'
        ];
        for (const sql of statements) {
          await db.prepare(sql).bind().run();
        }
      })().catch((error) => {
        initializedDbs.delete(db);
        throw error;
      });
      initializedDbs.set(db, setupTask);
    }
    await initializedDbs.get(db);
  }

  return {
    ensureReady,

    async getRateStats({ phone, requestIp, since }) {
      const phoneStats = await db
        .prepare(
          'SELECT COUNT(*) AS total, MIN(created_at) AS oldest FROM otp_codes WHERE phone = ? AND created_at > ?'
        )
        .bind(phone, since)
        .first();

      let ipStats = { total: 0, oldest: null };
      if (requestIp) {
        ipStats =
          (await db
            .prepare(
              'SELECT COUNT(*) AS total, MIN(created_at) AS oldest FROM otp_codes WHERE request_ip = ? AND created_at > ?'
            )
            .bind(requestIp, since)
            .first()) || ipStats;
      }

      return {
        phoneCount: Number(phoneStats?.total || 0),
        phoneOldest: phoneStats?.oldest ? Number(phoneStats.oldest) : null,
        ipCount: Number(ipStats?.total || 0),
        ipOldest: ipStats?.oldest ? Number(ipStats.oldest) : null
      };
    },

    async reserveOtp({phone,codeHash,expiresAt,requestIp,createdAt}) {
      // Uma única instrução condiciona a reserva, inclusive entre Workers concorrentes.
      const since = createdAt - RATE_LIMIT_WINDOW_SECONDS;
      await db.prepare('DELETE FROM otp_codes WHERE created_at <= ?').bind(since).run();
      const row = await db.prepare(`INSERT INTO otp_codes(phone,code_hash,expires_at,request_ip,created_at)
        SELECT ?,?,?,?,?
        WHERE NOT EXISTS (SELECT 1 FROM otp_codes WHERE phone=? AND created_at>?)
          AND (SELECT COUNT(*) FROM otp_codes WHERE phone=? AND created_at>?) < ?
          AND (? IS NULL OR (SELECT COUNT(*) FROM otp_codes WHERE request_ip=? AND created_at>?) < ?)
        RETURNING id`).bind(phone,codeHash,expiresAt,requestIp,createdAt,phone,createdAt-RESEND_COOLDOWN_SECONDS,
          phone,since,RATE_LIMIT_MAX_REQUESTS,requestIp,requestIp,since,RATE_LIMIT_MAX_REQUESTS).first();
      if (!row) return null;
      await db.prepare('UPDATE otp_codes SET used=1 WHERE phone=? AND id<? AND used=0').bind(phone,row.id).run();
      return row.id;
    },

    async invalidateActiveForPhone(phone) {
      await db
        .prepare('UPDATE otp_codes SET used = 1 WHERE phone = ? AND used = 0')
        .bind(phone)
        .run();
    },

    async createOtp({ phone, codeHash, expiresAt, requestIp, createdAt }) {
      const result = await db
        .prepare(
          'INSERT INTO otp_codes (phone, code_hash, expires_at, attempts, used, request_ip, created_at) VALUES (?, ?, ?, 0, 0, ?, ?)'
        )
        .bind(phone, codeHash, expiresAt, requestIp || null, createdAt)
        .run();
      const inserted = await db
        .prepare('SELECT id FROM otp_codes WHERE phone = ? AND created_at = ? ORDER BY id DESC LIMIT 1')
        .bind(phone, createdAt)
        .first();
      return Number(result?.meta?.last_row_id || inserted?.id || 0);
    },

    async markUsed(id) {
      await db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').bind(id).run();
    },

    async getLatestActive(phone) {
      return db
        .prepare(
          'SELECT id, phone, code_hash, expires_at, attempts, used, created_at FROM otp_codes WHERE phone = ? AND used = 0 ORDER BY id DESC LIMIT 1'
        )
        .bind(phone)
        .first();
    },

    async incrementAttempts(id, { markUsed = false } = {}) {
      await db
        .prepare('UPDATE otp_codes SET attempts = attempts + 1, used = CASE WHEN ? = 1 OR attempts + 1 >= 5 THEN 1 ELSE used END WHERE id = ? AND used = 0 AND attempts < 5')
        .bind(markUsed ? 1 : 0, id)
        .run();
    },

    async consumeOtp(id, now) {
      const result = await db
        .prepare(
          'UPDATE otp_codes SET used = 1 WHERE id = ? AND used = 0 AND expires_at > ? AND attempts < ?'
        )
        .bind(id, now, MAX_VERIFY_ATTEMPTS)
        .run();
      return Number(result?.meta?.changes || 0) === 1;
    }
  };
}

export function createMemoryOtpStore() {
  const rows = [];
  let nextId = 1;

  return {
    async ensureReady() {},

    async getRateStats({ phone, requestIp, since }) {
      const phoneRows = rows.filter((r) => r.phone === phone && r.created_at > since);
      const ipRows = requestIp ? rows.filter((r) => r.request_ip === requestIp && r.created_at > since) : [];
      return {
        phoneCount: phoneRows.length,
        phoneOldest: phoneRows.length ? Math.min(...phoneRows.map((r) => r.created_at)) : null,
        ipCount: ipRows.length,
        ipOldest: ipRows.length ? Math.min(...ipRows.map((r) => r.created_at)) : null
      };
    },

    async invalidateActiveForPhone(phone) {
      for (const row of rows) {
        if (row.phone === phone && row.used === 0) {
          row.used = 1;
        }
      }
    },

    async createOtp({ phone, codeHash, expiresAt, requestIp, createdAt }) {
      const id = nextId++;
      rows.push({
        id,
        phone,
        code_hash: codeHash,
        expires_at: expiresAt,
        attempts: 0,
        used: 0,
        request_ip: requestIp || null,
        created_at: createdAt
      });
      return id;
    },

    async markUsed(id) {
      const row = rows.find((r) => r.id === id);
      if (row) row.used = 1;
    },

    async getLatestActive(phone) {
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (rows[i].phone === phone && rows[i].used === 0) {
          return { ...rows[i] };
        }
      }
      return null;
    },

    async incrementAttempts(id, { markUsed = false } = {}) {
      const row = rows.find((r) => r.id === id);
      if (!row) return;
      row.attempts += 1;
      if (markUsed) row.used = 1;
    },

    async consumeOtp(id, now) {
      const row = rows.find((r) => r.id === id);
      if (!row || row.used !== 0 || row.expires_at <= now || row.attempts >= MAX_VERIFY_ATTEMPTS) {
        return false;
      }
      row.used = 1;
      return true;
    }
  };
}

export function createMemoryUserStore() {
  const users = [];
  let nextId = 1;

  return async function findOrCreateUser({ normalizedPhone, localPhone, name }) {
    let user = users.find((u) => u.numero === normalizedPhone || u.numero === localPhone);
    if (!user) {
      user = {
        id: nextId++,
        nome: name || 'Participante',
        numero: normalizedPhone
      };
      users.push(user);
    }
    return { ...user };
  };
}

export async function sendOtpViaTunnel({ phone, code, env = {}, fetchImpl = fetch }) {
  const tunnelUrl = String(env?.WHATSAPP_TUNNEL_URL || '').trim().replace(/\/+$/, '');
  const apiToken = String(env?.WHATSAPP_API_TOKEN || '').trim();

  if (!validHttpsOrigin(tunnelUrl) || !apiToken || apiToken.startsWith('troque-por-')) {
    return {
      delivered: false,
      delivery: 'whatsapp_tunnel'
    };
  }

  try {
    const response = await fetchImpl(`${tunnelUrl}/send-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`
      },
      body: JSON.stringify({ phone, code }),
      redirect: 'error',
      signal: AbortSignal.timeout(OTP_TUNNEL_TIMEOUT_MS)
    });

    if (!response.ok || (await response.json().catch(() => null))?.ok !== true) {
      return {
        delivered: false,
        delivery: 'whatsapp_tunnel'
      };
    }

    return {
      delivered: true,
      delivery: 'whatsapp_tunnel'
    };
  } catch {
    return {
      delivered: false,
      delivery: 'whatsapp_tunnel'
    };
  }
}

export async function requestWhatsappOtp({
  phone,
  requestIp,
  env = {},
  whatsappService,
  store,
  fetchImpl = fetch,
  nowSeconds = () => Math.floor(Date.now() / 1000)
}) {
  const normalizedPhone = normalizeBrazilianPhone(phone);
  if (!normalizedPhone) {
    return {
      status: 400,
      body: { ok: false, message: 'Digite um número de celular válido com DDD.' }
    };
  }

  await store.ensureReady();

  const now = nowSeconds();
  const since = now - RATE_LIMIT_WINDOW_SECONDS;
  const cleanIp = String(requestIp || '').trim().slice(0, 90) || null;
  const stats = await store.getRateStats({
    phone: normalizedPhone,
    requestIp: cleanIp,
    since
  });

  if (
    stats.phoneCount >= RATE_LIMIT_MAX_REQUESTS ||
    (cleanIp && stats.ipCount >= RATE_LIMIT_MAX_REQUESTS)
  ) {
    const oldestCandidates = [
      stats.phoneCount >= RATE_LIMIT_MAX_REQUESTS ? stats.phoneOldest : null,
      cleanIp && stats.ipCount >= RATE_LIMIT_MAX_REQUESTS ? stats.ipOldest : null
    ].filter((value) => Number.isFinite(value));
    const oldest = oldestCandidates.length ? Math.max(...oldestCandidates) : now;
    const retryAfter = Math.max(1, oldest + RATE_LIMIT_WINDOW_SECONDS - now);
    return {
      status: 429,
      body: {
        ok: false,
        message: 'Você solicitou muitos códigos recentemente. Aguarde alguns minutos para tentar novamente.',
        retry_after_seconds: retryAfter
      }
    };
  }


  const code = generateSecureOtpCode();
  const codeHash = await hashOtpCode(normalizedPhone, code, env.OTP_HASH_PEPPER || env.WHATSAPP_API_TOKEN || env.WHATSAPP_GATEWAY_TOKEN || env.EVOLUTION_API_KEY);
  const expiresAt = now + OTP_TTL_SECONDS;

  if (!store.reserveOtp) await store.invalidateActiveForPhone(normalizedPhone);
  const otpId = await (store.reserveOtp || store.createOtp)({
    phone: normalizedPhone,
    codeHash,
    expiresAt,
    requestIp: cleanIp,
    createdAt: now
  });

  if (!otpId) {
    return {status:429,body:{ok:false,retry_after_seconds:RESEND_COOLDOWN_SECONDS,
      message:'Aguarde um minuto para pedir outro código. Se já recebeu um código, use o mais recente.'}};
  }
  const hasTunnelUrl = Boolean(String(env?.WHATSAPP_TUNNEL_URL || '').trim());
  const deliveryResult = hasTunnelUrl
    ? await sendOtpViaTunnel({ phone: normalizedPhone, code, env, fetchImpl })
    : await whatsappService.sendOtpCode({
        phone: normalizedPhone,
        code,
        expiresInMinutes: Math.round(OTP_TTL_SECONDS / 60)
      });

  if (!deliveryResult.delivered) {
    await store.markUsed(otpId);
    return {
      status: 503,
      body: hasTunnelUrl
        ? {
            ok: false,
            message: 'Não foi possível enviar o código pelo WhatsApp agora. Tente novamente em instantes.'
          }
        : {
            ok: false,
            message: 'Não foi possível enviar o código pelo WhatsApp. Tente de novo mais tarde ou pratique como convidado.'
          }
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      phone: normalizedPhone,
      expires_in_seconds: OTP_TTL_SECONDS,
      resend_cooldown_seconds: RESEND_COOLDOWN_SECONDS,
      delivery: deliveryResult.delivery,
      message: 'Enviamos um código de 6 dígitos para o seu WhatsApp.'
    }
  };
}

export async function verifyWhatsappOtp({
  phone,
  code,
  name,
  env = {},
  store,
  findOrCreateUser,
  issueSession,
  nowSeconds = () => Math.floor(Date.now() / 1000)
}) {
  const normalizedPhone = normalizeBrazilianPhone(phone);
  if (!normalizedPhone) {
    return {
      status: 400,
      body: { ok: false, message: 'Digite um número de celular válido com DDD.' }
    };
  }

  const cleanCode = String(code ?? '').replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return {
      status: 400,
      body: { ok: false, message: 'Digite os 6 dígitos do código recebido no WhatsApp.' }
    };
  }

  await store.ensureReady();

  const record = await store.getLatestActive(normalizedPhone);
  if (!record) {
    return {
      status: 400,
      body: { ok: false, message: 'Nenhum código ativo encontrado. Solicite um novo código.' }
    };
  }

  const now = nowSeconds();
  if (Number(record.expires_at) <= now) {
    await store.markUsed(record.id);
    return {
      status: 400,
      body: {
        ok: false,
        expired: true,
        message: 'Este código expirou após 5 minutos. Solicite um novo código.'
      }
    };
  }

  if (Number(record.attempts) >= MAX_VERIFY_ATTEMPTS) {
    await store.markUsed(record.id);
    return {
      status: 429,
      body: {
        ok: false,
        max_attempts_reached: true,
        remaining_attempts: 0,
        message: 'Você atingiu o limite de 5 tentativas incorretas. Solicite um novo código.'
      }
    };
  }

  const submittedHash = await hashOtpCode(normalizedPhone, cleanCode, env.OTP_HASH_PEPPER || env.WHATSAPP_API_TOKEN || env.WHATSAPP_GATEWAY_TOKEN || env.EVOLUTION_API_KEY);
  if (!constantTimeEqual(submittedHash, record.code_hash)) {
    const nextAttempts = Number(record.attempts) + 1;
    const limitReached = nextAttempts >= MAX_VERIFY_ATTEMPTS;
    await store.incrementAttempts(record.id, { markUsed: limitReached });

    if (limitReached) {
      return {
        status: 429,
        body: {
          ok: false,
          max_attempts_reached: true,
          remaining_attempts: 0,
          message: 'Código incorreto. Limite de 5 tentativas atingido; solicite um novo código.'
        }
      };
    }

    const remaining = MAX_VERIFY_ATTEMPTS - nextAttempts;
    return {
      status: 400,
      body: {
        ok: false,
        remaining_attempts: remaining,
        message: `Código incorreto. Você ainda tem ${remaining} tentativa${remaining > 1 ? 's' : ''}.`
      }
    };
  }

  const consumed = await store.consumeOtp(record.id, now);
  if (!consumed) {
    return {
      status: 409,
      body: { ok: false, message: 'Este código já foi utilizado ou expirou. Solicite um novo.' }
    };
  }

  const cleanName = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80) || 'Participante';
  const localPhone = toLocalBrazilianPhone(normalizedPhone);
  const user = await findOrCreateUser({
    normalizedPhone,
    localPhone,
    name: cleanName
  });

  const levelToken = issueSession ? await issueSession(user.id) : undefined;
  const accessToken = await issueJwtToken(env, user, now);

  return {
    status: 200,
    body: {
      ok: true,
      name: user.nome,
      ...(user.deletionCode ? { deletion_code: user.deletionCode } : {}),
      phone: user.numero || normalizedPhone,
      normalized_phone: normalizedPhone,
      level_token: levelToken,
      ...(accessToken ? { access_token: accessToken, token_type: 'Bearer' } : {}),
      message: 'Código confirmado! Acesso liberado.'
    }
  };
}
