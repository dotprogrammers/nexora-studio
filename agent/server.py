#!/usr/bin/env python3
"""Riseup Labs Studio workspace agent.

Stateless HTTP service that turns Studio prompt requests into model calls:
a default bridge to the local Studio private Cindy Host, or direct
OpenAI-compatible / Anthropic / Google providers. Python 3.9+ stdlib only.
Binds 127.0.0.1:PORT (default 8461). It writes no files and keeps no
cross-project state. Never log prompt text, api_key or Authorization values.
"""
import hmac
import http.client
import json
import logging
import math
import os
import signal
import socket
import ssl
import sys
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, urlsplit

MAX_BODY = 1024 * 1024
MAX_MODEL = 200
MAX_MESSAGES = 40
MAX_TEXT = 30000
MAX_TOTAL_CHARS = 400000
MAX_PROMPT = 20000
MAX_UPSTREAM_BYTES = 4 * 1024 * 1024
MAX_SSE_LINE = 1024 * 1024
MAX_ANSWER = 100000
MAX_ATTACHMENTS = 10
DEFAULT_ENV_FILE = "/etc/rulstudio-agent/agent.env"
DEFAULT_PROFILE_DIR = "/opt/rulstudio-cindy/harness/runtime/.state/profile"
AGENT_KINDS = ("codex", "claude-code", "pi")
PROVIDERS = ("cindy", "openai", "anthropic", "google")

LOG = logging.getLogger("rulstudio-agent")


