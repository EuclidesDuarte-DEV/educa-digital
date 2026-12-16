export function isDevEnvironment(env = {}) {
  const nodeEnv = String(env.NODE_ENV || '').toLowerCase();
  const appEnv = String(env.APP_ENV || '').toLowerCase();
  return ![nodeEnv,appEnv].includes('production') && [nodeEnv,appEnv].some(value => value === 'development' || value === 'test');
}

export function validHttpsOrigin(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password &&
      parsed.pathname === '/' && !parsed.search && !parsed.hash;
  } catch { return false; }
}

function buildGatewayHeaders(token, hasBody = false) {
  const headers = {};
  if (hasBody) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function createWhatsappService(env = {}, { fetchImpl = fetch, logger = console } = {}) {
  const provider = String(env.WHATSAPP_PROVIDER || 'baileys').toLowerCase();
  const gatewayUrl = String(env.WHATSAPP_GATEWAY_URL || 'http://127.0.0.1:3030').replace(/\/+$/, '');
  const gatewayToken = String(env.WHATSAPP_GATEWAY_TOKEN || '');
  const evolutionUrl = String(env.EVOLUTION_API_URL || '').replace(/\/+$/, '');
  const evolutionKey = String(env.EVOLUTION_API_KEY || '');
  const evolutionInstance = String(env.EVOLUTION_INSTANCE || 'educa-digital');
  const devMode = isDevEnvironment(env);
  const devFallbackEnabled = devMode && env.OTP_DEV_FALLBACK === 'true';
  const tunnel = String(env.WHATSAPP_TUNNEL_URL || '').trim().replace(/\/+$/, '');
  const remoteAdmin = Boolean(tunnel && !gatewayToken);
  const adminBase = tunnel || gatewayUrl;
  const adminHeader = remoteAdmin ? String(env.WHATSAPP_ADMIN_TOKEN || '') : gatewayToken;

  async function gatewayAdmin(path, body) {
    if (!adminHeader || adminHeader.startsWith('troque-por-') || (!devMode && !validHttpsOrigin(adminBase))) {
      throw new Error('Verifique a configuração do gateway do WhatsApp.');
    }
    const prefix = remoteAdmin ? '/admin/whatsapp-connect' : '/internal';
    const result = await fetchImpl(adminBase + prefix + path, {
      method: body ? 'POST' : 'GET',
      headers: buildGatewayHeaders(adminHeader, Boolean(body)),
      ...(body ? {body: JSON.stringify(body)} : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(12000)
    });
    const payload = await result.json().catch(() => null);
    if (!result.ok || payload?.ok !== true) throw new Error('Confira a conexão do serviço e as credenciais do gateway.');
    return payload;
  }

  async function sendViaBaileys(phone, message) {
    const response = await fetchImpl(`${gatewayUrl}/internal/send`, {
      method: 'POST', redirect: 'error',
      headers: buildGatewayHeaders(gatewayToken, true),
      body: JSON.stringify({ phone, message }),
      signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.ok !== true) {
      throw new Error(payload.message || `Falha no gateway Baileys (HTTP ${response.status}).`);
    }
    return { delivered: true, delivery: 'baileys', providerResponse: payload };
  }

  async function sendViaEvolution(phone, message) {
    if (!evolutionUrl || !evolutionKey) {
      throw new Error('EVOLUTION_API_URL ou EVOLUTION_API_KEY não configurados.');
    }
    const response = await fetchImpl(
      `${evolutionUrl}/message/sendText/${encodeURIComponent(evolutionInstance)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: evolutionKey
        },
        body: JSON.stringify({ number: phone, text: message }),
        signal: AbortSignal.timeout(12000)
      }
    );
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.message || `Falha na Evolution API (HTTP ${response.status}).`);
    }
    return { delivered: true, delivery: 'evolution', providerResponse: payload };
  }

  async function sendMessage({ phone, text }) {
    if (provider === 'console') {
      if (!devFallbackEnabled) throw new Error('Console desativado.');
      logger.info(`[WhatsApp Console] Para ${phone}: ${text}`);
      return { delivered: true, delivery: 'console' };
    }
    if (provider === 'evolution') {
      return sendViaEvolution(phone, text);
    }
    return sendViaBaileys(phone, text);
  }

  async function sendOtpCode({ phone, code, expiresInMinutes = 5 }) {
    const text =
      `Educa+ Digital: seu código de acesso é *${code}*. ` +
      `Ele expira em ${expiresInMinutes} minutos. Por segurança, nunca compartilhe este código.`;

    if (devFallbackEnabled) {
      logger.info(`[WhatsApp OTP][DEV] Código para ${phone}: ${code} (expira em ${expiresInMinutes} min)`);
    }

    if (provider === 'console') {
      return { delivered: devFallbackEnabled, delivery: 'console' };
    }

    try {
      return await sendMessage({ phone, text });
    } catch (error) {
      if (devFallbackEnabled) {
        logger.warn(
          `[WhatsApp OTP][DEV FALLBACK] Não foi possível enviar via ${provider} (${error.message}). ` +
          `Use o código impresso acima no console do servidor.`
        );
        return {
          delivered: true,
          delivery: 'console_fallback',
          warning: error.message
        };
      }
      return {
        delivered: false,
        delivery: provider,
        error: error.message
      };
    }
  }

  async function getConnectionStatus() {
    if (provider === 'console' && !devFallbackEnabled) return {ok:false,connected:false,status:'desconectado'};
    if (provider === 'console') {
      return {
        ok: true,
        provider: 'console',
        status: 'conectado',
        connected: true,
        phone: null,
        qrDataUrl: null,
        lastError: null
      };
    }

    if (provider === 'evolution') {
      if (!evolutionUrl || !evolutionKey) {
        return {
          ok: false,
          provider: 'evolution',
          status: 'desconectado',
          connected: false,
          phone: null,
          qrDataUrl: null,
          lastError: 'EVOLUTION_API_URL ou EVOLUTION_API_KEY não configurados.'
        };
      }
      const response = await fetchImpl(
        `${evolutionUrl}/instance/connectionState/${encodeURIComponent(evolutionInstance)}`,
        {
          method: 'GET',
          headers: { apikey: evolutionKey },
          signal: AbortSignal.timeout(10000)
        }
      );
      const payload = await response.json().catch(() => ({}));
      const state = payload?.instance?.state || payload?.state || 'close';
      const connected = state === 'open';
      return {
        ok: response.ok,
        provider: 'evolution',
        status: connected ? 'conectado' : 'desconectado',
        connected,
        phone: null,
        qrDataUrl: null,
        lastError: response.ok ? null : (payload.message || 'Falha ao consultar Evolution API.')
      };
    }

    try {
      const status = await gatewayAdmin('/status');
      return { ...status, provider: 'baileys' };
    } catch {
      return { ok:false,provider:'baileys',status:'desconectado',connected:false,phone:null,qrDataUrl:null,
        lastError:'Não foi possível consultar o gateway. Confira o túnel, o serviço e as credenciais do painel.' };
    }
  }

  async function disconnectSession() {
    if (provider === 'console') {
      return {
        ok: true,
        provider: 'console',
        status: 'desconectado',
        connected: false,
        phone: null,
        qrDataUrl: null
      };
    }

    if (provider === 'evolution') {
      if (!evolutionUrl || !evolutionKey) {
        throw new Error('EVOLUTION_API_URL ou EVOLUTION_API_KEY não configurados.');
      }
      const response = await fetchImpl(
        `${evolutionUrl}/instance/logout/${encodeURIComponent(evolutionInstance)}`,
        {
          method: 'DELETE',
          headers: { apikey: evolutionKey },
          signal: AbortSignal.timeout(12000)
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || `Falha ao desconectar Evolution API (HTTP ${response.status}).`);
      }
      return {
        ok: true,
        provider: 'evolution',
        status: 'desconectado',
        connected: false,
        phone: null,
        qrDataUrl: null
      };
    }

    return { ...await gatewayAdmin('/disconnect', {}), provider:'baileys' };
  }

  async function sendTestMessage(phone) {
    if (tunnel && provider === 'baileys') {
      const message = 'Educa+ Digital: teste de conexão realizado com sucesso!';
      return remoteAdmin ? gatewayAdmin('/test-message', {phone}) : gatewayAdmin('/send', {phone, message});
    }
    return sendMessage({
      phone,
      text: 'Educa+ Digital: teste de conexão realizado com sucesso! Este número está pronto para enviar códigos de acesso.'
    });
  }

  return {
    provider,
    sendMessage,
    sendOtpCode,
    getConnectionStatus,
    disconnectSession,
    sendTestMessage
  };
}
