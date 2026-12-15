# Connector approval gate & Figma intake (offline)

Tested, project-bound, approval-gated connector layer with receipts.
**No live calls.** Credentials stay in Admin (encrypted); this layer
consumes only a capability descriptor `{"configured": bool}` — it never
sees, stores or transmits a real secret. Python 3.9 standard library
only; no network, no installs.

## Files

| File | Purpose |
| --- | --- |
| `connectors.json` | Registry: 10 connectors with exact Studio ids |
| `check.py` | Approval gate CLI (`--connector --action --project --scope --approval`) |
| `figma.py` | Offline synthetic Figma descriptor intake |
| `fixtures/` | Synthetic `.example.invalid` fixtures (scope, Figma descriptor) |
| `test_connectors.py` | `unittest` allow/deny matrix (20 tests) |

Run tests:

```sh
python3 -m unittest discover -s delivery/connectors -v
```

## Connector registry

Ids reuse the Studio source of truth exactly
(`api/app/AdminControl.php` `CONNECTORS`, mirrored in
`web/src/demo-data/studio.mjs`):

`github`, `figma`, `apifox`, `google-drive`, `google-sheets`, `gmail`,
`google-play`, `app-store`, `elevenlabs`, `device-simulator`.

Each entry: `{label, kind, capabilities[], required_scopes[],
credential_fields[] (names only), receipt_required: true}`.
`credential_fields` names the fields Admin holds encrypted — values never
appear here.

## Gate contract (`check.py`)

```sh
python3 delivery/connectors/check.py --connector github --action repo.read \
  --project demo-project-1 --scope SCOPE.json --approval APPROVAL.json \
  [--as-of TS] [--out RECEIPT.json] [--receipt-dir DIR]
```

Exit `0` = allow, `1` = deny. **Deny-by-default**: malformed files,
unknown connector/capability, missing scope, missing/expired/tampered
approval and missing credential descriptor all deny with
machine-readable `reasons`. A receipt JSON is always printed to stdout
(plus `--out` file and/or `--receipt-dir` archive when requested):

```json
{
  "schema": "riseuplabs-studio/connector-receipt@1",
  "connector": "github", "action": "repo.read", "project": "demo-project-1",
  "digest": "<sha256 hex>", "decision": "allow", "reasons": [],
  "issued_at": "2026-12-16T12:00:00Z", "expires_at": "2026-12-17T12:00:00Z"
}
```

A denied receipt has `decision: "deny"`, `reasons: [...]` (e.g.
`unknown_connector`, `undeclared_capability`,
`scope_not_granted:repo:write`, `credential_not_configured`,
`approval_expired`, `approval_digest_mismatch`,
`approval_window_too_long`, `malformed_input:...`) and
`expires_at == issued_at`. Rejected input values are never echoed.

### What Admin supplies

1. **Scope descriptor** (`--scope`): `{scopes: [...], credentials: {configured: true}}`.
   `scopes` is the granted scope list for that connector; every entry in
   the connector's `required_scopes` must be present. `credentials.configured`
   is Admin's boolean "a credential is stored encrypted" flag — the
   credential itself stays in Admin.
2. **Human approval** (`--approval`), bound to one action:
   `{connector, capability, project, digest, issued_at, expires_at, approved_by}`.
   The `digest` is SHA-256 over the canonical JSON of
   `{connector, action, project, scopes}` (keys sorted, `,`/`:` separators,
   scopes sorted-unique, UTF-8) — `check.canonical_digest(...)` computes
   it. The approval window must be ≤24h, already started, and not expired
   at evaluation time (`--as-of` overrides the clock, for tests/audits).

Because the digest covers connector+action+project+scopes, an approval
cannot be replayed for a different project, capability or scope set, and
any tampering mismatches.

## Figma intake (`figma.py`)

```sh
python3 delivery/connectors/figma.py DESCRIPTOR.json
```

Descriptor schema `figma-descriptor@1` (full spec in the module docstring):
`{schema, file:{name,key}, nodes:[{id,type,name,visible?,characters?,
style_id?,component_key?,children?}]}` with node types
`DOCUMENT PAGE FRAME GROUP COMPONENT INSTANCE TEXT VECTOR RECTANGLE
ELLIPSE LINE IMAGE`. Bounded: ≤1000 nodes, depth ≤12, ≤200 children/node,
name ≤120 chars, text ≤2000 chars, safe unique ids, unknown fields and
credential-looking strings (token shapes, `key=value` secrets, URLs,
emails, private keys) rejected.

Output is a deterministic summary `{pages, frames, components, instances,
text_styles{...counts}, component_keys{...counts}, node_types, total_nodes,
hidden_nodes, text_nodes, image_nodes, visual_requirements[...]}` where
each requirement maps a visible node (frame/component/instance/text) to a
production action. Invalid descriptors print
`{"decision":"deny","reasons":[...]}` and exit 1.

## Honest boundary — what is NOT implemented

- **No live connector call exists in this layer.** Nothing here contacts
  GitHub, Figma, Google, stores or any other service, and nothing fakes
  one. A green receipt means "this action is approved and scoped", not
  "the action happened".
- To actually link a connector live, Admin must: (1) hold the real
  credential encrypted and expose only `configured: true`; (2) run a
  production worker with network access that calls `check.py` (or imports
  `check.evaluate`) before acting and archives the receipt; (3) only then
  perform the vendor API call with the Admin-held credential.
- Figma specifically: a real file read needs a Figma personal access
  token or OAuth grant in Admin plus a networked worker that fetches the
  file and reduces it to the descriptor schema above; `figma.py` only
  validates and summarises descriptors. Asset download, comments sync
  and write-back are future production-worker work, not this layer.
- This gate does not verify the human approver's identity beyond a
  non-empty, non-credential-looking `approved_by` string; real identity
  assurance belongs to Admin auth.
