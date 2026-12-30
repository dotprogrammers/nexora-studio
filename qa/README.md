# Nexora Studio production acceptance

Read-only Python/Playwright smoke checks in **installed Google Chrome**, without signing in, submitting forms, clicking action buttons, or changing project data. The browser blocks requests other than GET/HEAD/OPTIONS and treats any attempted mutation as a failure. Fresh anonymous contexts prevent reused login state; service workers are blocked. No browser or global tool is installed by this suite.

From the repository root, using the Python environment that already has Playwright:

```sh
python3 qa/acceptance.py
```

The default target is `https://studio.cuteadmoa.site`. Options:

```sh
python3 qa/acceptance.py --origin https://studio.cuteadmoa.site --output qa/artifacts/production
python3 qa/acceptance.py --origin https://staging.example.com --headed --timeout-ms 30000 --settle-ms 1500
python3 qa/acceptance.py --chrome-path '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
```

If Python Playwright is missing, install `qa/requirements.txt` into a project virtual environment, not globally. Chrome must already be installed; the default is Playwright's `channel="chrome"`.

## What is checked

- Anonymous GET `/api/health`: HTTP 200, JSON object, healthy status (`ok`, `healthy`, `up`, `ready`, `operational`, or `ok: true`).
- Anonymous GET `/api/projects`: HTTP **401**, JSON object. Requests explicitly accept JSON, so an HTML login redirect is not accepted.
- GET `/api/openapi.json`: HTTP 200, JSON OpenAPI 3.x version, `info` object, nonempty `paths`. This catches accidental SPA fallback HTML; it is not complete schema validation.
- `/`, `/login`, `/admin`, `/project-runs`: HTTP 200 after any redirects, meaningful visible text, and route-related text. Admin can render a login prompt or redirect to login; protected workflow correctness is outside this anonymous suite.
- Landing page checks cover the customer benefits, demo and sign-in links, three sample projects, the video with its chapters and captions, and the absence of the office, system diagrams and technical links.
- Desktop **1440×900**, mobile **390×844**, narrow mobile **320×740**: horizontal document/body overflow sampled at the top, middle, and bottom; full-page screenshot of every route (12 total).
- Page exceptions, console errors, failed network requests, HTTP errors, attempted mutations, and insecure resource URLs. Anonymous API **401** responses and their automatic browser console messages are expected; other errors fail.
- HTTPS required for production, certificate verification enabled, same-origin final responses required. No HTTPS certificate bypass. `--allow-http` is restricted to localhost/loopback fixtures.

Exit status is **0 for pass**, **1 for failed checks or execution errors**, **2 for invalid arguments**. A timestamped folder under `qa/artifacts/` contains `report.json`, a self-contained `report.html` with linked screenshots, and PNGs. The HTML uses the Nexora Studio palette. Artifacts are git-ignored. Each page's diagnostics are included in JSON; failures are also printed to the terminal. Reports contain public page content and URLs, so review them before sharing.

## Local self-test (no production traffic)

```sh
python3 -m unittest discover -s qa -p 'test_*.py' -v
```

The tests run the actual installed Chrome against a local HTTP fixture. A valid fixture must pass all routes/viewports and generate 12 screenshots. An intentionally broken fixture must detect an unauthenticated endpoint returning 200, malformed OpenAPI, horizontal overflow, runtime/console errors, and an attempted POST. The local server asserts **zero POST requests received**. Temporary fixture screenshots are discarded; production output is retained under `qa/artifacts/`.

## Review gaps

This suite does not authenticate, perform CRUD, exercise AI tools, mutate billing/credits, test background jobs, or run a penetration test. Review the screenshots for the Nexora Studio identity and artwork. Run the separate office tests for WebGL coverage. Only Chrome is covered, without physical-device testing. Async work beyond the configured settle time may need a longer `--settle-ms`. A production pass is only established by running the suite against the deployed URL; passing the local fixture validates the harness, not the deployment.

