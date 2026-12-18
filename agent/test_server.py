#!/usr/bin/env python3
"""Offline tests for the Studio workspace agent.

Run: python3 -B -m unittest discover -s agent -p 'test_*.py'
All upstreams are loopback fakes; no real provider, network or account is used.
"""
import copy
import http.client
import json
import logging
import os
import socket
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import server

TOKEN = "test-agent-token-xyz"
KEY = "sk-test-secret-key-sentinel-123456"
CINDY_TOKEN = "cindy-host-token-sentinel"
INSTANCE = "11111111-2222-3333-4444-555555555555"
ENV_KEYS = [k for k in os.environ if k.startswith(("AGENT_", "CINDY_"))] + [
    "AGENT_TOKEN", "CINDY_HOST_URL", "CINDY_HOST_TOKEN", "CINDY_HOST_INSTANCE",
    "CINDY_PROFILE_DIR", "AGENT_ENV_FILE", "AGENT_TIMEOUT_CINDY",
    "AGENT_TIMEOUT_OPENAI", "AGENT_TIMEOUT_ANTHROPIC", "AGENT_TIMEOUT_GOOGLE",
]


def send_json(handler, status, payload):
    data = json.dumps(payload).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)


class FakeUpstream:
    """Loopback HTTP server recording requests and delegating to callback(handler, body, fake)."""

    def __init__(self, callback):
        self.records = []
        self.callback = callback
        outer = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args):
                return

            def do_POST(self):
                length = int(self.headers.get("Content-Length", "0"))
                body = self.rfile.read(length) if length else b""
                record = {
                    "method": "POST",
                    "path": self.path,
                    "headers": {k.lower(): v for k, v in self.headers.items()},
                    "body": body,
                }
                outer.records.append(record)
                try:
                    outer.callback(self, body, outer)
                except (BrokenPipeError, ConnectionResetError, OSError):
                    pass

            do_GET = do_POST

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        self.server.handle_error = lambda request, client_address: None
        self.port = self.server.server_address[1]
        self.url = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        self.thread.start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


