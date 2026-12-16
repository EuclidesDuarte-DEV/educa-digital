from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from flask import Blueprint, Response, current_app, jsonify, request

OTP_TTL_SECONDS = 300
RATE_LIMIT_WINDOW_SECONDS = 600
RATE_LIMIT_MAX_REQUESTS = 3
MAX_VERIFY_ATTEMPTS = 5
RESEND_COOLDOWN_SECONDS = 60
JWT_TTL_SECONDS = 90 * 86400


def load_env_files(base_dir: Path) -> None:
    for filename in (".env", ".dev.vars"):
        path = base_dir / filename
        if not path.exists():
            continue
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip()
            if (value.startswith('"') and value.endswith('"')) or (
                value.startswith("'") and value.endswith("'")
            ):
                value = value[1:-1]
            if key and key not in os.environ:
                os.environ[key] = value


def normalize_brazilian_phone(raw) -> str | None:
    digits = re.sub(r"\D", "", str(raw if raw is not None else ""))
    if len(digits) in (10, 11):
        normalized = f"55{digits}"
    elif len(digits) in (12, 13) and digits.startswith("55"):
        normalized = digits
    else:
        return None
    ddd = int(normalized[2:4])
    if ddd < 11 or ddd > 99:
        return None
    return normalized


def to_local_brazilian_phone(normalized: str | None) -> str | None:
    norm = normalize_brazilian_phone(normalized)
    return norm[2:] if norm else None


def _json_response(data: dict, status: int = 200) -> Response:
    response = jsonify(data)
    response.status_code = status
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


def _is_dev_environment() -> bool:
    node_env = os.environ.get("NODE_ENV", "").lower()
    app_env = os.environ.get("APP_ENV", "").lower()
    return "production" not in (node_env, app_env) and "development" in (node_env, app_env)


def _hash_otp_code(phone: str, code: str) -> str:
    pepper = os.environ.get("OTP_HASH_PEPPER", "")
    raw = f"{pepper}:{phone}:{code}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _issue_jwt_token(user: dict, now: int) -> str | None:
    secret = os.environ.get("AUTH_JWT_SECRET", "").strip()
    if not secret:
        return None
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload = _b64url(
        json.dumps(
            {
                "sub": str(user["id"]),
                "phone": user["numero"],
                "name": user["nome"],
                "iat": now,
                "exp": now + JWT_TTL_SECONDS,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    signature = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url(signature)}"


def _ensure_otp_table(conn) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS otp_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT NOT NULL,
            code_hash TEXT NOT NULL,
            expires_at INTEGER NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1)),
            request_ip TEXT,
            created_at INTEGER NOT NULL
        )
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_otp_codes_phone_created ON otp_codes(phone, created_at DESC)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_otp_codes_ip_created ON otp_codes(request_ip, created_at DESC)")
    conn.commit()


def _issue_level_session(conn, user_id: int, now: int) -> str | None:
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS modo_livre_sessions (
                token_hash TEXT PRIMARY KEY,
                usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                expires INTEGER NOT NULL
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_modo_livre_session_user ON modo_livre_sessions(usuario_id, expires)")
        token = secrets.token_hex(32)
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        conn.execute("DELETE FROM modo_livre_sessions WHERE usuario_id = ? AND expires <= ?", (user_id, now))
        conn.execute(
            "INSERT INTO modo_livre_sessions (token_hash, usuario_id, expires) VALUES (?, ?, ?)",
            (token_hash, user_id, now + JWT_TTL_SECONDS),
        )
        conn.commit()
        return token
    except Exception:
        return None


def _http_json(url: str, method: str = "GET", headers: dict | None = None, payload: dict | None = None, timeout: int = 12) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req_headers = dict(headers or {})
    if data is not None:
        req_headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8") or "{}"
            return resp.status, json.loads(body)
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8") or "{}"
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"message": raw}
        return err.code, parsed


def _gateway_config() -> tuple[str, str, str]:
    provider = os.environ.get("WHATSAPP_PROVIDER", "baileys").lower()
    gateway_url = os.environ.get("WHATSAPP_GATEWAY_URL", "http://127.0.0.1:3030").rstrip("/")
    gateway_token = os.environ.get("WHATSAPP_GATEWAY_TOKEN", "")
    return provider, gateway_url, gateway_token