class ApiError(Exception):
    """Safe client-facing error. Message never contains user input or secrets."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


class UpstreamTimeout(Exception):
    pass


class UpstreamFailure(Exception):
    pass


# --------------------------------------------------------------------------
# configuration (env first, then optional fallback files; no caching state)
# --------------------------------------------------------------------------

def _read_env_file(path):
    values = {}
    try:
        text = Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return values
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        if key:
            values[key] = value
    return values


def _env_or_file(key):
    value = os.environ.get(key)
    if value:
        return value
    fallback = _read_env_file(os.environ.get("AGENT_ENV_FILE", DEFAULT_ENV_FILE))
    return fallback.get(key) or None


def _timeout(env_key, default):
    try:
        value = float(os.environ.get(env_key, default))
    except (TypeError, ValueError):
        return float(default)
    return value if value > 0 else float(default)


def agent_token():
    return _env_or_file("AGENT_TOKEN")


def _profile_dir():
    return Path(os.environ.get("CINDY_PROFILE_DIR", DEFAULT_PROFILE_DIR))


def resolve_cindy():
    """Endpoint, token and instance for the Studio private Cindy Host."""
    base = os.environ.get("CINDY_HOST_URL") or _env_or_file("CINDY_HOST_URL")
    token = os.environ.get("CINDY_HOST_TOKEN") or _env_or_file("CINDY_HOST_TOKEN")
    instance = os.environ.get("CINDY_HOST_INSTANCE") or _env_or_file("CINDY_HOST_INSTANCE")
    profile = _profile_dir()
    if not base or not token or not instance:
        try:
            endpoint = json.loads((profile / "host-endpoint.json").read_text(encoding="utf-8"))
            if isinstance(endpoint, dict):
                if not base and isinstance(endpoint.get("baseUrl"), str):
                    base = endpoint["baseUrl"]
                if not instance and isinstance(endpoint.get("instanceId"), str):
                    instance = endpoint["instanceId"]
        except (OSError, ValueError):
            pass
        if not token:
            try:
                token = (profile / "host-api-token").read_text(encoding="utf-8").strip() or None
            except OSError:
                pass
    return (base or "http://127.0.0.1:3456").rstrip("/"), token, instance


# --------------------------------------------------------------------------
# request validation
# --------------------------------------------------------------------------

def _no_control(value, allow_newlines=False):
    for ch in value:
        code = ord(ch)
        if code == 0x7F or (code < 0x20 and not (allow_newlines and ch in "\n\r\t")):
            return False
    return True


def _require_label(data, field, limit=200):
    value = data.get(field)
    if not isinstance(value, str):
        raise ApiError(422, f"{field} is required and must be a string.")
    value = value.strip()
    if not value or len(value) > limit or not _no_control(value):
        raise ApiError(422, f"{field} must be 1 to {limit} visible characters.")
    return value


def _optional_label(data, field, limit=200):
    value = data.get(field)
    if value is None:
        return None
    if not isinstance(value, str):
        raise ApiError(422, f"{field} must be a string.")
    value = value.strip()
    if len(value) > limit or not _no_control(value):
        raise ApiError(422, f"{field} must be at most {limit} visible characters.")
    return value or None


def _validate_url(value, field="base_url"):
    if not isinstance(value, str) or not value or len(value) > 500 or not _no_control(value):
        raise ApiError(422, f"{field} must be an http or https URL.")
    try:
        parts = urlsplit(value)
        _ = parts.port
    except ValueError:
        raise ApiError(422, f"{field} must be an http or https URL.")
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ApiError(422, f"{field} must be an http or https URL.")
    if parts.username or parts.password:
        raise ApiError(422, f"{field} must not include credentials.")
    return value


def _validate_context(raw):
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise ApiError(422, "workspace_context must be an object.")
    context = {}
    name = _optional_label(raw, "name", 200)
    stage = _optional_label(raw, "stage", 100)
    if name:
        context["name"] = name
    if stage:
        context["stage"] = stage
    brief = raw.get("brief")
    if isinstance(brief, str) and brief.strip():
        context["brief"] = brief.strip()[:1200]
    revision = raw.get("revision")
    if isinstance(revision, bool):
        revision = None
    if isinstance(revision, int) and revision >= 0:
        context["revision"] = str(revision)
    elif isinstance(revision, str) and revision.strip() and len(revision.strip()) <= 80 and _no_control(revision):
        context["revision"] = revision.strip()
    services = raw.get("services")
    if isinstance(services, list):
        cleaned = []
        for item in services[:40]:
            if isinstance(item, dict):
                sid = item.get("id")
                stack = item.get("stack")
                if isinstance(sid, str) and sid.strip():
                    entry = sid.strip()[:80]
                    if isinstance(stack, str) and stack.strip():
                        entry += " (" + stack.strip()[:40] + ")"
                    cleaned.append(entry)
            elif isinstance(item, str) and item.strip():
                cleaned.append(item.strip()[:120])
        if cleaned:
            context["services"] = cleaned
    return context or None


def _validate_attachments(raw):
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_ATTACHMENTS:
        raise ApiError(422, f"attachments must be a list of at most {MAX_ATTACHMENTS} entries.")
    cleaned = []
    for item in raw:
        if not isinstance(item, dict):
            raise ApiError(422, "Each attachment must be an object.")
        name = item.get("name")
        kind = item.get("kind")
        size = item.get("size")
        if not isinstance(name, str) or not name.strip() or len(name) > 200 or not _no_control(name):
            raise ApiError(422, "Attachment name must be 1 to 200 visible characters.")
        if not isinstance(kind, str) or not kind.strip() or len(kind) > 40 or not _no_control(kind):
            raise ApiError(422, "Attachment kind must be 1 to 40 visible characters.")
        if isinstance(size, bool) or not isinstance(size, int) or size < 0 or size > 10 ** 12:
            raise ApiError(422, "Attachment size must be a non-negative integer.")
        cleaned.append({"name": name.strip(), "kind": kind.strip().lower(), "size": size})
    return cleaned


def validate_prompt_request(data):
    if not isinstance(data, dict):
        raise ApiError(422, "Request body must be a JSON object.")
    req = {}
    req["project_id"] = _require_label(data, "project_id", 200)
    req["project_name"] = _optional_label(data, "project_name", 200)
    req["session_id"] = _optional_label(data, "session_id", 200)
    req["workspace_context"] = _validate_context(data.get("workspace_context"))
    req["model"] = _require_label(data, "model", MAX_MODEL)
    kind = data.get("provider_kind", "cindy")
    if kind is None:
        kind = "cindy"
    if not isinstance(kind, str) or kind not in PROVIDERS:
        raise ApiError(422, "provider_kind must be cindy, openai, anthropic or google.")
    req["provider_kind"] = kind
    req["base_url"] = _validate_url(data["base_url"]) if data.get("base_url") is not None else None
    api_key = data.get("api_key")
    if api_key is not None:
        if not isinstance(api_key, str) or not api_key or len(api_key) > 4000 or not _no_control(api_key):
            raise ApiError(422, "api_key must be a non-empty string.")
    req["api_key"] = api_key
    if kind in ("openai", "anthropic", "google") and not api_key:
        raise ApiError(422, "An API key is required for this provider.")

    messages = data.get("messages")
    if not isinstance(messages, list) or not (1 <= len(messages) <= MAX_MESSAGES):
        raise ApiError(422, f"messages must be a list with 1 to {MAX_MESSAGES} entries.")
    total = 0
    cleaned = []
    for index, message in enumerate(messages):
        if not isinstance(message, dict):
            raise ApiError(422, f"messages[{index}] must be an object.")
        role = message.get("role")
        if role not in ("user", "assistant"):
            raise ApiError(422, f"messages[{index}].role must be user or assistant.")
        text = message.get("text")
        if not isinstance(text, str):
            raise ApiError(422, f"messages[{index}].text must be a string.")
        if len(text) > MAX_TEXT:
            raise ApiError(422, f"messages[{index}].text must be at most {MAX_TEXT} characters.")
        attachments = _validate_attachments(message.get("attachments"))
        if not text.strip() and not attachments:
            raise ApiError(422, f"messages[{index}] must include text or attachments.")
        total += len(text)
        cleaned.append({"role": role, "text": text, "attachments": attachments})
    if total > MAX_TOTAL_CHARS:
        raise ApiError(422, "Total message text is too long.")
    if cleaned[-1]["role"] != "user":
        raise ApiError(422, "The last message must be from the user.")
    req["messages"] = cleaned
    return req


# --------------------------------------------------------------------------
# prompt building
# --------------------------------------------------------------------------

def _attachment_notes(attachments):
    notes = []
    for item in attachments:
        label = "image" if item["kind"] == "image" else "document"
        notes.append(f"[{label}: {item['name']}]")
    return " ".join(notes)


def message_text(message, inline_notes=False):
    text = message["text"]
    notes = _attachment_notes(message["attachments"])
    if not notes:
        return text
    return text + (" " if inline_notes and text else "") + notes


def build_system_text(req):
    lines = ["You are the project workspace agent for Riseup Labs Studio."]
    name = req.get("project_name") or req["project_id"]
    lines.append(f"Project: {name} ({req['project_id']})")
    context = req.get("workspace_context")
    if context:
        lines.append("Workspace context:")
        if "name" in context:
            lines.append("- Name: " + context["name"])
        if "stage" in context:
            lines.append("- Stage: " + context["stage"])
        if "brief" in context:
            lines.append("- Brief excerpt: " + context["brief"])
        if "services" in context:
            lines.append("- Blueprint services: " + ", ".join(context["services"]))
        if "revision" in context:
            lines.append("- Revision: " + context["revision"])
    lines.append("Stay within this project and workspace; never invent completed work; keep replies concise and practical.")
    return "\n".join(lines)


def prepare_prompt(req):
    """Trim oldest turns so the full prompt stays within MAX_PROMPT characters."""
    system_text = build_system_text(req)
    prior = [dict(m) for m in req["messages"][:-1]]
    last = dict(req["messages"][-1])

    def cost(message):
        return len(message_text(message, inline_notes=True)) + 10

    available = MAX_PROMPT - len(system_text) - 12
    if available < 200:
        system_text = system_text[: max(200, MAX_PROMPT // 2)]
        available = MAX_PROMPT - len(system_text) - 12
    notes = _attachment_notes(last["attachments"])
    last_cost = cost(last)
    if last_cost > available:
        keep = max(0, available - len(notes) - 10)
        last["text"] = last["text"][:keep]
        last_cost = cost(last)
    used = last_cost
    kept = []
    for message in reversed(prior):
        entry_cost = cost(message)
        if used + entry_cost > available:
            break
        kept.append(message)
        used += entry_cost
    kept.reverse()
    messages = kept + [last]

    def user_line(m):
        return "User: " + message_text(m, inline_notes=True)

    def assistant_line(m):
        return "Assistant: " + message_text(m, inline_notes=True)

    parts = [system_text]
    for message in kept:
        parts.append(user_line(message) if message["role"] == "user" else assistant_line(message))
    parts.append(user_line(last))
    prompt = "\n".join(parts)
    if len(prompt) > MAX_PROMPT:
        prompt = prompt[-MAX_PROMPT:]
    return {"system": system_text, "messages": messages, "prompt": prompt}


# --------------------------------------------------------------------------
# usage helpers
# --------------------------------------------------------------------------

def _nonneg_int(value):
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return None
    return value


def make_usage(tokens_in, tokens_out, image_tokens, prompt_chars, text, image_count):
    tin = _nonneg_int(tokens_in)
    tout = _nonneg_int(tokens_out)
    timg = _nonneg_int(image_tokens)
    if tin is None:
        tin = int(math.ceil(prompt_chars / 4.0))
    if tout is None:
        tout = int(math.ceil(len(text) / 4.0))
    if timg is None:
        timg = 256 * image_count
    return {"tokens_in": tin, "tokens_out": tout, "image_tokens": timg}


def image_attachment_count(req):
    return sum(1 for item in req["messages"][-1]["attachments"] if item["kind"] == "image")


# --------------------------------------------------------------------------
# HTTP client helpers
# --------------------------------------------------------------------------

def _connection(url, timeout):
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        raise UpstreamFailure()
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise UpstreamFailure()
    host = parts.hostname
    port = port or (443 if parts.scheme == "https" else 80)
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    try:
        if parts.scheme == "https":
            conn = http.client.HTTPSConnection(host, port, timeout=timeout, context=ssl.create_default_context())
        else:
            conn = http.client.HTTPConnection(host, port, timeout=timeout)
    except (OSError, ValueError):
        raise UpstreamFailure()
    return conn, path


def _request(url, headers, body, timeout):
    """Send a POST and return (conn, response, deadline). Caller must close conn."""
    conn, path = _connection(url, timeout)
    deadline = time.monotonic() + timeout
    payload = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
    try:
        conn.request("POST", path, body=payload, headers=headers)
        response = conn.getresponse()
    except (socket.timeout, TimeoutError):
        conn.close()
        raise UpstreamTimeout()
    except (OSError, http.client.HTTPException, ValueError):
        conn.close()
        raise UpstreamFailure()
    return conn, response, deadline


def _read_bounded(stream, limit):
    chunks = []
    size = 0
    while True:
        chunk = stream.read(65536)
        if not chunk:
            break
        size += len(chunk)
        if size > limit:
            raise UpstreamFailure()
        chunks.append(chunk)
    return b"".join(chunks)


def _finish_json(conn, response, deadline):
    try:
        if response.status != 200:
            raise UpstreamFailure()
        ctype = (response.getheader("Content-Type") or "").split(";")[0].strip().lower()
        if ctype not in ("application/json", ""):
            raise UpstreamFailure()
        raw = _read_bounded(response, MAX_UPSTREAM_BYTES)
        if time.monotonic() > deadline:
            raise UpstreamTimeout()
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise UpstreamFailure()
    except (socket.timeout, TimeoutError):
        raise UpstreamTimeout()
    except (OSError, http.client.HTTPException, ValueError):
        raise UpstreamFailure()
    finally:
        conn.close()


# --------------------------------------------------------------------------
# providers
# --------------------------------------------------------------------------

def _pick_agent_kind(catalog, model):
    providers = catalog.get("providers") if isinstance(catalog, dict) else None
    if not isinstance(providers, list):
        return None
    for kind in AGENT_KINDS:
        for provider in providers:
            if not isinstance(provider, dict) or not provider.get("connected"):
                continue
            models = provider.get("models")
            if not isinstance(models, dict):
                continue
            entries = models.get(kind)
            if not isinstance(entries, list):
                continue
            for entry in entries:
                if (isinstance(entry, dict) and entry.get("id") == model
                        and entry.get("availability") == "available"):
                    return kind
    return None


def _parse_sse(stream, sid, cid, deadline):
    session = done = False
    answer = ""
    name = ""
    data = None
    usage = None

    def finish():
        if session and done and answer and len(answer) <= MAX_ANSWER:
            return {"answer": answer, "usage": usage}
        raise UpstreamFailure()

    while True:
        if time.monotonic() > deadline:
            raise UpstreamTimeout()
        try:
            line = stream.readline(MAX_SSE_LINE + 1)
        except (socket.timeout, TimeoutError):
            raise UpstreamTimeout()
        except (OSError, http.client.HTTPException, ValueError):
            raise UpstreamFailure()
        if not line:
            raise UpstreamFailure()
        if len(line) > MAX_SSE_LINE:
            raise UpstreamFailure()
        try:
            text = line.decode("utf-8", errors="replace").rstrip("\r\n")
        except Exception:
            raise UpstreamFailure()
        if text.startswith("event:"):
            name = text[6:].strip()
        elif text.startswith("data:"):
            try:
                data = json.loads(text[5:].strip() or "null")
            except ValueError:
                raise UpstreamFailure()
        elif not text:
            if name == "end":
                return finish()
            event = data if isinstance(data, dict) else {}
            name = ""
            data = None
            if event.get("sessionId") != sid:
                continue
            kind = event.get("type")
            if kind == "session" and event.get("clientId") == cid:
                session = True
            if cid not in (event.get("inputClientId"), event.get("autoResumeOf")):
                continue
            if event.get("turnScope") == "background":
                continue
            payload = event.get("data") if isinstance(event.get("data"), dict) else {}
            if kind == "error" and payload.get("isTerminal", not payload.get("willRetry", False)):
                raise UpstreamFailure()
            if (kind == "text" and payload.get("isFinal") and not event.get("standaloneText")
                    and payload.get("phase") in (None, "final_answer")):
                value = payload.get("text")
                if isinstance(value, str):
                    answer = value.strip()
            if kind == "done" and not event.get("silentStopPending") and event.get("turnContinuationId") is None:
                if (payload.get("cancelled") or payload.get("status") not in (None, "completed")
                        or (payload.get("raw") or {}).get("status") not in (None, "completed")):
                    raise UpstreamFailure()
                u = payload.get("usage") if isinstance(payload.get("usage"), dict) else {}
                total = u.get("total_tokens", u.get("totalTokens"))
                tokens_in = u.get("input_tokens", u.get("prompt_tokens"))
                tokens_out = u.get("output_tokens", u.get("completion_tokens"))
                image_tokens = u.get("image_tokens")
                usage = {
                    "tokens_in": tokens_in,
                    "tokens_out": tokens_out,
                    "image_tokens": image_tokens,
                    "total": total,
                }
                result = payload.get("result")
                if isinstance(result, str) and result.strip():
                    answer = result.strip()
                done = True


def call_cindy(req, prepared):
    base, token, instance = resolve_cindy()
    if not token or not instance:
        raise ApiError(503, "The Cindy host is not configured.")
    model = req["model"]
    timeout = _timeout("AGENT_TIMEOUT_CINDY", 150)
    headers = {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token,
        "x-cindy-host-instance": instance,
    }
    conn, response, deadline = _request(base + "/api/providers", headers, {}, timeout)
    catalog = _finish_json(conn, response, deadline)
    kind = _pick_agent_kind(catalog, model)
    if kind is None:
        raise ApiError(422, "The requested model is not available.")

    sid, cid = str(uuid.uuid4()), str(uuid.uuid4())
    body = {"sessionId": sid, "clientId": cid, "model": model, "agentKind": kind, "prompt": prepared["prompt"]}
    conn, response, deadline = _request(base + "/chat", headers, body, timeout)
    try:
        if response.status != 200 or response.headers.get_content_type() != "text/event-stream":
            raise UpstreamFailure()
        parsed = _parse_sse(response, sid, cid, deadline)
    except (socket.timeout, TimeoutError):
        conn.close()
        raise UpstreamTimeout()
    except (OSError, http.client.HTTPException, ValueError):
        conn.close()
        raise UpstreamFailure()
    finally:
        try:
            conn.close()
        except Exception:
            pass

    text = parsed["answer"]
    usage = parsed["usage"] or {}
    return text, make_usage(
        usage.get("tokens_in"), usage.get("tokens_out"), usage.get("image_tokens"),
        len(prepared["prompt"]), text, image_attachment_count(req),
    )


def _openai_url(base):
    base = base.rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    if base.endswith("/v1"):
        return base + "/chat/completions"
    return base + "/v1/chat/completions"


def call_openai(req, prepared):
    url = _openai_url(req.get("base_url") or "https://api.openai.com")
    headers = {"Authorization": "Bearer " + req["api_key"], "Content-Type": "application/json"}
    messages = [{"role": "system", "content": prepared["system"]}]
    for message in prepared["messages"]:
        messages.append({"role": message["role"], "content": message_text(message, inline_notes=True)})
    body = {"model": req["model"], "messages": messages, "stream": False}
    timeout = _timeout("AGENT_TIMEOUT_OPENAI", 120)
    conn, response, deadline = _request(url, headers, body, timeout)
    data = _finish_json(conn, response, deadline)
    try:
        choices = data.get("choices")
        content = choices[0]["message"]["content"]
        if not isinstance(content, str) or not content.strip():
            raise UpstreamFailure()
        usage = data.get("usage") if isinstance(data.get("usage"), dict) else {}
    except (KeyError, IndexError, TypeError, AttributeError):
        raise UpstreamFailure()
    text = content.strip()
    prompt_chars = len(prepared["system"]) + sum(len(message_text(m, True)) for m in prepared["messages"])
    return text, make_usage(usage.get("prompt_tokens"), usage.get("completion_tokens"),
                            usage.get("image_tokens"), prompt_chars, text, image_attachment_count(req))


def _anthropic_url(base):
    base = base.rstrip("/")
    if base.endswith("/v1/messages"):
        return base
    if base.endswith("/v1"):
        return base + "/messages"
    return base + "/v1/messages"


def call_anthropic(req, prepared):
    url = _anthropic_url(req.get("base_url") or "https://api.anthropic.com")
    headers = {
        "x-api-key": req["api_key"],
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
    }
    messages = [{"role": m["role"], "content": message_text(m, inline_notes=True)} for m in prepared["messages"]]
    body = {"model": req["model"], "max_tokens": 4096, "system": prepared["system"], "messages": messages}
    timeout = _timeout("AGENT_TIMEOUT_ANTHROPIC", 120)
    conn, response, deadline = _request(url, headers, body, timeout)
    data = _finish_json(conn, response, deadline)
    try:
        blocks = data.get("content")
        if not isinstance(blocks, list):
            raise UpstreamFailure()
        text = "".join(block.get("text", "") for block in blocks
                       if isinstance(block, dict) and block.get("type") == "text").strip()
        if not text:
            raise UpstreamFailure()
        usage = data.get("usage") if isinstance(data.get("usage"), dict) else {}
    except (TypeError, AttributeError):
        raise UpstreamFailure()
    prompt_chars = len(prepared["system"]) + sum(len(message_text(m, True)) for m in prepared["messages"])
    return text, make_usage(usage.get("input_tokens"), usage.get("output_tokens"),
                            usage.get("image_tokens"), prompt_chars, text, image_attachment_count(req))


def _google_url(base, model, api_key):
    base = base.rstrip("/")
    return f"{base}/v1beta/models/{quote(model, safe='')}:generateContent?key={quote(api_key, safe='')}"


def call_google(req, prepared):
    url = _google_url(req.get("base_url") or "https://generativelanguage.googleapis.com",
                      req["model"], req["api_key"])
    headers = {"Content-Type": "application/json"}
    contents = []
    for message in prepared["messages"]:
        role = "model" if message["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": message_text(message, inline_notes=True)}]})
    body = {
        "system_instruction": {"parts": [{"text": prepared["system"]}]},
        "contents": contents,
    }
    timeout = _timeout("AGENT_TIMEOUT_GOOGLE", 120)
    conn, response, deadline = _request(url, headers, body, timeout)
    data = _finish_json(conn, response, deadline)
    try:
        candidates = data.get("candidates")
        parts = candidates[0]["content"]["parts"]
        text = "".join(part.get("text", "") for part in parts
                       if isinstance(part, dict) and isinstance(part.get("text"), str)).strip()
        if not text:
            raise UpstreamFailure()
        usage = data.get("usageMetadata") if isinstance(data.get("usageMetadata"), dict) else {}
    except (KeyError, IndexError, TypeError, AttributeError):
        raise UpstreamFailure()
    prompt_chars = len(prepared["system"]) + sum(len(message_text(m, True)) for m in prepared["messages"])
    return text, make_usage(usage.get("promptTokenCount"), usage.get("candidatesTokenCount"),
                            usage.get("imageTokens"), prompt_chars, text, image_attachment_count(req))


def run_upstream(req, prepared):
    kind = req["provider_kind"]
    try:
        if kind == "cindy":
            return call_cindy(req, prepared)
        if kind == "openai":
            return call_openai(req, prepared)
        if kind == "anthropic":
            return call_anthropic(req, prepared)
        if kind == "google":
            return call_google(req, prepared)
        raise ApiError(422, "provider_kind must be cindy, openai, anthropic or google.")
    except ApiError:
        raise
    except UpstreamTimeout:
        raise ApiError(504, "The model provider timed out.")
    except UpstreamFailure:
        raise ApiError(502, "The model provider request could not be completed.")
    except (socket.timeout, TimeoutError):
        raise ApiError(504, "The model provider timed out.")
    except Exception:
        # Never leak exception text, URLs, headers or keys.
        raise ApiError(502, "The model provider request could not be completed.")


# --------------------------------------------------------------------------
# HTTP server
# --------------------------------------------------------------------------

class AgentHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "rulstudio-agent"
    sys_version = ""
    timeout = 30

    def log_message(self, fmt, *args):  # no default stderr access logging
        return

    def version_string(self):
        return "rulstudio-agent"

    def do_GET(self):
        self._route("GET")

    def do_POST(self):
        self._route("POST")

    def do_PUT(self):
        self._route("PUT")

    def do_DELETE(self):
        self._route("DELETE")

    def do_PATCH(self):
        self._route("PATCH")

    def do_HEAD(self):
        self._route("HEAD")

    def do_OPTIONS(self):
        self._route("OPTIONS")

    def do_TRACE(self):
        self._route("TRACE")

    def do_CONNECT(self):
        self._route("CONNECT")

    def _safe_path(self):
        return (self.path or "").split("?", 1)[0]

    def _send_json(self, status, payload, extra=None):
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            for key, value in (extra or {}).items():
                self.send_header(key, value)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def _error(self, status, message, extra=None):
        self._send_json(status, {"error": message}, extra)

    def _route(self, method):
        path = self._safe_path()
        logged = path if path in ("/health", "/v1/prompt") else "<other>"
        status = 500
        try:
            if path == "/health":
                if method != "GET":
                    status = 405
                    self._error(405, "Method not allowed.", {"Allow": "GET"})
                    return
                status = 200
                self._send_json(200, {"status": "ok", "service": "rulstudio-agent"})
                return
            if path != "/v1/prompt":
                status = 404
                self._error(404, "Not found.")
                return
            if method != "POST":
                status = 405
                self._error(405, "Method not allowed.", {"Allow": "POST"})
                return
            status = self._handle_prompt()
        except ApiError as exc:
            status = exc.status
            self._error(exc.status, exc.message)
        except Exception:
            status = 500
            self._error(500, "Internal error.")
        finally:
            LOG.info("%s %s %s", method, logged, status)

    def _authorize(self):
        token = agent_token()
        if not token:
            raise ApiError(503, "Agent authentication is not configured.")
        header = self.headers.get("Authorization") or ""
        parts = header.split(" ", 1)
        if len(parts) != 2 or parts[0].lower() != "bearer":
            raise ApiError(401, "Unauthorized.")
        provided = parts[1].strip()
        if not provided or not hmac.compare_digest(provided.encode("utf-8"), token.encode("utf-8")):
            raise ApiError(401, "Unauthorized.")

    def _read_body(self):
        transfer = self.headers.get("Transfer-Encoding")
        if transfer and transfer.strip().lower() != "identity":
            raise ApiError(400, "Use Content-Length for the request body.")
        length_header = self.headers.get("Content-Length")
        if length_header is None:
            raise ApiError(400, "Content-Length is required.")
        try:
            length = int(length_header)
        except (TypeError, ValueError):
            raise ApiError(400, "Content-Length is invalid.")
        if length < 0:
            raise ApiError(400, "Content-Length is invalid.")
        if length > MAX_BODY:
            self.close_connection = True
            raise ApiError(413, "Request body is too large.")
        try:
            body = self.rfile.read(length)
        except (OSError, ValueError):
            raise ApiError(400, "Request body could not be read.")
        if len(body) != length:
            raise ApiError(400, "Request body could not be read.")
        return body

    def _handle_prompt(self):
        self._authorize()
        body = self._read_body()
        try:
            data = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise ApiError(400, "Request body must be valid JSON.")
        if not isinstance(data, dict):
            raise ApiError(422, "Request body must be a JSON object.")
        req = validate_prompt_request(data)
        prepared = prepare_prompt(req)
        text, usage = run_upstream(req, prepared)
        self._send_json(200, {"text": text, "usage": usage, "model": req["model"]})
        return 200


class AgentServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        # Clients dropping a connection never produce a traceback or leak data.
        LOG.info("client connection closed")


def make_server(host=None, port=None):
    host = host if host is not None else os.environ.get("HOST", "127.0.0.1")
    if port is None:
        try:
            port = int(os.environ.get("PORT", "8461"))
        except ValueError:
            port = 8461
    return AgentServer((host, port), AgentHandler)


def main():
    logging.basicConfig(stream=sys.stderr, level=logging.INFO,
                        format="%(asctime)s %(name)s %(levelname)s %(message)s")
    server = make_server()
    LOG.info("listening on %s:%s", server.server_address[0], server.server_address[1])

    def stop(_signum, _frame):
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    try:
        server.serve_forever(poll_interval=0.5)
    except (KeyboardInterrupt, SystemExit):
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
