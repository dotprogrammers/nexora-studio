# Nexora Studio workspace agent (loopback `127.0.0.1:8461`)

A stateless Python 3.9+ standard-library service that turns Studio prompt requests into model
calls and returns plain text plus token usage. It binds `127.0.0.1:8461` (`PORT` env), writes no
files, keeps no cross-project state, and never logs prompt text, `api_key` or `Authorization`.

## Contract

- `GET /health` — public. `200 {"status":"ok","service":"nexora-agent"}` (no versions/secrets).
- `POST /v1/prompt` — requires `Authorization: Bearer <AGENT_TOKEN>` (constant-time compare;
  token from env or `/etc/nexora-agent/agent.env`). `401` otherwise; `503` if unauthenticated
  policy is unconfigured. Other paths `404`; other methods `405` (with `Allow`).
- Body limit 1 MiB (`413`); invalid JSON `400`; non-object or schema violations `422`.
- Upstream failures are bounded: `502` for bad/refused upstreams, `504` for timeouts, `503` for
  missing configuration. Error bodies are always `{"error": "<safe static message>"}`.

Request JSON:

| Field | Rules |
| --- | --- |
| `project_id` | required, 1–200 visible chars |
| `project_name?` | 0–200 chars |
| `workspace_context?` | object `{name?, stage?, brief?, services?: [{id, stack}] or strings, revision?}` |
| `session_id?` | 0–200 chars (echoed nowhere; stateless) |
| `model` | required, 1–200 chars |
| `provider_kind?` | `cindy` (default) · `openai` · `anthropic` · `google` |
| `base_url?` | http/https URL, no embedded credentials; optional; defaults exist for openai/anthropic/google |
| `api_key?` | required (non-empty) for openai/anthropic/google |
| `messages` | 1–40 `{role: user|assistant, text ≤30000, attachments?: [{name, kind, size}]}`; last role must be `user`; total text ≤400000 chars |

Response `200`: `{"text": str, "usage": {"tokens_in": int, "tokens_out": int, "image_tokens": int}, "model": str}`.
`image_tokens` defaults to `256 × image attachments in the last user message` when upstream reports none.

## Prompt building

System lines: `You are the project workspace agent for Nexora Studio.` · project name/id ·
workspace context digest (name, stage, brief excerpt ≤1200 chars, blueprint services list,
revision) · `Stay within this project and workspace; never invent completed work; keep replies
concise and practical.` Prior turns render as `User:` / `Assistant:` lines with attachment notes
`[image: name]` / `[document: name]`; the final user message ends the prompt. Oldest turns are
dropped first so the full prompt stays ≤20000 characters (a too-long final message is truncated).

## Upstream routing

- **cindy** (default): bridges to the Studio private Cindy Host (`CINDY_HOST_URL`, default
  `http://127.0.0.1:3456`, `CINDY_HOST_TOKEN`, `CINDY_HOST_INSTANCE`; falls back to
  `<profile>/host-endpoint.json` + `host-api-token`, profile dir overridable via
  `CINDY_PROFILE_DIR`). `POST /api/providers {}` with `Authorization: Bearer` and
  `x-cindy-host-instance`; selects the model from connected providers with agent-kind priority
  `codex`, `claude-code`, `pi` (`422` if unavailable); then `POST /chat` with
  `{sessionId, clientId, model, agentKind, prompt}`, requiring `200 text/event-stream`.
  SSE parses the `session`/`text`/`done`/`error` events and terminal `event: end` handshake like
  `harness/runtime/review.py`, with a 150s socket/deadline budget (`AGENT_TIMEOUT_CINDY`).
- **openai**: URL normalized (`…/chat/completions` as-is, `…/v1` + `/chat/completions`, else
  `…/v1/chat/completions`); `Authorization: Bearer`, `{model, messages, stream:false}`; timeout 120s.
- **anthropic**: `{base}/v1/messages`, `x-api-key`, `anthropic-version: 2023-06-01`,
  `{model, max_tokens:4096, system, messages}`; timeout 120s.
- **google**: `{base}/v1beta/models/{quoted model}:generateContent?key=…`,
  `{system_instruction, contents}` with roles `user`/`model`; timeout 120s.

`AGENT_TIMEOUT_*` overrides exist only for local tests. No real provider is called by the test suite.

## Tests

```bash
python3 -B -m unittest discover -s agent -p 'test_*.py'
```

Loopback fakes mirror the Cindy host (`/api/providers` + `/chat` SSE) and each direct provider;
the suite covers health, auth, routing/methods, body limit, validation bounds, prompt
context/trimming, SSE parsing and usage, provider routing headers/URLs/bodies, error mapping
(`422/502/504/503`), config fallbacks and secret-free logs/errors.

## Deployment assets

- `infra/nexora-agent.service` — dedicated `nexoragent` user, `MemoryMax=512M`, hardened filesystem.
- `infra/agent-install.sh` — installs the service and `/etc/nexora-agent/agent.env`, then sets
  `AGENT_URL=http://127.0.0.1:8461` and the matching `AGENT_TOKEN` in the Studio env
  (`/etc/nexora/app.env`). The private Cindy host is optional: without it the `cindy` provider
  answers `503` and the direct providers keep working.

The Studio API runs on the same host and calls the agent over loopback, so no public agent
hostname, nginx vhost or certificate is needed.
