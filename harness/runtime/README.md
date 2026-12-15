# Studio · official Cindy Host runtime

Prepared 2026-12-15. This directory sets up **Cindy Host**, the official persistent,
headless runtime from `makecindy/cindy`. It does not install anything globally,
reuse the desktop profile, expose a public port, or sign in automatically.

**Status: installer verified locally; official Linux package smoke passed upstream;
live Linux execution and model inference are still unverified here.**

## Exact pin

- Source: [`83a718079b9f664e40aa5bbf4c470def83ef7168`](https://github.com/makecindy/cindy/tree/83a718079b9f664e40aa5bbf4c470def83ef7168).
- Official successful run: [Host package smoke · 49458143318](https://github.com/makecindy/cindy/actions/runs/49458143318).
- Original GitHub artifact: `cindy-host-unversioned-linux-x64`, ID `16841234269`.
- ZIP SHA-256: `acbcce462ce849841e286dbaf6967ebfb218a85dec51d640ef9cb7e8b1bedf82`.
- ZIP size: 1,596,552,335 bytes. Both CN and Global archives are inside; this setup selects **Global**.
- GitHub reports expiry at **2026-12-22 04:01 UTC**. Retain the original verified ZIP in your artifact storage. After expiry, rebuild the exact source or deliberately review a new pin; there is no floating-latest fallback.

The research also inspected later commit `34cd3e5022c5800f5a3f5dc8a997d244520d7e5a`.
The runtime pin deliberately uses today's successful native package run, rather
than assuming the later source has already passed packaging. `runtime.lock.json`
is the machine-readable identity.

## Local commands that work now

Python 3.9+ and its standard library are sufficient for the installer. From the
Studio repository root:

```sh
python3 harness/runtime/runtime.py doctor
python3 harness/runtime/runtime.py configure
python3 -m unittest discover -s harness/runtime -p 'test_*.py' -v
```

`configure` creates only `.state/profile/` (0700) and a nonsecret configuration
receipt (0600). It does not initialize an account, keyring, or model. All installed
files and future profile data remain under `harness/runtime/.state/`; never
commit that directory. `doctor` checks availability without reading keyring
values, endpoint tokens, account databases, or private configuration.

## Install on native Linux x64

Use a dedicated ordinary system user. Upstream Linux packaging/acceptance uses
Ubuntu 24.04 x86_64. Python 3.9+ is needed for this wrapper; the official Host
package supplies its own runtime assets. This is not a tested keyring-free
container image.

1. On an authorized GitHub workstation, open the pinned workflow run above and
   download the exact Linux artifact as its **original ZIP**. GitHub Actions
   artifact download requires a GitHub identity with download permission. Transfer
   that ZIP to the intended Linux machine. No login or download is performed by
   these scripts.
2. Place the ZIP in `harness/runtime/.cache/` or provide its existing local path.
3. Run:

```sh
python3 harness/runtime/runtime.py install --artifact harness/runtime/.cache/host-artifact.zip
python3 harness/runtime/runtime.py configure
python3 harness/runtime/runtime.py serve
```

The installer validates the original ZIP digest, source commit, target, regional
TAR digest, inventory digest, every packaged file digest, release edition and
version. It stages then renames the complete package without executing it.
An existing release is never overwritten. Root and non-Linux execution are
rejected by the launcher. Unauthenticated Host can provide health/status while
waiting; that alone does not make task execution ready.

## Operator steps before the first real task

The official [Linux first-reply guide](https://github.com/makecindy/cindy/blob/83a718079b9f664e40aa5bbf4c470def83ef7168/docs/host/first-reply.md)
requires an unlocked **Secret Service keyring in the same user session**, with
the Cindy encryption-key entry. Merely creating an empty profile does not
initialize that keyring. The operator can verify availability without printing
the key:

```sh
secret-tool lookup application Cindy xdg:schema chrome_libsecret_os_crypt_password_v2 >/dev/null
```

If it fails, provision/unlock that user's Secret Service using the intended
Linux account setup. Do not copy a private desktop profile into this directory.
Then explicitly log in through the isolated profile:

```sh
python3 harness/runtime/runtime.py login
# Complete the authorization URL in your browser; keep the URL out of logs.
python3 harness/runtime/runtime.py serve
# In another terminal, same user and repository:
python3 harness/runtime/runtime.py status
```

Wait for `running: true` and `runtime.state: "ready"`. Then use the unmodified,
license-retained upstream example included here:

```sh
export CINDY_HOST_DATA_DIR="$PWD/harness/runtime/.state/profile"
python3 harness/runtime/examples/first_reply.py --list-models
# Choose an account-enabled Codex model ID from that result:
python3 harness/runtime/examples/first_reply.py YOUR_MODEL_ID
python3 harness/runtime/runtime.py stop
```

A successful inference returns `answer: "OK"` and `terminal: "done"` with matching
session/client IDs, exit 0. Exit 1 means task failure; exit 2 means the result
could not be verified. A disconnected request may continue running on Host.
Model availability, billing and account permissions belong to the selected
account. No real inference or login was attempted in this workstream.

## Studio integration contract

Keep this API on the same machine and same operating-system trust boundary as
the Studio dispatch worker. Do not send the Host bearer token to browser clients.
There is no public Host ingress configuration in this deliverable.

| Surface | Official behavior |
| --- | --- |
| Discovery | Read this profile's `host-endpoint.json`; use its loopback `baseUrl` and `instanceId`. Do not assume a fixed port. |
| Authentication | Read this profile's mode-0600 `host-api-token`; send `Authorization: Bearer …` and `x-cindy-host-instance`. Never log them. |
| Readiness | `cindy-host status --json` uses `/health`. Distinguish a listening process from `runtime.state: "ready"`. |
| Models | `POST /api/providers` with `{}`; use an account-connected model for the selected engine. |
| Task | `POST /chat`, JSON fields `prompt`, unique `sessionId`, unique `clientId`, `agentKind`, `model`, optional absolute `workDir` and `title`. |
| Engines | `claude-code`, `codex`, `pi`, legacy `cc` accepted in the inspected parser; model support is account-dependent. |
| Result | SSE; match input/session identity, observe foreground terminal completion and `event: end`. HTTP 200 or an input receipt is insufficient. |
| Stop | Use the same profile's `cindy-host stop`; do not terminate another profile's PID. |

This is an upstream documented local scripting surface, not a promised stable
public multi-tenant REST service. Studio's authenticated queue, workspace
authorization, cancellation policy, audit records and result persistence must
be implemented above this boundary. One shared Host bearer is not a tenant
authorization mechanism. No dispatch endpoint was added in this workstream.

Sources at the package pin:
[example](https://github.com/makecindy/cindy/blob/83a718079b9f664e40aa5bbf4c470def83ef7168/apps/host/examples/first_reply.py),
[chat parser](https://github.com/makecindy/cindy/blob/83a718079b9f664e40aa5bbf4c470def83ef7168/apps/host/src/chat.mjs),
[control](https://github.com/makecindy/cindy/blob/83a718079b9f664e40aa5bbf4c470def83ef7168/apps/host/src/control.mjs),
[profile resolver](https://github.com/makecindy/cindy/blob/83a718079b9f664e40aa5bbf4c470def83ef7168/apps/host/src/profile-path.mjs).

## Build requirements and support boundaries

The official [workflow](https://github.com/makecindy/cindy/blob/83a718079b9f664e40aa5bbf4c470def83ef7168/.github/workflows/host-release.yml)
checks out Git LFS files, uses Node **22.22.3** and pinned **pnpm 11.28.9**, installs
the frozen lockfile, installs the native Claude/Codex/ripgrep/Pi binaries and
Playwright Chromium, then builds both regional Host packages. Native assets
include Linux ELF sqlite-vec and better-sqlite3; use a native Linux x64 build
machine with its native build toolchain. The package build sets an 8192 MB Node
heap limit. It is not an Electron application launch.

For an operator rebuilding after artifact expiry, run from a clean checkout of
the **exact pinned commit**, with those tools and Git LFS already available:

```sh
export ELECTRON_SKIP_BINARY_DOWNLOAD=1
export XDT_SKIP_AGENT_BIN_INSTALL=1
pnpm install --frozen-lockfile
node scripts/ensure-agent-binaries.mjs --kinds=claude,codex,ripgrep,pi --platform=current
node node_modules/playwright-core/cli.js install --no-shell chromium
export HOST_TARGET=linux-x64
export HOST_OUT="$PWD/host-output"
pnpm --filter @cindy/host package:ci build
pnpm --filter @cindy/host package:ci smoke
```

A new build is a different artifact: archive the exact outputs and digests,
review/update the ZIP lock deliberately before installation. The installer
does not accept an operator-provided arbitrary checksum or mutable latest URL.
No source build or dependency installation was attempted locally: this Mac has
Node 26.10.0 and pnpm 10.33.2, and no usable Linux container daemon was verified.

The public repository does **not** contain Cindy's separate backend service.
The separate official `apps/cindy-headless` CLI is a container/Harbor benchmark
runtime with its own feature-parity limits; it is not substituted for Host here.
Upstream's first-reply document reports synthetic auth/account/model acceptance
on Ubuntu and explicitly leaves real third-party login and production inference
to separate acceptance.

## Files and checks

- `runtime.py`: offline verification/install, isolated configure and explicit Host commands.
- `runtime.lock.json`: exact source/run/artifact pin and expiry.
- `examples/first_reply.py`: unmodified official example; Apache LICENSE/NOTICE retained.
- `test_runtime.py`: 10 offline tests covering install integrity, traversal rejection,
  profile isolation, launcher guards and upstream SSE completion semantics.
- `evidence.json`: captured public workflow receipt and local verification scope.
- `report.html`: branded human-readable readiness handoff.
- `cindy-studio-host.service.example`: optional user-service template; not installed/enabled.

The source archive download timed out, and an optional large source checkout was
stopped. These disposable downloads were removed. They were not used to claim
a successful build. No server was accessed, no private Cindy config was read,
and no service, commit, push or deployment was performed.
