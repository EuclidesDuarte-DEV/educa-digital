export function renderWhatsappConnectPage({ basePath = '/admin/whatsapp-connect' } = {}) {
  const safeBasePath = String(basePath || '/admin/whatsapp-connect').replace(/\/+$/, '');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Conectar WhatsApp — Educa+ Digital</title>
  <style>
    [hidden]{display:none!important}
    :root {
      --bg: #eef4fb;
      --surface: #ffffff;
      --surface-soft: #f6f9fe;
      --border: #d5e2f2;
      --ink: #142c54;
      --muted: #526887;
      --primary: #176fff;
      --primary-hover: #0e5ce0;
      --success-bg: #e9f9ef;
      --success-border: #8ad6a7;
      --success-ink: #146338;
      --warn-bg: #fff7e6;
      --warn-border: #f3c874;
      --warn-ink: #8a5300;
      --danger-bg: #fff1f0;
      --danger-border: #f5b3ad;
      --danger-ink: #a6261d;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: linear-gradient(180deg, #e7f0fc 0%, var(--bg) 100%);
      color: var(--ink);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      line-height: 1.5;
    }

    .panel {
      width: min(100%, 620px);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: clamp(22px, 4vw, 34px);
      box-shadow: 0 22px 60px rgba(20, 44, 84, 0.12);
    }

    .kicker {
      display: inline-block;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--primary);
      background: #eaf2ff;
      padding: 6px 12px;
      border-radius: 999px;
      margin-bottom: 12px;
    }

    h1 {
      margin: 0 0 8px;
      font-size: clamp(24px, 4.5vw, 30px);
      line-height: 1.2;
      color: var(--ink);
    }

    .subtitle {
      margin: 0 0 22px;
      color: var(--muted);
      font-size: 16px;
    }

    .card {
      background: var(--surface-soft);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 18px;
    }

    .field {
      display: grid;
      gap: 8px;
      margin-bottom: 14px;
    }

    .field label {
      font-weight: 700;
      font-size: 15px;
      color: var(--ink);
    }

    .input-row {
      display: flex;
      gap: 8px;
      align-items: stretch;
    }

    input[type="password"],
    input[type="text"],
    input[type="tel"] {
      width: 100%;
      min-height: 50px;
      border: 1.5px solid #b5c9e3;
      border-radius: 14px;
      padding: 10px 14px;
      font-size: 17px;
      color: var(--ink);
      background: #ffffff;
    }

    input:focus-visible,
    button:focus-visible {
      outline: 3px solid var(--primary);
      outline-offset: 2px;
    }

    .btn {
      min-height: 48px;
      padding: 12px 18px;
      border-radius: 14px;
      border: 0;
      font-size: 16px;
      font-weight: 800;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: background-color 0.15s ease, opacity 0.15s ease;
    }

    .btn[disabled] {
      opacity: 0.65;
      cursor: wait;
    }

    .btn-primary {
      background: var(--primary);
      color: #ffffff;
      width: 100%;
    }

    .btn-primary:hover:not([disabled]) {
      background: var(--primary-hover);
    }

    .btn-secondary {
      background: #ffffff;
      color: var(--ink);
      border: 1.5px solid var(--border);
    }

    .btn-secondary:hover:not([disabled]) {
      background: #f1f6fd;
    }

    .btn-danger {
      background: #d93829;
      color: #ffffff;
      width: 100%;
    }

    .btn-danger:hover:not([disabled]) {
      background: #b92b1e;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 18px;
    }

    .toolbar-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 15px;
      border: 1.5px solid transparent;
    }

    .status-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
    }

    .status-connected {
      background: var(--success-bg);
      border-color: var(--success-border);
      color: var(--success-ink);
    }

    .status-qr,
    .status-connecting {
      background: var(--warn-bg);
      border-color: var(--warn-border);
      color: var(--warn-ink);
    }

    .status-disconnected {
      background: var(--danger-bg);
      border-color: var(--danger-border);
      color: var(--danger-ink);
    }

    .alert {
      border-radius: 14px;
      padding: 12px 14px;
      font-size: 15px;
      font-weight: 600;
      margin: 14px 0;
      border: 1px solid transparent;
    }

    .alert-error {
      background: var(--danger-bg);
      border-color: var(--danger-border);
      color: var(--danger-ink);
    }

    .alert-success {
      background: var(--success-bg);
      border-color: var(--success-border);
      color: var(--success-ink);
    }

    .alert-info {
      background: #eaf2ff;
      border-color: #b7d2ff;
      color: #16489a;
    }

    .qr-area {
      display: grid;
      gap: 18px;
      text-align: center;
    }

    .qr-frame {
      margin: 0 auto;
      padding: 16px;
      background: #ffffff;
      border: 2px solid var(--border);
      border-radius: 20px;
      width: min(100%, 300px);
      aspect-ratio: 1 / 1;
      display: grid;
      place-items: center;
    }

    .qr-frame img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }

    .qr-placeholder {
      color: var(--muted);
      font-size: 15px;
      padding: 12px;
    }

    .steps {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
      text-align: left;
    }

    .steps li {
      display: grid;
      grid-template-columns: 32px 1fr;
      gap: 12px;
      align-items: center;
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px 14px;
      font-size: 15px;
    }

    .steps b {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: #eaf2ff;
      color: var(--primary);
      display: grid;
      place-items: center;
      font-size: 15px;
    }

    .connected-box {
      display: grid;
      gap: 16px;
    }

    .connected-banner {
      background: var(--success-bg);
      border: 1.5px solid var(--success-border);
      border-radius: 18px;
      padding: 18px;
      color: var(--success-ink);
    }

    .connected-banner strong {
      display: block;
      font-size: 18px;
      margin-bottom: 4px;
    }

    .phone-number {
      font-size: 22px;
      font-weight: 900;
      color: var(--ink);
      margin-top: 6px;
    }

    .test-box {
      display: grid;
      gap: 12px;
    }

    .test-box h2 {
      margin: 0;
      font-size: 18px;
      color: var(--ink);
    }

    .test-row {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 10px;
    }

    .hint {
      font-size: 13px;
      color: var(--muted);
      margin: 0;
    }

    [hidden] {
      display: none !important;
    }

    @media (max-width: 520px) {
      .test-row {
        grid-template-columns: 1fr;
      }

      .toolbar-actions {
        width: 100%;
      }

      .toolbar-actions .btn {
        flex: 1;
      }
    }
  </style>
