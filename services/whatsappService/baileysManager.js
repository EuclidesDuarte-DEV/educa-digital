import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import * as baileys from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

const makeWASocket = baileys.makeWASocket || baileys.default;
const {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} = baileys;

export class BaileysManager {
  constructor({ sessionDir = './whatsapp-session', loggerLevel = 'silent' } = {}) {
    this.sessionDir = resolve(sessionDir);
    this.logger = pino({ level: loggerLevel });
    this.sock = null;
    this.reconnectTimer = null;
    this.connectPromise = null;
    this.resetPromise = null;
    this.isResetting = false;
    this.state = {
      status: 'desconectado',
      connected: false,
      phone: null,
      qrDataUrl: null,
      qrUpdatedAt: null,
      lastError: null
    };
  }

  getStatus() {
    return { ...this.state };
  }

  async connect() {
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = this.#startSocket().finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  async #startSocket() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    mkdirSync(this.sessionDir, { recursive: true });
    this.state.status = 'conectando';
    this.state.connected = false;
    this.state.lastError = null;

    const { state, saveCreds } = await useMultiFileAuthState(this.sessionDir);
    let version;
    try {
      const versionInfo = await fetchLatestBaileysVersion();
      version = versionInfo?.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: this.logger,
      printQRInTerminal: false,
      browser: Browsers?.macOS ? Browsers.macOS('EducaDigital') : ['Educa+ Digital', 'Chrome', '1.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false
    });

    this.sock = sock;
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      if (this.sock !== sock) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          this.state.status = 'aguardando_qr';
          this.state.connected = false;
          this.state.phone = null;
          this.state.qrDataUrl = qrDataUrl;
          this.state.qrUpdatedAt = new Date().toISOString();
          this.state.lastError = null;
        } catch (error) {
          this.state.lastError = `Falha ao gerar QR Code: ${error.message}`;
        }
      }

      if (connection === 'open') {
        const rawJid = sock.user?.id || '';
        const phoneDigits = rawJid.split(':')[0].split('@')[0].replace(/\D/g, '') || null;
        this.state.status = 'conectado';
        this.state.connected = true;
        this.state.phone = phoneDigits;
        this.state.qrDataUrl = null;
        this.state.qrUpdatedAt = null;
        this.state.lastError = null;
      }

      if (connection === 'close') {
        if (this.isResetting) return;

        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason?.loggedOut;

        this.state.connected = false;
        this.state.phone = null;
        this.state.status = 'desconectado';

        if (loggedOut) {
          this.state.qrDataUrl = null;
          this.state.lastError = 'Sessão desconectada pelo celular. Gerando novo QR Code...';
          rmSync(this.sessionDir, { recursive: true, force: true });
          this.reconnectTimer = setTimeout(() => {
            void this.connect();
          }, 800);
        } else {
          this.state.lastError = 'Conexão temporariamente interrompida. Reconectando...';
          this.reconnectTimer = setTimeout(() => {
            void this.connect();
          }, 3000);
        }
      }
    });
  }

  async sendText(phone, text) {
    if (!this.state.connected || !this.sock) {
      throw new Error('WhatsApp não está conectado. Escaneie o QR Code em /admin/whatsapp-connect.');
    }

    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length < 10) {
      throw new Error('Telefone de destino inválido para envio no WhatsApp.');
    }

    let jid = `${digits}@s.whatsapp.net`;
    if (typeof this.sock.onWhatsApp === 'function') {
      try {
        const lookup = await this.sock.onWhatsApp(digits);
        const found = Array.isArray(lookup) ? lookup.find((item) => item?.exists && item?.jid) : null;
        if (found?.jid) {
          jid = found.jid;
        }
      } catch {
        /* fallback para JID padrao */
      }
    }

    await this.sock.sendMessage(jid, { text: String(text || '') });
    return { jid };
  }

  async disconnectAndReset() {
    if (this.resetPromise) return this.resetPromise;

    this.resetPromise = (async () => {
      this.isResetting = true;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }

      const currentSock = this.sock;
      this.sock = null;

      if (currentSock) {
        try {
          await currentSock.logout();
        } catch {
          /* sessao pode ja estar expirada */
        }
        try {
          currentSock.end?.(undefined);
        } catch {
          /* ignora erro ao encerrar socket */
        }
      }

      rmSync(this.sessionDir, { recursive: true, force: true });
      this.state = {
        status: 'conectando',
        connected: false,
        phone: null,
        qrDataUrl: null,
        qrUpdatedAt: null,
        lastError: null
      };

      this.isResetting = false;
      await this.connect();
      return this.getStatus();
    })().finally(() => {
      this.isResetting = false;
      this.resetPromise = null;
    });

    return this.resetPromise;
  }
}
