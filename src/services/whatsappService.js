export function isDevEnvironment(env = {}) {
  const nodeEnv = String(env.NODE_ENV || '').toLowerCase();
  const appEnv = String(env.APP_ENV || '').toLowerCase();
  if (nodeEnv === 'production' || appEnv === 'production') return false;
  return nodeEnv === 'development' || appEnv === 'development';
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

  async function sendViaBaileys(phone, message) {
    const response = await fetchImpl(`${gatewayUrl}/internal/send`, {
      method: 'POST',
      headers: buildGatewayHeaders(gatewayToken, true),
      body: JSON.stringify({ phone, message }),
      redirect: 'error',
      signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok !== true) {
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
        redirect: 'error',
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
      if (!devMode) throw new Error('Provedor de console indisponível em produção.');
      logger.info(`[WhatsApp Console] Para ${phone}: ${text}`);
      return { delivered: true, delivery: 'console' };
    }
    if (provider === 'evolution') {
      return sendViaEvolution(phone, text);
    }
    return sendViaBaileys(phone, text);
  }

  async function sendOtpCode({ phone, code, purpose, expiresInMinutes = 5 }) {
    const text =
      `Educa+ Digital: seu código para ${purpose === 'delete' ? 'EXCLUIR DEFINITIVAMENTE sua conta' : 'entrar'} é *${code}*. ` +
      `Ele expira em ${expiresInMinutes} minutos. Por segurança, nunca compartilhe este código.`;

    if (devMode && (devFallbackEnabled || provider === 'console')) {
      logger.info(`[WhatsApp OTP][DEV] Código para ${phone}: ${code} (expira em ${expiresInMinutes} min)`);
    }

    if (provider === 'console') {
      if(!devMode)return {delivered:false,delivery:'console',error:'Provedor indisponível em produção.'};
      return { delivered: true, delivery: 'console' };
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
          redirect: 'error',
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
      const response = await fetchImpl(`${gatewayUrl}/internal/status`, {
        method: 'GET',
        headers: buildGatewayHeaders(gatewayToken, false),
        redirect: 'error',
      signal: AbortSignal.timeout(8000)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          ok: false,
          provider: 'baileys',
          status: 'desconectado',
          connected: false,
          phone: null,
          qrDataUrl: null,
          lastError: `Gateway retornou HTTP ${response.status}.`
        };
      }
      return publicStatus(payload);
    } catch (error) {
      return {
        ok: false,
        provider: 'baileys',
        status: 'desconectado',
        connected: false,
        phone: null,
        qrDataUrl: null,
        lastError: 'Gateway indisponível. Confira a conexão HTTPS e o serviço na nuvem.'
      };
    }
  }

  function publicStatus(payload) {
    const connected = payload.connected === true;
    return {ok:payload.ok === true, provider:'baileys', connected,
      status:connected ? 'conectado' : (['conectando','aguardando_qr'].includes(payload.status) ? payload.status : 'desconectado'),
      phone:connected && /^\d{8,15}$/.test(payload.phone) ? payload.phone : null,
      qrDataUrl:!connected && /^data:image\/png;base64,[A-Za-z0-9+/=]{1,100000}$/.test(payload.qrDataUrl) ? payload.qrDataUrl : null,
      lastError:payload.lastError ? 'Conexão interrompida. Confira a sessão ou reconecte o dispositivo.' : null};
  }
  async function disconnectSession(reconnect = false) {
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
          redirect: 'error',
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

    const response = await fetchImpl(`${gatewayUrl}/internal/${reconnect ? 'reconnect' : 'disconnect'}`, {
      method: 'POST',
      headers: buildGatewayHeaders(gatewayToken, true),
      body: '{}',
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.message || `Falha ao reiniciar sessão Baileys (HTTP ${response.status}).`);
    }
    return publicStatus(payload);
  }

  async function sendTestMessage(phone) {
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