def _send_whatsapp_message(phone: str, message: str) -> dict:
    provider, gateway_url, gateway_token = _gateway_config()
    if provider == "console":
        current_app.logger.info("[WhatsApp Console] Para %s: %s", phone, message)
        return {"delivered": _is_dev_environment() and os.environ.get("OTP_DEV_FALLBACK") == "true", "delivery": "console"}

    if provider == "evolution":
        evo_url = os.environ.get("EVOLUTION_API_URL", "").rstrip("/")
        evo_key = os.environ.get("EVOLUTION_API_KEY", "")
        evo_instance = urllib.parse.quote(os.environ.get("EVOLUTION_INSTANCE", "educa-digital"), safe="")
        if not evo_url or not evo_key:
            raise RuntimeError("EVOLUTION_API_URL ou EVOLUTION_API_KEY não configurados.")
        status, payload = _http_json(
            f"{evo_url}/message/sendText/{evo_instance}",
            method="POST",
            headers={"apikey": evo_key},
            payload={"number": phone, "text": message},
        )
        if status >= 400:
            raise RuntimeError(payload.get("message") or f"Falha na Evolution API (HTTP {status}).")
        return {"delivered": True, "delivery": "evolution", "providerResponse": payload}

    headers = {"Authorization": f"Bearer {gateway_token}"} if gateway_token else {}
    status, payload = _http_json(
        f"{gateway_url}/internal/send",
        method="POST",
        headers=headers,
        payload={"phone": phone, "message": message},
    )
    if status >= 400:
        raise RuntimeError(payload.get("message") or f"Falha no gateway Baileys (HTTP {status}).")
    return {"delivered": True, "delivery": "baileys", "providerResponse": payload}


def _send_otp_via_adapter(phone: str, code: str) -> dict:
    message = (
        f"Educa+ Digital: seu código de acesso é *{code}*. "
        "Ele expira em 5 minutos. Por segurança, nunca compartilhe este código."
    )
    dev_mode = _is_dev_environment()
    dev_fallback = dev_mode and os.environ.get("OTP_DEV_FALLBACK") == "true"

    if dev_fallback:
        print(f"[WhatsApp OTP][DEV] Código para {phone}: {code} (expira em 5 min)", flush=True)

    provider, _, _ = _gateway_config()
    if provider == "console":
        return {"delivered": _is_dev_environment() and os.environ.get("OTP_DEV_FALLBACK") == "true", "delivery": "console"}

    try:
        return _send_whatsapp_message(phone, message)
    except Exception as exc:
        if dev_fallback:
            print(
                f"[WhatsApp OTP][DEV FALLBACK] Falha ao enviar via {provider} ({exc}). "
                "Use o código exibido no console.",
                flush=True,
            )
            return {"delivered": True, "delivery": "console_fallback", "warning": str(exc)}
        return {"delivered": False, "delivery": provider, "error": str(exc)}


def _extract_admin_token() -> str:
    header_token = str(request.headers.get("X-Admin-Token") or "").strip()
    if header_token:
        return header_token
    auth = str(request.headers.get("Authorization") or "")
    match = re.match(r"^Bearer\s+(.+)$", auth, flags=re.IGNORECASE)
    return match.group(1).strip() if match else ""


def _require_admin_token():
    configured = os.environ.get("WHATSAPP_ADMIN_TOKEN", "").strip()
    if not configured:
        return _json_response({"ok": False, "message": "WHATSAPP_ADMIN_TOKEN não configurado no servidor."}, 503)
    provided = _extract_admin_token()
    if not provided or not hmac.compare_digest(provided, configured):
        return _json_response({"ok": False, "message": "Senha de administrador inválida."}, 401)
    return None


def _render_admin_html(base_dir: Path) -> str:
    js_path = base_dir / "src" / "services" / "whatsappAdminPage.js"
    content = js_path.read_text(encoding="utf-8")
    start_marker = "return `<!DOCTYPE html>"
    end_marker = "</html>`;"
    start = content.index(start_marker) + len("return `")
    end = content.index(end_marker, start) + len("</html>")
    html = content[start:end]
    return html.replace("${safeBasePath}", "/admin/whatsapp-connect").replace("\\\\D", "\\D")