class AgentTestCase(unittest.TestCase):
    def setUp(self):
        self._saved_env = {k: os.environ.get(k) for k in ENV_KEYS}
        for key in ENV_KEYS:
            os.environ.pop(key, None)
        os.environ["AGENT_TOKEN"] = TOKEN
        os.environ["AGENT_ENV_FILE"] = "/nonexistent/agent.env"
        os.environ["CINDY_PROFILE_DIR"] = "/nonexistent/profile"
        self.upstreams = []
        self.srv = server.make_server("127.0.0.1", 0)
        self.port = self.srv.server_address[1]
        self.thread = threading.Thread(target=self.srv.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        self.thread.start()
        self.log_records = []
        self._log_handler = logging.Handler()
        self._log_handler.emit = lambda record: self.log_records.append(record.getMessage())
        server.LOG.addHandler(self._log_handler)
        server.LOG.setLevel(logging.INFO)

    def tearDown(self):
        server.LOG.removeHandler(self._log_handler)
        self.srv.shutdown()
        self.srv.server_close()
        for fake in self.upstreams:
            fake.close()
        for key in ENV_KEYS:
            if self._saved_env[key] is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = self._saved_env[key]

    def fake(self, callback):
        fake = FakeUpstream(callback)
        self.upstreams.append(fake)
        return fake

    def call(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        hdrs = dict(headers or {})
        data = None
        if body is not None:
            data = body if isinstance(body, (bytes, bytearray)) else json.dumps(body).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
        conn.request(method, path, body=data, headers=hdrs)
        response = conn.getresponse()
        raw = response.read()
        conn.close()
        parsed = json.loads(raw.decode("utf-8")) if raw else None
        return response.status, dict(response.getheaders()), parsed

    def prompt(self, **overrides):
        base = {
            "project_id": "fieldwork",
            "project_name": "Fieldwork",
            "model": "gpt-5.6-luna",
            "messages": [{"role": "user", "text": "What should we build first?"}],
        }
        base.update(overrides)
        return base

    def auth(self, token=TOKEN):
        return {"Authorization": "Bearer " + token}

    def post(self, payload, token=TOKEN):
        return self.call("POST", "/v1/prompt", payload, self.auth(token))

    def all_logs(self):
        return "\n".join(self.log_records)


class HealthAndRoutingTest(AgentTestCase):
    def test_health_is_public_and_minimal(self):
        status, headers, body = self.call("GET", "/health")
        self.assertEqual(status, 200)
        self.assertEqual(body, {"status": "ok", "service": "rulstudio-agent"})
        self.assertEqual(set(body), {"status", "service"})
        self.assertIn("application/json", headers.get("Content-Type", ""))
        self.assertNotIn("Python", headers.get("Server", ""))

    def test_auth_rejections_and_constant_time_path(self):
        payload = self.prompt()
        self.assertEqual(self.call("POST", "/v1/prompt", payload)[0], 401)
        self.assertEqual(self.call("POST", "/v1/prompt", payload, {"Authorization": TOKEN})[0], 401)
        self.assertEqual(self.call("POST", "/v1/prompt", payload, {"Authorization": "Basic abc"})[0], 401)
        self.assertEqual(self.post(payload, token="wrong-token")[0], 401)
        # Valid auth reaches validation (422) rather than 401.
        self.assertEqual(self.post({"project_id": "x"})[0], 422)
        # Health stays public without auth.
        self.assertEqual(self.call("GET", "/health")[0], 200)

    def test_missing_agent_token_is_503(self):
        os.environ.pop("AGENT_TOKEN")
        status, _, body = self.post(self.prompt())
        self.assertEqual(status, 503)
        self.assertEqual(set(body), {"error"})

    def test_unknown_paths_and_methods(self):
        self.assertEqual(self.call("GET", "/nope")[0], 404)
        self.assertEqual(self.call("POST", "/v1/other", {})[0], 404)
        status, headers, _ = self.call("GET", "/v1/prompt")
        self.assertEqual(status, 405)
        self.assertEqual(headers.get("Allow"), "POST")
        status, headers, _ = self.call("POST", "/health", {})
        self.assertEqual(status, 405)
        self.assertEqual(headers.get("Allow"), "GET")
        self.assertEqual(self.call("PUT", "/v1/prompt", {})[0], 405)
        self.assertEqual(self.call("DELETE", "/health")[0], 405)

    def test_body_over_one_megabyte_is_413(self):
        sock = socket.create_connection(("127.0.0.1", self.port), timeout=10)
        request = (
            "POST /v1/prompt HTTP/1.1\r\n"
            f"Host: 127.0.0.1:{self.port}\r\n"
            "Authorization: Bearer " + TOKEN + "\r\n"
            "Content-Type: application/json\r\n"
            "Content-Length: " + str(1024 * 1024 + 1) + "\r\n\r\n"
        ).encode()
        sock.sendall(request)
        chunks = []
        while True:
            part = sock.recv(4096)
            if not part:
                break
            chunks.append(part)
        sock.close()
        response = b"".join(chunks).decode("utf-8", errors="replace")
        self.assertTrue(response.startswith("HTTP/1.1 413"), response[:60])
        self.assertIn('"error"', response)

    def test_invalid_json_and_non_object_bodies(self):
        status, _, body = self.call("POST", "/v1/prompt", b"{not-json", self.auth())
        self.assertEqual(status, 400)
        self.assertEqual(set(body), {"error"})
        status, _, body = self.post([1, 2, 3])
        self.assertEqual(status, 422)
        self.assertEqual(set(body), {"error"})
        status, _, body = self.call("POST", "/v1/prompt", b"\xff\xfe", self.auth())
        self.assertEqual(status, 400)


class ValidationTest(AgentTestCase):
    def assert_422(self, payload):
        status, _, body = self.post(payload)
        self.assertEqual(status, 422, body)
        self.assertEqual(set(body), {"error"})

    def test_field_validation(self):
        self.assert_422(self.prompt(project_id=""))
        self.assert_422(self.prompt(project_id="x" * 201))
        self.assert_422(self.prompt(model=""))
        self.assert_422(self.prompt(model="m" * 201))
        self.assert_422(self.prompt(provider_kind="other"))
        self.assert_422(self.prompt(messages=[]))
        self.assert_422(self.prompt(messages="hi"))
        self.assert_422(self.prompt(messages=[{"role": "system", "text": "x"}]))
        self.assert_422(self.prompt(messages=[{"role": "assistant", "text": "x"}]))
        self.assert_422(self.prompt(messages=[{"role": "user", "text": "x" * 30001}]))
        self.assert_422(self.prompt(messages=[{"role": "user", "text": "   "}]))
        self.assert_422(self.prompt(messages=[{"role": "user", "text": 5}]))
        self.assert_422(self.prompt(messages=[
            {"role": "user", "text": "a"}, {"role": "assistant", "text": "b"}]))
        # 41 messages exceeds the bound.
        self.assert_422(self.prompt(messages=[{"role": "user", "text": "a"}] * 41))
        # Total chars above 400000 (15 * 30000 = 450000, within 40 messages).
        many = [{"role": "user" if i % 2 == 0 else "assistant", "text": "x" * 30000} for i in range(14)]
        many.append({"role": "user", "text": "x" * 30000})
        self.assert_422(self.prompt(messages=many))
        # Bad attachments and workspace context.
        self.assert_422(self.prompt(messages=[{"role": "user", "text": "x", "attachments": [{"name": "a", "kind": "image", "size": -1}]}]))
        self.assert_422(self.prompt(messages=[{"role": "user", "text": "x", "attachments": "nope"}]))
        self.assert_422(self.prompt(workspace_context="nope"))
        # Provider-specific key/url validation.
        self.assert_422(self.prompt(provider_kind="openai"))
        self.assert_422(self.prompt(provider_kind="openai", api_key=KEY, base_url="http://user:pass@127.0.0.1:1"))
        self.assert_422(self.prompt(provider_kind="openai", api_key=KEY, base_url="ftp://example.test"))
        self.assert_422(self.prompt(api_key=["x"]))

    def test_exactly_forty_messages_within_char_budget_accepted(self):
        os.environ.update({"CINDY_HOST_URL": "http://127.0.0.1:1", "CINDY_HOST_TOKEN": CINDY_TOKEN,
                           "CINDY_HOST_INSTANCE": INSTANCE})
        msgs = []
        for i in range(39):
            msgs.append({"role": "user" if i % 2 == 0 else "assistant", "text": "turn " + str(i)})
        msgs.append({"role": "user", "text": "final question"})
        self.assertEqual(len(msgs), 40)
        # Passes validation; upstream connection fails with 502, not 422.
        status, _, body = self.post(self.prompt(messages=msgs))
        self.assertEqual(status, 502, body)


class FakeCindy(AgentTestCase):
    def setUp(self):
        super().setUp()
        self.catalog = {
            "providers": [
                {"id": "xd", "connected": True, "models": {
                    "codex": [{"id": "gpt-5.6-luna", "availability": "available"}],
                    "claude-code": [{"id": "claude-x", "availability": "available"}],
                    "pi": [{"id": "pi-model", "availability": "available"}],
                }},
                {"id": "other", "connected": False, "models": {
                    "codex": [{"id": "hidden-model", "availability": "available"}]}},
                {"id": "third", "connected": True, "models": {
                    "claude-code": [{"id": "shared-model", "availability": "available"}],
                    "pi": [{"id": "shared-model", "availability": "available"}],
                    "codex": [{"id": "shared-model", "availability": "unavailable"}],
                }},
            ]
        }
        self.done_usage = {"prompt_tokens": 31, "completion_tokens": 12}
        self.done_extra = {}
        self.mode = "ok"
        self.delay = 0
        self.cindy = self.fake(self.cindy_handler)
        os.environ.update({
            "CINDY_HOST_URL": self.cindy.url,
            "CINDY_HOST_TOKEN": CINDY_TOKEN,
            "CINDY_HOST_INSTANCE": INSTANCE,
        })

    def cindy_handler(self, handler, body, fake):
        if self.delay:
            time.sleep(self.delay)
        if self.mode == "catalog-500":
            send_json(handler, 500, {"error": "boom"})
            return
        if handler.path == "/api/providers":
            send_json(handler, 200, self.catalog)
            return
        if handler.path == "/chat":
            request = json.loads(body.decode("utf-8"))
            sid, cid = request["sessionId"], request["clientId"]
            if self.mode == "http-500":
                send_json(handler, 500, {"error": "upstream broke " + KEY})
                return
            if self.mode == "no-content-type":
                send_json(handler, 200, {"text": "wrong"})
                return
            handler.send_response(200)
            handler.send_header("Content-Type", "text/event-stream")
            handler.send_header("Connection", "close")
            handler.end_headers()
            events = [
                {"sessionId": sid, "type": "session", "clientId": cid},
                {"sessionId": sid, "type": "text", "inputClientId": cid,
                 "data": {"isFinal": True, "phase": "final_answer", "text": "First answer."}},
                {"sessionId": sid, "type": "done", "inputClientId": cid,
                 "data": {"status": "completed", "usage": self.done_usage, **self.done_extra}},
            ]
            if self.mode == "declined":
                events = [
                    {"sessionId": sid, "type": "session", "clientId": cid},
                    {"sessionId": sid, "inputClientId": cid, "type": "error",
                     "data": {"isTerminal": True, "message": "no budget"}},
                ]
            if self.mode == "truncated":
                events = events[:1]
            payload = b""
            for event in events:
                payload += b"data: " + json.dumps(event).encode() + b"\n\n"
            if self.mode not in ("declined", "truncated"):
                payload += b'event: end\ndata: {"ok":true}\n\n'
            handler.wfile.write(payload)
            handler.wfile.flush()
            handler.close_connection = True
            return
        send_json(handler, 404, {})

    def chat_record(self):
        records = [r for r in self.cindy.records if r["path"] == "/chat"]
        self.assertTrue(records)
        return records[-1]

    def test_cindy_happy_path_prompt_context_history_priority_and_usage(self):
        payload = self.prompt(
            session_id="studio-session-9",
            workspace_context={
                "name": "Fieldwork delivery",
                "stage": "G2 build",
                "brief": "Collect field observations offline. " + "x" * 2000,
                "services": [{"id": "identity", "stack": "php"}, {"id": "media", "stack": "go"}],
                "revision": 7,
            },
            messages=[
                {"role": "user", "text": "Earlier question about sync",
                 "attachments": [{"name": "wireframe.png", "kind": "image", "size": 1200},
                                 {"name": "spec.pdf", "kind": "document", "size": 5000}]},
                {"role": "assistant", "text": "Earlier answer."},
                {"role": "user", "text": "Now show the plan",
                 "attachments": [{"name": "screen.png", "kind": "image", "size": 800},
                                 {"name": "detail.png", "kind": "image", "size": 900}]},
            ],
        )
        status, _, body = self.post(payload)
        self.assertEqual(status, 200, body)
        self.assertEqual(set(body), {"text", "usage", "model"})
        self.assertEqual(body["text"], "First answer.")
        self.assertEqual(body["model"], "gpt-5.6-luna")
        self.assertEqual(body["usage"], {"tokens_in": 31, "tokens_out": 12, "image_tokens": 512})

        providers = [r for r in self.cindy.records if r["path"] == "/api/providers"]
        self.assertEqual(len(providers), 1)
        self.assertEqual(providers[0]["headers"]["authorization"], "Bearer " + CINDY_TOKEN)
        self.assertEqual(providers[0]["headers"]["x-cindy-host-instance"], INSTANCE)
        self.assertEqual(providers[0]["headers"]["content-type"], "application/json")

        chats = [r for r in self.cindy.records if r["path"] == "/chat"]
        self.assertEqual(len(chats), 1)
        chat = chats[0]
        self.assertEqual(chat["headers"]["authorization"], "Bearer " + CINDY_TOKEN)
        self.assertEqual(chat["headers"]["x-cindy-host-instance"], INSTANCE)
        sent = json.loads(chat["body"].decode("utf-8"))
        self.assertEqual(sent["model"], "gpt-5.6-luna")
        self.assertEqual(sent["agentKind"], "codex")  # priority over claude-code/pi
        self.assertEqual(set(sent), {"sessionId", "clientId", "model", "agentKind", "prompt"})
        prompt = sent["prompt"]
        self.assertLessEqual(len(prompt), 20000)
        for needle in [
            "You are the project workspace agent for Riseup Labs Studio.",
            "Project: Fieldwork (fieldwork)",
            "- Name: Fieldwork delivery",
            "- Stage: G2 build",
            "- Brief excerpt: Collect field observations offline.",
            "- Blueprint services: identity (php), media (go)",
            "- Revision: 7",
            "Stay within this project and workspace; never invent completed work; keep replies concise and practical.",
            "User: Earlier question about sync [image: wireframe.png] [document: spec.pdf]",
            "Assistant: Earlier answer.",
            "User: Now show the plan [image: screen.png] [image: detail.png]",
        ]:
            self.assertIn(needle, prompt)
        self.assertTrue(prompt.rstrip().endswith("[image: detail.png]"))

    def test_agent_kind_priority_falls_through_to_next_available(self):
        # shared-model is unavailable on codex, available on claude-code and pi -> claude-code.
        status, _, body = self.post(self.prompt(model="shared-model"))
        self.assertEqual(status, 200, body)
        self.assertEqual(json.loads(self.chat_record()["body"])["agentKind"], "claude-code")
        self.assertEqual(self.post(self.prompt(model="pi-model"))[0], 200)
        self.assertEqual(json.loads(self.chat_record()["body"])["agentKind"], "pi")

    def test_model_unavailable_is_422_without_chat_call(self):
        for model in ("hidden-model", "missing-model"):
            status, _, body = self.post(self.prompt(model=model))
            self.assertEqual(status, 422, body)
            self.assertEqual(set(body), {"error"})
        self.assertEqual([r for r in self.cindy.records if r["path"] == "/chat"], [])

    def test_usage_falls_back_to_estimates_when_upstream_has_no_counts(self):
        self.done_usage = {"total_tokens": 99}
        status, _, body = self.post(self.prompt(messages=[{"role": "user", "text": "Hello world"}]))
        self.assertEqual(status, 200, body)
        prompt = json.loads(self.chat_record()["body"])["prompt"]
        self.assertEqual(body["usage"]["tokens_in"], (len(prompt) + 3) // 4)
        self.assertEqual(body["usage"]["tokens_out"], (len("First answer.") + 3) // 4)
        self.assertEqual(body["usage"]["image_tokens"], 0)

    def test_done_result_text_overrides_text_event(self):
        self.done_extra = {"result": "Final result text."}
        status, _, body = self.post(self.prompt())
        self.assertEqual(status, 200, body)
        self.assertEqual(body["text"], "Final result text.")

    def test_upstream_failures_map_to_502_504_without_leaking(self):
        self.mode = "catalog-500"
        status, _, body = self.post(self.prompt())
        self.assertEqual(status, 502)
        self.assertEqual(set(body), {"error"})
        self.assertNotIn(KEY, json.dumps(body))

        self.mode = "http-500"
        status, _, body = self.post(self.prompt())
        self.assertEqual(status, 502)
        self.assertNotIn(KEY, json.dumps(body))
        self.assertNotIn(KEY, self.all_logs())
        self.assertNotIn(CINDY_TOKEN, self.all_logs())

        self.mode = "no-content-type"
        self.assertEqual(self.post(self.prompt())[0], 502)

        self.mode = "declined"
        self.assertEqual(self.post(self.prompt())[0], 502)

        self.mode = "truncated"
        self.assertEqual(self.post(self.prompt())[0], 502)

        # Upstream unreachable (closed port) -> 502.
        os.environ["CINDY_HOST_URL"] = "http://127.0.0.1:1"
        self.assertEqual(self.post(self.prompt())[0], 502)

    def test_upstream_timeout_is_504(self):
        os.environ["AGENT_TIMEOUT_CINDY"] = "0.3"
        self.delay = 1.5
        started = time.monotonic()
        status, _, body = self.post(self.prompt())
        elapsed = time.monotonic() - started
        self.assertEqual(status, 504, body)
        self.assertEqual(set(body), {"error"})
        self.assertLess(elapsed, 1.2)

    def test_cindy_configuration_missing_is_503(self):
        os.environ.pop("CINDY_HOST_TOKEN")
        status, _, body = self.post(self.prompt())
        self.assertEqual(status, 503)
        self.assertEqual(set(body), {"error"})

    def test_prompt_trims_oldest_turns_to_budget(self):
        msgs = [{"role": "user" if i % 2 == 0 else "assistant", "text": f"OLD{i}:" + "z" * 29000}
                for i in range(13)]
        msgs[-1] = {"role": "user", "text": "LATEST-MARKER " + "q" * 29000}
        # total chars under 400000: 13*~29000 = ~377000
        status, _, body = self.post(self.prompt(messages=msgs))
        self.assertEqual(status, 200, body)
        prompt = json.loads(self.chat_record()["body"])["prompt"]
        self.assertLessEqual(len(prompt), 20000)
        self.assertIn("LATEST-MARKER", prompt)
        self.assertNotIn("OLD0:", prompt)
        self.assertIn("Stay within this project and workspace", prompt)


class OtherProvidersTest(AgentTestCase):
    def test_openai_happy_path_url_header_and_body(self):
        received = {}

        def callback(handler, body, fake):
            if handler.path.endswith("/chat/completions"):
                received["body"] = json.loads(body.decode("utf-8"))
                send_json(handler, 200, {
                    "choices": [{"message": {"content": "OpenAI reply."}}],
                    "usage": {"prompt_tokens": 21, "completion_tokens": 9},
                })
            else:
                send_json(handler, 404, {})

        fake = self.fake(callback)
        payload = self.prompt(
            provider_kind="openai", model="gpt-x", api_key=KEY, base_url=fake.url + "/v1",
            messages=[
                {"role": "user", "text": "First", "attachments": [{"name": "a.png", "kind": "image", "size": 1}]},
                {"role": "assistant", "text": "Answer"},
                {"role": "user", "text": "Second"},
            ],
        )
        status, _, body = self.post(payload)
        self.assertEqual(status, 200, body)
        self.assertEqual(body["text"], "OpenAI reply.")
        self.assertEqual(body["usage"], {"tokens_in": 21, "tokens_out": 9, "image_tokens": 0})
        self.assertEqual(received["body"]["model"], "gpt-x")
        self.assertIs(received["body"]["stream"], False)
        roles = [m["role"] for m in received["body"]["messages"]]
        self.assertEqual(roles, ["system", "user", "assistant", "user"])
        self.assertIn("Riseup Labs Studio", received["body"]["messages"][0]["content"])
        self.assertEqual(received["body"]["messages"][1]["content"], "First [image: a.png]")
        self.assertEqual(received["body"]["messages"][3]["content"], "Second")
        record = fake.records[-1]
        self.assertEqual(record["path"], "/v1/chat/completions")
        self.assertEqual(record["headers"]["authorization"], "Bearer " + KEY)
        self.assertEqual(record["headers"]["content-type"], "application/json")

        # Base URL ending in /v1/chat/completions is used as-is.
        self.post(self.prompt(provider_kind="openai", model="gpt-x", api_key=KEY,
                              base_url=fake.url + "/v1/chat/completions"))
        self.assertEqual(fake.records[-1]["path"], "/v1/chat/completions")
        # Base URL without a suffix gets /v1/chat/completions appended.
        self.post(self.prompt(provider_kind="openai", model="gpt-x", api_key=KEY, base_url=fake.url))
        self.assertEqual(fake.records[-1]["path"], "/v1/chat/completions")

    def test_anthropic_happy_path_headers_and_parse(self):
        received = {}

        def callback(handler, body, fake):
            if handler.path == "/v1/messages":
                received["body"] = json.loads(body.decode("utf-8"))
                send_json(handler, 200, {
                    "content": [{"type": "text", "text": "Part one. "}, {"type": "text", "text": "Part two."},
                                {"type": "tool_use", "id": "t"}],
                    "usage": {"input_tokens": 44, "output_tokens": 17},
                })
            else:
                send_json(handler, 404, {})

        fake = self.fake(callback)
        status, _, body = self.post(self.prompt(
            provider_kind="anthropic", model="claude-test", api_key=KEY, base_url=fake.url,
            messages=[
                {"role": "user", "text": "one", "attachments": [{"name": "doc.pdf", "kind": "document", "size": 2}]},
                {"role": "assistant", "text": "two"},
                {"role": "user", "text": "three"},
            ],
        ))
        self.assertEqual(status, 200, body)
        self.assertEqual(body["text"], "Part one. Part two.")
        self.assertEqual(body["usage"], {"tokens_in": 44, "tokens_out": 17, "image_tokens": 0})
        record = fake.records[-1]
        self.assertEqual(record["path"], "/v1/messages")
        self.assertEqual(record["headers"]["x-api-key"], KEY)
        self.assertEqual(record["headers"]["anthropic-version"], "2023-06-01")
        self.assertEqual(record["headers"]["content-type"], "application/json")
        self.assertEqual(received["body"]["model"], "claude-test")
        self.assertEqual(received["body"]["max_tokens"], 4096)
        self.assertIn("Riseup Labs Studio", received["body"]["system"])
        self.assertEqual([m["role"] for m in received["body"]["messages"]], ["user", "assistant", "user"])
        self.assertEqual(received["body"]["messages"][0]["content"], "one [document: doc.pdf]")

    def test_google_happy_path_url_body_and_parse(self):
        received = {}

        def callback(handler, body, fake):
            if ":generateContent" in handler.path:
                received["body"] = json.loads(body.decode("utf-8"))
                send_json(handler, 200, {
                    "candidates": [{"content": {"parts": [{"text": "Gemini "}, {"text": "reply."}]}}],
                    "usageMetadata": {"promptTokenCount": 33, "candidatesTokenCount": 8},
                })
            else:
                send_json(handler, 404, {})

        fake = self.fake(callback)
        status, _, body = self.post(self.prompt(
            provider_kind="google", model="gemini test/model", api_key=KEY, base_url=fake.url,
            messages=[
                {"role": "user", "text": "one"},
                {"role": "assistant", "text": "two"},
                {"role": "user", "text": "three", "attachments": [{"name": "pic.png", "kind": "image", "size": 3}]},
            ],
        ))
        self.assertEqual(status, 200, body)
        self.assertEqual(body["text"], "Gemini reply.")
        self.assertEqual(body["usage"], {"tokens_in": 33, "tokens_out": 8, "image_tokens": 256})
        record = fake.records[-1]
        self.assertEqual(record["path"],
                         "/v1beta/models/gemini%20test%2Fmodel:generateContent?key=" + KEY)
        self.assertTrue(received["body"]["system_instruction"]["parts"][0]["text"]
                        .startswith("You are the project workspace agent for Riseup Labs Studio."))
        self.assertEqual([c["role"] for c in received["body"]["contents"]], ["user", "model", "user"])
        self.assertEqual(received["body"]["contents"][2]["parts"][0]["text"], "three [image: pic.png]")

    def test_provider_errors_never_leak_key_or_url(self):
        def callback(handler, body, fake):
            send_json(handler, 500, {"error": "echo " + KEY})

        fake = self.fake(callback)
        for kind, model in (("openai", "gpt-x"), ("anthropic", "claude-test"), ("google", "gemini-pro")):
            status, _, body = self.post(self.prompt(
                provider_kind=kind, model=model, api_key=KEY, base_url=fake.url))
            self.assertEqual(status, 502, body)
            self.assertEqual(set(body), {"error"})
            self.assertNotIn(KEY, json.dumps(body))
            self.assertNotIn(KEY, self.all_logs())
        self.assertNotIn(KEY, self.all_logs())
        # Upstream down -> 502.
        status, _, body = self.post(self.prompt(
            provider_kind="anthropic", model="claude-test", api_key=KEY, base_url="http://127.0.0.1:1"))
        self.assertEqual(status, 502)
        self.assertNotIn(KEY, json.dumps(body))
        self.assertNotIn(KEY, self.all_logs())

    def test_provider_timeout_is_504(self):
        def slow(handler, body, fake):
            time.sleep(1.5)
            send_json(handler, 200, {"choices": [{"message": {"content": "late"}}]})

        fake = self.fake(slow)
        os.environ["AGENT_TIMEOUT_OPENAI"] = "0.3"
        status, _, body = self.post(self.prompt(
            provider_kind="openai", model="gpt-x", api_key=KEY, base_url=fake.url))
        self.assertEqual(status, 504, body)
        self.assertNotIn(KEY, json.dumps(body))


class ConfigFallbackTest(AgentTestCase):
    def test_env_file_fallback_for_token_and_cindy(self):
        with tempfile.TemporaryDirectory() as tmp:
            env_file = Path(tmp) / "agent.env"
            env_file.write_text(
                "AGENT_TOKEN=file-token-value\n"
                "CINDY_HOST_TOKEN=file-cindy-token\n"
                "CINDY_HOST_INSTANCE=file-instance\n"
                "CINDY_HOST_URL=http://127.0.0.1:1\n"
            )
            os.environ.pop("AGENT_TOKEN")
            os.environ["AGENT_ENV_FILE"] = str(env_file)
            # File token authenticates; accepted token then fails upstream (502), wrong token 401.
            self.assertEqual(self.call("POST", "/v1/prompt", self.prompt())[0], 401)
            status, _, body = self.post(self.prompt(), token="file-token-value")
            self.assertEqual(status, 502, body)

    def test_profile_dir_fallback_when_env_missing(self):
        def callback(handler, body, fake):
            if handler.path == "/api/providers":
                send_json(handler, 200, {"providers": [{"id": "xd", "connected": True, "models": {
                    "pi": [{"id": "pi-model", "availability": "available"}]}}]})
                return
            sid = json.loads(body)["sessionId"]
            cid = json.loads(body)["clientId"]
            handler.send_response(200)
            handler.send_header("Content-Type", "text/event-stream")
            handler.send_header("Connection", "close")
            handler.end_headers()
            events = [
                {"sessionId": sid, "type": "session", "clientId": cid},
                {"sessionId": sid, "type": "text", "inputClientId": cid,
                 "data": {"isFinal": True, "phase": "final_answer", "text": "Profile reply."}},
                {"sessionId": sid, "type": "done", "inputClientId": cid,
                 "data": {"status": "completed", "usage": {"prompt_tokens": 3, "completion_tokens": 2}}},
            ]
            handler.wfile.write(b"".join(b"data: " + json.dumps(e).encode() + b"\n\n" for e in events)
                                + b'event: end\ndata: {}\n\n')
            handler.wfile.flush()
            handler.close_connection = True

        cindy2 = self.fake(callback)
        with tempfile.TemporaryDirectory() as tmp:
            profile = Path(tmp)
            (profile / "host-endpoint.json").write_text(
                json.dumps({"pid": 1, "baseUrl": cindy2.url, "instanceId": "profile-instance"}))
            (profile / "host-api-token").write_text("profile-token\n")
            os.environ["CINDY_PROFILE_DIR"] = str(profile)
            status, _, body = self.post(self.prompt(model="pi-model"))
            self.assertEqual(status, 200, body)
            self.assertEqual(body["text"], "Profile reply.")
            record = cindy2.records[0]
            self.assertEqual(record["headers"]["authorization"], "Bearer profile-token")
            self.assertEqual(record["headers"]["x-cindy-host-instance"], "profile-instance")

    def test_logs_never_contain_prompt_text_or_secrets(self):
        status, _, _ = self.post(self.prompt(
            provider_kind="openai", api_key=KEY, base_url="http://127.0.0.1:1",
            messages=[{"role": "user", "text": "SECRET-PROMPT-CONTENT"}]), token=TOKEN)
        self.assertEqual(status, 502)
        logs = self.all_logs()
        for secret in (KEY, "SECRET-PROMPT-CONTENT", TOKEN, CINDY_TOKEN):
            self.assertNotIn(secret, logs)


if __name__ == "__main__":
    unittest.main()