</head>
<body>
  <main class="panel" data-base-path="${safeBasePath}">
    <span class="kicker">EDUCA+ DIGITAL · WHATSAPP OTP</span>
    <h1>Conectar número do WhatsApp</h1>
    <p class="subtitle">Use este painel para parear ou trocar o celular responsável por enviar os códigos de verificação aos alunos.</p>

    <section id="authSection" class="card">
      <form id="authForm">
        <div class="field">
          <label for="adminTokenInput">Senha de administrador</label>
          <div class="input-row">
            <input id="adminTokenInput" type="password" autocomplete="current-password" placeholder="Digite o token configurado no servidor" required>
            <button id="toggleSecretBtn" class="btn btn-secondary" type="button" aria-label="Mostrar senha">Mostrar</button>
          </div>
          <p class="hint">Esta chave corresponde à variável <code>WHATSAPP_ADMIN_TOKEN</code> do ambiente.</p>
        </div>
        <button id="unlockBtn" class="btn btn-primary" type="submit">Entrar no painel</button>
      </form>
      <div id="authAlert" class="alert alert-error" role="alert" hidden></div>
    </section>

    <section id="dashboardSection" hidden>
      <div class="toolbar">
        <span id="statusBadge" class="status-badge status-disconnected">
          <span class="status-dot" aria-hidden="true"></span>
          <span id="statusText">Desconectado</span>
        </span>
        <div class="toolbar-actions">
          <button id="refreshBtn" class="btn btn-secondary" type="button">Atualizar</button>
          <button id="logoutPanelBtn" class="btn btn-secondary" type="button">Sair</button>
        </div>
      </div>

      <div id="dashboardAlert" class="alert" role="status" aria-live="polite" hidden></div>

      <div id="qrPanel" class="card qr-area" hidden>
        <div class="qr-frame">
          <img id="qrImage" alt="QR Code para parear o WhatsApp" hidden>
          <div id="qrPlaceholder" class="qr-placeholder">Gerando QR Code de conexão... Aguarde alguns segundos.</div>
        </div>

        <ol class="steps">
          <li><b>1</b><span>Abra o <strong>WhatsApp</strong> no celular que vai enviar os códigos.</span></li>
          <li><b>2</b><span>Toque em <strong>Configurações</strong> (ou menu <strong>⋮</strong>) → <strong>Aparelhos conectados</strong> → <strong>Conectar um aparelho</strong>.</span></li>
          <li><b>3</b><span>Aponte a câmera para o <strong>QR Code</strong> acima. Esta tela atualiza automaticamente assim que conectar.</span></li>
        </ol>

        <button id="regenQrBtn" class="btn btn-secondary" type="button">Reconectar ou atualizar QR Code</button>
      </div>

      <div id="connectedPanel" class="connected-box" hidden>
        <div class="connected-banner">
          <strong>Tudo certo! Número conectado e pronto para enviar códigos.</strong>
          <span>Os códigos de 6 dígitos já serão enviados por este WhatsApp:</span>
          <div id="connectedPhone" class="phone-number">—</div>
        </div>

        <div class="card test-box">
          <h2>Testar envio agora (opcional)</h2>
          <p class="hint">Envie uma mensagem rápida para conferir se o celular conectado está entregando normalmente.</p>
          <form id="testMessageForm" class="test-row">
            <input id="testPhoneInput" type="tel" inputmode="numeric" maxlength="16" placeholder="(65) 99999-9999" aria-label="Celular para teste">
            <button id="testSendBtn" class="btn btn-secondary" type="submit">Enviar teste</button>
          </form>
        </div>

        <div class="card">
          <p class="hint" style="margin-bottom: 12px;">Precisa usar outro aparelho? O botão abaixo encerra a conexão atual, limpa a sessão e gera um novo QR Code na hora.</p>
          <button id="disconnectBtn" class="btn btn-danger" type="button">Desconectar / Trocar Número</button>
        </div>
      </div>
    </section>
  </main>

  <script>
    (() => {
      let adminTokenInMemory = '';
      try { sessionStorage.removeItem('educa_whatsapp_admin_token'); } catch {}
      const panel = document.querySelector('.panel');
      const basePath = panel.dataset.basePath || '/admin/whatsapp-connect';

      const authSection = document.getElementById('authSection');
      const authForm = document.getElementById('authForm');
      const adminTokenInput = document.getElementById('adminTokenInput');
      const toggleSecretBtn = document.getElementById('toggleSecretBtn');
      const unlockBtn = document.getElementById('unlockBtn');
      const authAlert = document.getElementById('authAlert');

      const dashboardSection = document.getElementById('dashboardSection');
      const statusBadge = document.getElementById('statusBadge');
      const statusText = document.getElementById('statusText');
      const refreshBtn = document.getElementById('refreshBtn');
      const logoutPanelBtn = document.getElementById('logoutPanelBtn');
      const dashboardAlert = document.getElementById('dashboardAlert');

      const qrPanel = document.getElementById('qrPanel');
      const qrImage = document.getElementById('qrImage');
      const qrPlaceholder = document.getElementById('qrPlaceholder');
      const regenQrBtn = document.getElementById('regenQrBtn');

      const connectedPanel = document.getElementById('connectedPanel');
      const connectedPhone = document.getElementById('connectedPhone');
      const testMessageForm = document.getElementById('testMessageForm');
      const testPhoneInput = document.getElementById('testPhoneInput');
      const testSendBtn = document.getElementById('testSendBtn');
      const disconnectBtn = document.getElementById('disconnectBtn');

      let pollTimer = null;

      function getToken() { return adminTokenInMemory; }
      function setToken(token) { adminTokenInMemory = token || ''; }

      function showAlert(el, message, type = 'error') {
        if (!message) {
          el.hidden = true;
          el.textContent = '';
          return;
        }
        el.className = 'alert alert-' + type;
        el.textContent = message;
        el.hidden = false;
      }

      function formatPhoneDisplay(raw) {
        const digits = String(raw || '').replace(/\\D/g, '');
        if (!digits) return 'Número conectado';
        if (digits.startsWith('55') && digits.length >= 12) {
          const local = digits.slice(2);
          if (local.length === 11) {
            return '+55 (' + local.slice(0, 2) + ') ' + local.slice(2, 7) + '-' + local.slice(7);
          }
          if (local.length === 10) {
            return '+55 (' + local.slice(0, 2) + ') ' + local.slice(2, 6) + '-' + local.slice(6);
          }
        }
        return '+' + digits;
      }

      function maskLocalInput(value) {
        const digits = String(value || '').replace(/\\D/g, '').slice(0, 11);
        if (digits.length <= 2) return digits ? '(' + digits : '';
        if (digits.length <= 7) return '(' + digits.slice(0, 2) + ') ' + digits.slice(2);
        if (digits.length <= 10) return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 6) + '-' + digits.slice(6);
        return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
      }

      function stopPolling() {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }

      function startPolling() {
        stopPolling();
        pollTimer = setInterval(() => {
          void loadStatus({ silent: true });
        }, 3000);
      }

      function lockPanel(message) {
        stopPolling();
        setToken('');
        adminTokenInput.value='';
        adminTokenInput.type='password';
        qrImage.removeAttribute('src');
        qrImage.hidden=true;
        connectedPhone.textContent='—';
        testPhoneInput.value='';
        dashboardSection.hidden = true;
        authSection.hidden = false;
        showAlert(authAlert, message || '', 'error');
      }

      function renderStatus(data) {
        const connected = Boolean(data.connected);
        const status = data.status || (connected ? 'conectado' : 'desconectado');

        statusBadge.className = 'status-badge ' + (
          connected
            ? 'status-connected'
            : status === 'aguardando_qr'
              ? 'status-qr'
              : status === 'conectando'
                ? 'status-connecting'
                : 'status-disconnected'
        );

        const labelMap = {
          conectado: 'Conectado',
          aguardando_qr: 'Aguardando leitura do QR Code',
          conectando: 'Conectando...',
          desconectado: 'Desconectado'
        };
        statusText.textContent = labelMap[status] || status;

        if (connected) {
          qrImage.removeAttribute('src');
          connectedPanel.hidden = false;
          qrPanel.hidden = true;
          connectedPhone.textContent = formatPhoneDisplay(data.phone);
        } else {
          connectedPanel.hidden = true;
          qrPanel.hidden = data.configured===false;
          if(data.configured===false)qrImage.removeAttribute('src');
          if (data.qrDataUrl) {
            qrImage.src = data.qrDataUrl;
            qrImage.hidden = false;
            qrPlaceholder.hidden = true;
          } else {
            qrImage.removeAttribute('src');
            qrImage.hidden = true;
            qrPlaceholder.hidden = false;
            qrPlaceholder.textContent = status === 'conectando'
              ? 'Conectando ao WhatsApp... Aguarde um instante.'
              : 'Preparando o QR Code. Se demorar, tente reconectar.';
          }
        }

        if (data.lastError && !connected) {
          showAlert(dashboardAlert, data.lastError, 'info');
        }
      }

      async function apiFetch(path, options = {}) {
        const token = getToken();
        const response = await fetch(basePath + path, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Token': token,
            ...(options.headers || {})
          }
        });
        const payload = await response.json().catch(() => ({}));
        if (response.status === 401 || response.status === 403 || response.status === 503) {
          lockPanel(payload.message || 'Sessão administrativa inválida ou não configurada.');
          throw new Error(payload.message || 'Não autorizado');
        }
        return { response, payload };
      }

      async function loadStatus({ silent = false } = {}) {
        if (!getToken()) return false;
        try {
          if (!silent) showAlert(dashboardAlert, '');
          const { response, payload } = await apiFetch('/status', { method: 'GET' });
          if (!getToken()) return false;
          if (!response.ok) {
            showAlert(authAlert, payload.message || 'Acesso indisponível.', 'error');
            showAlert(dashboardAlert, payload.message || 'Não foi possível consultar o status.', 'error');
            return false;
          }
          authSection.hidden = true;
          dashboardSection.hidden = false;
          renderStatus(payload);
          return true;
        } catch (error) {
          if (!silent) {
            showAlert(dashboardAlert, error.message || 'Serviço WhatsApp indisponível no momento.', 'error');
          }
          return false;
        }
      }

      async function resetSession(confirmRequired) {
        if (confirmRequired) {
          const confirmed = window.confirm('Deseja desconectar o número atual e gerar um novo QR Code para outro aparelho?');
          if (!confirmed) return;
        }

        disconnectBtn.disabled = true;
        regenQrBtn.disabled = true;
        showAlert(dashboardAlert, 'Atualizando a conexão…', 'info');

        try {
          const { response, payload } = await apiFetch(confirmRequired ? '/disconnect' : '/reconnect', { method: 'POST', body: '{}' });
          if (!response.ok) {
            showAlert(dashboardAlert, payload.message || 'Não foi possível reiniciar a sessão.', 'error');
            return;
          }
          renderStatus(payload);
          showAlert(dashboardAlert, 'Conexão atualizada. Se aparecer um QR Code, escaneie com o celular autorizado.', 'success');
        } catch (error) {
          showAlert(dashboardAlert, error.message || 'Erro ao reiniciar a sessão.', 'error');
        } finally {
          disconnectBtn.disabled = false;
          regenQrBtn.disabled = false;
        }
      }

      window.addEventListener('pagehide',()=>lockPanel(''));
      let expiry;
      function refreshExpiry(){
        clearTimeout(expiry);
        expiry=setTimeout(()=>lockPanel('Sessão encerrada por inatividade.'), 10*60*1000);
      }
      document.addEventListener('pointerdown',refreshExpiry);
      document.addEventListener('keydown',refreshExpiry);
      toggleSecretBtn.addEventListener('click', () => {
        const hidden = adminTokenInput.type === 'password';
        adminTokenInput.type = hidden ? 'text' : 'password';
        toggleSecretBtn.textContent = hidden ? 'Ocultar' : 'Mostrar';
      });

      authForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const token = adminTokenInput.value.trim();
        if (!token) {
          showAlert(authAlert, 'Digite a senha de administrador.', 'error');
          return;
        }
        unlockBtn.disabled = true;
        unlockBtn.textContent = 'Entrando...';
        showAlert(authAlert, '');
        refreshExpiry();
        setToken(token);
        const ok = await loadStatus({ silent: false });
        unlockBtn.disabled = false;
        unlockBtn.textContent = 'Entrar no painel';
        if (ok) {
          adminTokenInput.value = '';
          startPolling();
        }
      });

      refreshBtn.addEventListener('click', () => {
        void loadStatus({ silent: false });
      });

      logoutPanelBtn.addEventListener('click', () => {
        lockPanel('');
      });

      disconnectBtn.addEventListener('click', () => {
        void resetSession(true);
      });

      regenQrBtn.addEventListener('click', () => {
        void resetSession(false);
      });

      testPhoneInput.addEventListener('input', () => {
        testPhoneInput.value = maskLocalInput(testPhoneInput.value);
      });

      testMessageForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const phone = testPhoneInput.value.replace(/\\D/g, '');
        if (phone.length < 10) {
          showAlert(dashboardAlert, 'Digite um celular válido com DDD para testar o envio.', 'error');
          return;
        }
        testSendBtn.disabled = true;
        testSendBtn.textContent = 'Enviando...';
        try {
          const { response, payload } = await apiFetch('/test-message', {
            method: 'POST',
            body: JSON.stringify({ phone })
          });
          if (!response.ok) {
            showAlert(dashboardAlert, payload.message || 'Falha ao enviar mensagem de teste.', 'error');
            return;
          }
          showAlert(dashboardAlert, payload.message || 'Mensagem de teste enviada pelo WhatsApp!', 'success');
        } catch (error) {
          showAlert(dashboardAlert, error.message || 'Falha ao enviar mensagem de teste.', 'error');
        } finally {
          testSendBtn.disabled = false;
          testSendBtn.textContent = 'Enviar teste';
        }
      });

      if (getToken()) {
        void loadStatus({ silent: false }).then((ok) => {
          if (ok) startPolling();
        });
      }
    })();
  </script>
</body>
</html>`;
}