def create_whatsapp_otp_blueprint(base_dir: Path, get_db, read_body) -> Blueprint:
    load_env_files(base_dir)
    bp = Blueprint("whatsapp_otp", __name__)

    @bp.post("/auth/whatsapp/request-code")
    def auth_request_code():
        data = read_body()
        normalized = normalize_brazilian_phone(data.get("phone"))
        if not normalized:
            return _json_response({"ok": False, "message": "Digite um número de celular válido com DDD."}, 400)

        conn = get_db()
        _ensure_otp_table(conn)

        now = int(time.time())
        since = now - RATE_LIMIT_WINDOW_SECONDS
        request_ip = (
            request.headers.get("CF-Connecting-IP")
            or (request.headers.get("X-Forwarded-For") or "").split(",")[0]
            or request.remote_addr
            or ""
        ).strip()[:90] or None

        conn.execute("DELETE FROM otp_codes WHERE created_at <= ?", (since,))
        if conn.execute("SELECT 1 FROM otp_codes WHERE phone=? AND created_at>? LIMIT 1",
                        (normalized, now-RESEND_COOLDOWN_SECONDS)).fetchone():
            conn.commit()
            return _json_response({"ok":False, "retry_after_seconds":60,
                "message":"Aguarde um minuto antes de pedir outro código."},429)
        phone_stats = conn.execute(
            "SELECT COUNT(*) AS total, MIN(created_at) AS oldest FROM otp_codes WHERE phone = ? AND created_at > ?",
            (normalized, since),
        ).fetchone()
        ip_stats = (
            conn.execute(
                "SELECT COUNT(*) AS total, MIN(created_at) AS oldest FROM otp_codes WHERE request_ip = ? AND created_at > ?",
                (request_ip, since),
            ).fetchone()
            if request_ip
            else {"total": 0, "oldest": None}
        )

        phone_count = int(phone_stats["total"] or 0)
        ip_count = int(ip_stats["total"] or 0)
        if phone_count >= RATE_LIMIT_MAX_REQUESTS or (request_ip and ip_count >= RATE_LIMIT_MAX_REQUESTS):
            candidates = []
            if phone_count >= RATE_LIMIT_MAX_REQUESTS and phone_stats["oldest"]:
                candidates.append(int(phone_stats["oldest"]))
            if request_ip and ip_count >= RATE_LIMIT_MAX_REQUESTS and ip_stats["oldest"]:
                candidates.append(int(ip_stats["oldest"]))
            oldest = min(candidates) if candidates else now
            retry_after = max(1, oldest + RATE_LIMIT_WINDOW_SECONDS - now)
            return _json_response(
                {
                    "ok": False,
                    "message": "Você solicitou muitos códigos recentemente. Aguarde alguns minutos para tentar novamente.",
                    "retry_after_seconds": retry_after,
                },
                429,
            )

        conn.execute("UPDATE otp_codes SET used = 1 WHERE phone = ? AND used = 0", (normalized,))
        code = f"{secrets.randbelow(1000000):06d}"
        code_hash = _hash_otp_code(normalized, code)
        expires_at = now + OTP_TTL_SECONDS

        cursor = conn.execute(
            """
            INSERT INTO otp_codes (phone, code_hash, expires_at, attempts, used, request_ip, created_at)
            VALUES (?, ?, ?, 0, 0, ?, ?)
            """,
            (normalized, code_hash, expires_at, request_ip, now),
        )
        otp_id = cursor.lastrowid
        conn.commit()

        delivery = _send_otp_via_adapter(normalized, code)
        if not delivery.get("delivered"):
            conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (otp_id,))
            conn.commit()
            return _json_response(
                {
                    "ok": False,
                    "message": "Não foi possível enviar o código pelo WhatsApp agora. Verifique a conexão do número remetente.",
                },
                503,
            )

        return _json_response(
            {
                "ok": True,
                "phone": normalized,
                "expires_in_seconds": OTP_TTL_SECONDS,
                "resend_cooldown_seconds": RESEND_COOLDOWN_SECONDS,
                "delivery": delivery.get("delivery"),
                "message": "Enviamos um código de 6 dígitos para o seu WhatsApp.",
            }
        )

    @bp.post("/auth/whatsapp/verify-code")
    def auth_verify_code():
        data = read_body()
        normalized = normalize_brazilian_phone(data.get("phone"))
        if not normalized:
            return _json_response({"ok": False, "message": "Digite um número de celular válido com DDD."}, 400)

        code = re.sub(r"\D", "", str(data.get("code") or ""))
        if len(code) != 6:
            return _json_response({"ok": False, "message": "Digite os 6 dígitos do código recebido no WhatsApp."}, 400)

        conn = get_db()
        _ensure_otp_table(conn)

        record = conn.execute(
            "SELECT id, phone, code_hash, expires_at, attempts, used FROM otp_codes WHERE phone = ? AND used = 0 ORDER BY id DESC LIMIT 1",
            (normalized,),
        ).fetchone()
        if not record:
            return _json_response({"ok": False, "message": "Nenhum código ativo encontrado. Solicite um novo código."}, 400)

        now = int(time.time())
        if int(record["expires_at"]) <= now:
            conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (record["id"],))
            conn.commit()
            return _json_response(
                {
                    "ok": False,
                    "expired": True,
                    "message": "Este código expirou após 5 minutos. Solicite um novo código.",
                },
                400,
            )

        if int(record["attempts"]) >= MAX_VERIFY_ATTEMPTS:
            conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (record["id"],))
            conn.commit()
            return _json_response(
                {
                    "ok": False,
                    "max_attempts_reached": True,
                    "remaining_attempts": 0,
                    "message": "Você atingiu o limite de 5 tentativas incorretas. Solicite um novo código.",
                },
                429,
            )

        submitted_hash = _hash_otp_code(normalized, code)
        if not hmac.compare_digest(submitted_hash, record["code_hash"]):
            next_attempts = int(record["attempts"]) + 1
            limit_reached = next_attempts >= MAX_VERIFY_ATTEMPTS
            conn.execute(
                "UPDATE otp_codes SET attempts = attempts + 1, used = CASE WHEN ? = 1 THEN 1 ELSE used END WHERE id = ?",
                (1 if limit_reached else 0, record["id"]),
            )
            conn.commit()
            if limit_reached:
                return _json_response(
                    {
                        "ok": False,
                        "max_attempts_reached": True,
                        "remaining_attempts": 0,
                        "message": "Código incorreto. Limite de 5 tentativas atingido; solicite um novo código.",
                    },
                    429,
                )
            remaining = MAX_VERIFY_ATTEMPTS - next_attempts
            return _json_response(
                {
                    "ok": False,
                    "remaining_attempts": remaining,
                    "message": f"Código incorreto. Você ainda tem {remaining} tentativa{'s' if remaining > 1 else ''}.",
                },
                400,
            )

        consumed = conn.execute(
            "UPDATE otp_codes SET used = 1 WHERE id = ? AND used = 0 AND expires_at > ? AND attempts < ?",
            (record["id"], now, MAX_VERIFY_ATTEMPTS),
        )
        if consumed.rowcount != 1:
            conn.rollback()
            return _json_response(
                {"ok": False, "message": "Este código já foi utilizado ou expirou. Solicite um novo."},
                409,
            )

        local_phone = to_local_brazilian_phone(normalized)
        user_row = conn.execute(
            "SELECT id, nome, numero FROM usuarios WHERE numero IN (?, ?) ORDER BY CASE WHEN numero = ? THEN 0 ELSE 1 END LIMIT 1",
            (normalized, local_phone, normalized),
        ).fetchone()
        clean_name = " ".join(str(data.get("name") or "Participante").strip().split())[:80] or "Participante"

        if user_row is None:
            conn.execute(
                "INSERT INTO usuarios (nome, numero, ultimo_login) VALUES (?, ?, CURRENT_TIMESTAMP)",
                (clean_name, local_phone),
            )
            user_row = conn.execute("SELECT id, nome, numero FROM usuarios WHERE numero = ?", (local_phone,)).fetchone()
            conn.execute("INSERT OR IGNORE INTO perfil_acessibilidade (usuario_id) VALUES (?)", (user_row["id"],))
        else:
            conn.execute(
                "UPDATE usuarios SET ultimo_login = CURRENT_TIMESTAMP, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?",
                (user_row["id"],),
            )
        conn.commit()

        user = dict(user_row)
        level_token = _issue_level_session(conn, user["id"], now)
        access_token = _issue_jwt_token(user, now)

        body = {
            "ok": True,
            "name": user["nome"],
            "phone": user["numero"],
            "normalized_phone": normalized,
            "level_token": level_token,
            "message": "Código confirmado! Acesso liberado.",
        }
        if access_token:
            body["access_token"] = access_token
            body["token_type"] = "Bearer"
        return _json_response(body, 200)

    @bp.get("/admin/whatsapp-connect")
    def admin_whatsapp_page():
        html = _render_admin_html(base_dir)
        return Response(
            html,
            status=200,
            headers={
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )

    @bp.get("/admin/whatsapp-connect/status")
    def admin_whatsapp_status():
        auth_err = _require_admin_token()
        if auth_err is not None:
            return auth_err

        provider, gateway_url, gateway_token = _gateway_config()
        if provider == "console":
            return _json_response(
                {
                    "ok": True,
                    "provider": "console",
                    "status": "conectado",
                    "connected": True,
                    "phone": None,
                    "qrDataUrl": None,
                    "lastError": None,
                }
            )

        headers = {"Authorization": f"Bearer {gateway_token}"} if gateway_token else {}
        try:
            status, payload = _http_json(f"{gateway_url}/internal/status", method="GET", headers=headers, timeout=8)
            if status >= 400:
                return _json_response(
                    {
                        "ok": False,
                        "provider": provider,
                        "status": "desconectado",
                        "connected": False,
                        "phone": None,
                        "qrDataUrl": None,
                        "lastError": payload.get("message") or f"Gateway retornou HTTP {status}.",
                    }
                )
            return _json_response({"ok": True, "provider": provider, **payload})
        except Exception as exc:
            return _json_response(
                {
                    "ok": False,
                    "provider": provider,
                    "status": "desconectado",
                    "connected": False,
                    "phone": None,
                    "qrDataUrl": None,
                    "lastError": f'Serviço Baileys offline em {gateway_url}. Inicie com "npm run whatsapp". ({exc})',
                }
            )

    @bp.post("/admin/whatsapp-connect/disconnect")
    def admin_whatsapp_disconnect():
        auth_err = _require_admin_token()
        if auth_err is not None:
            return auth_err

        provider, gateway_url, gateway_token = _gateway_config()
        if provider == "console":
            return _json_response(
                {
                    "ok": True,
                    "provider": "console",
                    "status": "desconectado",
                    "connected": False,
                    "phone": None,
                    "qrDataUrl": None,
                }
            )

        headers = {"Authorization": f"Bearer {gateway_token}"} if gateway_token else {}
        try:
            status, payload = _http_json(
                f"{gateway_url}/internal/disconnect",
                method="POST",
                headers=headers,
                payload={},
                timeout=15,
            )
            if status >= 400:
                return _json_response(
                    {"ok": False, "message": payload.get("message") or f"Falha ao reiniciar sessão (HTTP {status})."},
                    502,
                )
            return _json_response({"ok": True, "provider": provider, **payload})
        except Exception as exc:
            return _json_response({"ok": False, "message": str(exc)}, 502)

    @bp.post("/admin/whatsapp-connect/test-message")
    def admin_whatsapp_test_message():
        auth_err = _require_admin_token()
        if auth_err is not None:
            return auth_err

        data = read_body()
        normalized = normalize_brazilian_phone(data.get("phone"))
        if not normalized:
            return _json_response(
                {"ok": False, "message": "Digite um celular válido com DDD para enviar o teste."},
                400,
            )
        try:
            _send_whatsapp_message(
                normalized,
                "Educa+ Digital: teste de conexão realizado com sucesso! Este número está pronto para enviar códigos de acesso.",
            )
            return _json_response({"ok": True, "message": "Mensagem de teste enviada pelo WhatsApp conectado."})
        except Exception as exc:
            return _json_response({"ok": False, "message": str(exc)}, 502)

    return bp
