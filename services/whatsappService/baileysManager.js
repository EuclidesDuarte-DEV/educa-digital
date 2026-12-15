import { mkdirSync, rmSync } from 'node:fs';
import { openSecureState } from './secureState.js';
import { resolve } from 'node:path';
import * as baileys from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

const makeWASocket = baileys.makeWASocket || baileys.default;
const {
  useMultiFileAuthState,
  DisconnectReason,
  Browsers
} = baileys;

export class BaileysManager {
  constructor({ sessionDir = './whatsapp-session', sessionKey, socketFactory = makeWASocket } = {}) {
    this.sessionDir = resolve(sessionDir);
    this.logger = pino({ level: 'silent' });
    this.sessionKey = sessionKey;
    this.socketFactory = socketFactory;
    this.retries = 0;
    this.storage = null;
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

  scheduleRetry() {
    clearTimeout(this.reconnectTimer);
    const delay = Math.min(60000, 1000 * (2 ** Math.min(6,this.retries++))) + Math.random()*500;
    this.reconnectTimer = setTimeout(() => void this.connect().catch(()=>{}), delay);
  }

  async reconnect() {
    if(this.resetPromise)return this.resetPromise;
    if(!this.connectPromise){
      const old=this.sock;
      this.sock=null;
      old?.end?.();
    }
    await this.connect();
    return this.getStatus();
  }

  async connect() {
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = this.#startSocket().catch(error=>{
      this.state.status='desconectado';
      this.state.lastError='Falha ao iniciar a sessão. Tentando reconectar.';
      this.scheduleRetry();
      throw error;
    }).finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  async #startSocket() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    mkdirSync(this.sessionDir, { recursive: true, mode:0o700 });
    this.state.qrDataUrl=null;
    this.state.qrUpdatedAt=null;
    this.state.status = 'conectando';
    this.state.connected = false;
    this.state.lastError = null;

    this.storage?.close?.();
    this.storage = null;
    this.storage = this.sessionKey
      ? openSecureState(resolve(this.sessionDir,'session.sqlite'),this.sessionKey)
      : await useMultiFileAuthState(this.sessionDir);
    const { state, saveCreds } = this.storage;
    const sock = this.socketFactory({
      connectTimeoutMs: 20000,
      defaultQueryTimeoutMs: 10000,
      auth: state,
      logger: this.logger,
      printQRInTerminal: false,
      browser: Browsers?.macOS ? Browsers.macOS('EducaDigital') : ['Educa+ Digital', 'Chrome', '1.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false
    });

    this.sock = sock;
    sock.ev.on('creds.update', async () => {
      if(this.sock!==sock)return;
      try { await saveCreds(); }
      catch {
        this.state.lastError='Erro ao salvar a sessão.';
        sock.end?.(Error('Falha de persistência'));
      }
    });

    sock.ev.on('connection.update', async (update) => {
      if (this.sock !== sock) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          if(this.sock!==sock || this.state.connected)return;
          this.state.status = 'aguardando_qr';
          this.state.connected = false;
          this.state.phone = null;
          this.state.qrDataUrl = qrDataUrl;
          this.state.qrUpdatedAt = new Date().toISOString();
          this.state.lastError = null;
        } catch (error) {
          this.state.lastError = 'Falha ao gerar QR Code.';
        }
      }

      if (connection === 'open') {
        this.retries=0;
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

        this.sock=null;
        this.state.qrDataUrl=null;
        this.state.qrUpdatedAt=null;
        if (loggedOut) {
          this.storage?.close?.();
          this.storage=null;
          this.state.qrDataUrl = null;
          this.state.lastError = 'Sessão desconectada pelo celular. Gerando novo QR Code...';
          rmSync(this.sessionDir, { recursive: true, force: true });
          this.scheduleRetry();
        } else {
          this.state.lastError = 'Conexão temporariamente interrompida. Reconectando...';
          this.scheduleRetry();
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

    const result=await this.sock.sendMessage(jid, { text: String(text || '') });
    if(!result?.key?.id)throw Error('Envio não confirmado.');
    return { jid };
  }

  async disconnectAndReset() {
    if (this.resetPromise) return this.resetPromise;

    this.resetPromise = (async () => {
      if(this.connectPromise)await this.connectPromise;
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

      this.storage?.close?.();
      this.storage=null;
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