## Narrated media

Run `python3 qa/brand_media.py --dist --decode` after building the web app. The [media guide](../docs/media/README.md) covers the screen recordings, voice, downloadable samples and manual review of changed media.

## Team floor

- Run `node --test qa/office-state.test.mjs` for the seven badge states, the revision loop, private job mapping and stale data.
- With `npm run dev -- --host 127.0.0.1 --port 5217` running in `web/`, use `python3 qa/office_project.py` to feed synthetic session and project records into the real React view. It checks the polling transition from owner review to queue and blocked states. It uses no credentials and accepts loopback origins only.
- Run `python3 qa/office.py --browser both` against production, or pass a local preview with `--origin`. See [the office checks](full_office.md) for coverage. The older six-workstation evidence is retained as a historical report.
- Follow [the homepage matrix](homepage_demo.md) for both public routes and browser-only roles. Run `python3 qa/demo_workflow.py --origin http://127.0.0.1:5254` against your static preview to check text intake, approval, revisions, simulated admin controls and filtered CSV downloads. The script intercepts all private API calls.
- For desktop Safari, build the web app and run `python3 qa/safari_layout.py`. Open the printed loopback address in Safari. The page exercises the local release in four iframe widths and writes boolean results under `qa/artifacts`. OS popup visuals and physical iOS tests remain separate.

After building the web app, run `python3 qa/office_offline.py` to check the standalone HTML in Chrome with networking disabled.

### Responsive and interaction checks

Build the production files from the web directory with `npm run build`. Run `python3 qa/responsive.py --browser chrome` from the repository root and repeat with `webkit` and `firefox`. Use the Chrome channel and matching Playwright browser binaries. The runner starts a loopback preview and uses synthetic private records. File bodies are checked at the receiving server. Screenshots and JSON go to `qa/artifacts/responsive`. An optional `--axe /path/to/axe.min.js` records automated accessibility findings alongside functional checks.

To check public routes only, add `--origin https://studio.cuteadmoa.site`. That mode uses a fresh browser context and does not submit any forms. WebKit engine testing and native Safari interaction are separate checks.

### Three project replays

Run `python3 qa/project_runs.py --browser chrome --origin https://studio.cuteadmoa.site` and repeat with `--browser webkit`. For local work, run Vite on port 5217 and omit the origin. These read-only checks follow all three projects, pause and restart playback, seek to the beginning and end with the keyboard, toggle the desk camera when WebGL is available, and verify the assignments, video playback, English cues and asset hashes. They check document overflow at widths of 320, 390, 768, 1024 and 1440 pixels. Screenshots are written to `qa/artifacts/replays`.

The fixture data in `web/src/projectRuns.json` contains sampled times when the presentation worker appeared and left the office, plus the final role plan and a small event history. No private workspace ID or account is needed. The video excerpts condense the captured frames. The animation uses the headcount changes at three times recorded speed, with two seconds of final state for review. Role assignments must never become active characters just because they are present in a plan.

For refresh tests, wait for a workstation tag or the fallback before reloading and before closing the browser. In a separate WebKit check on 15 December 2026, refreshing before the office module had arrived cancelled the original document’s import. The new document displayed all six workstation tags. The next refresh, after the office appeared, also displayed six tags without a script error. The runner reports script failures and keeps page-error assertions enabled.

### Architecture and requirements

Run `python3 qa/architecture.py --browser chrome --origin https://studio.cuteadmoa.site` and repeat with `--browser webkit`. Build the web app first so the offline files are available for byte comparison. For a local build, use a static server with SPA fallback. The checklist is available in the self-contained requirements review. Add `--axe PATH/TO/axe.min.js` for a local WCAG rules check. The test checks all five gates, 23 members of the role pack, six examples, scope filters, the original atlas, reduced motion, the status checklist and both offline downloads. WebKit blocks file navigation when offline emulation is enabled. The test therefore denies HTTP and HTTPS requests separately for local file tests.
