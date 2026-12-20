# Offline project export

`render.py` creates four branded evidence PDFs, a self-contained HTML presentation, a WebVTT narration transcript and a hash manifest. It reads the supplied JSON only; it does not contact a server, load remote assets, execute user content or use an AI service.

## Run

Python **3.9+** and **ReportLab 4.x or 5.x** are required. ReportLab supplies its own Bitstream Vera fonts; no OS fonts, browser, office suite, API key or external executable is required. Pillow is a ReportLab dependency installed by pip when required.

Use your existing environment, or create a project-local virtual environment:

```sh
python3 -m venv delivery/.venv
delivery/.venv/bin/python -m pip install -r delivery/requirements.txt
delivery/.venv/bin/python delivery/render.py delivery/example.json delivery/sample-output
```

The requested service interface is:

```sh
python3 delivery/render.py INPUT_JSON OUTDIR
```

For an entirely offline dependency installation, supply compatible ReportLab/Pillow wheels and their dependencies in a local wheel directory, then use `pip install --no-index --find-links /path/to/wheelhouse -r delivery/requirements.txt`. Runtime generation is always offline. There are no global installation steps.

Exit code `0` means all artifacts were generated. Invalid input or output/dependency errors return `2` with a short message that does not echo input values or paths. No application QA success is implied by a successful export.

## Input contract

```json
{
  "name": "Project name",
  "brief": "Supplied project intent",
  "stage": "review",
  "events": [{"message": "Reported activity", "created_at": "2026-12-15T08:30:00Z"}],
  "usage": {"input_tokens": 100, "output_tokens": 50, "cost_usd": 0.01},
  "tasks": [{"name": "Prepare acceptance evidence", "status": "pending"}],
  "feedback": [{"message": "Please confirm the roles"}],
  "openapi": {"openapi": "3.0.3", "paths": {}}
}
```

All top-level fields are optional. Missing fields become explicit evidence gaps. Present `name`, `brief` and `stage` must be strings or null; `events`, `tasks`, `feedback` must be arrays; `usage` and `openapi` must be objects. Events/tasks must contain objects. Feedback accepts strings or objects with `message`, `comment`, `text` or `content` (first recognized text wins). Other object fields are omitted. Empty strings do not establish evidence.

Usage displays only finite, nonnegative numeric values for these exact keys: `input_tokens`, `output_tokens`, `total_tokens`, `tokens`, `requests`, `calls`, `cost`, `cost_usd`, `estimated_cost`, `duration_seconds`, `total_cost`, `total_calls`, `total_requests`, `total_input_tokens`, `total_output_tokens`. It does not infer currency, price, totals or billing validity. Booleans and numeric strings are omitted.

OpenAPI support targets the **3.x** `paths` structure: HTTP operations, shared and overridden operation parameters, request content schemas, response descriptions/schemas, and security requirement names. Local JSON Pointer references are resolved without file or network access; missing, external and cyclic references are marked. This is a compact reference, not a complete schema renderer or OpenAPI validator. It does not process Swagger 2.0 `definitions`, execute API requests, expand nested object definitions, or infer authentication enforcement from a spec declaration.

## Files

| Output | Contents |
| --- | --- |
| `project-brief.pdf` | Supplied intent, declared stage, task/activity/usage/feedback registers and evidence gaps |
| `api-reference.pdf` | Actual supplied operations, parameters, compact schemas, response declarations and unverified auth declarations |
| `user-guide.pdf` | Project context, supplied tasks and **suggested** evidence-review steps; never invented application UI instructions |
| `qa-security-compliance.pdf` | Source-located claims, assessment boundaries, missing QA/security/privacy/compliance evidence and suggested evidence to collect |
| `presentation.html` | Ten responsive, printable Nexora Studio slides in navy, violet, cyan and pink with local navigation, keyboard-accessible links and no JavaScript |
| `narration.vtt` | One cue per slide, suggested timing at 140 words/minute; transcript only, no synthesized audio |
| `manifest.json` | File sizes/SHA-256 hashes, source hash, source counts, redaction/truncation counts, evidence gaps, cue timing and limitations |

Open the HTML directly in a browser; no web server is needed. Scroll or use Previous/Next links. Browser print styles provide a landscape presentation layout. Narration is delivered separately and does not automatically play. PDFs have embedded fonts, repeated table headers and page numbers.

## Truthfulness, privacy and limits

- Every exported claim comes from input, or is explicitly marked as guidance, missing evidence or an assessment limitation. `done`, `passed` and similar source text never become verified test results. The exporter assigns **no** application readiness, security or compliance verdict.
- Records carry input locations such as `tasks[0]` and `events[1]`. Supplied timestamps are shown as source text; they are not validated or used to reorder the data. The source hash identifies the exact input bytes without copying the input into the output.
- Structured data is allowlisted. API servers, examples, default values, extensions, arbitrary usage metadata, assignees and contact fields are omitted. Visible free text is scrubbed for common credentials, authorization strings, labeled secrets, emails, phone-like numbers, IPv4 addresses, local user paths, URLs and opaque identifiers.
- **Redaction is heuristic, not a confidentiality guarantee.** Unlabeled secrets, uncommon credential formats, IPv6 addresses, personal names and other private prose may remain. Inspect the output before sharing it. Do not include private values in the input if they must never be exported.
- Every user string is escaped independently for PDF markup, HTML and WebVTT. The HTML content security policy disallows scripts, images, network resources, base-URL changes and form actions. It contains only inline local CSS and fragment links. It does not contain the raw input JSON.
- The input limit is **4 MiB**. Duplicate JSON keys, NaN/Infinity, overflowing floats, numeric literals longer than 256 characters and invalid structural types are rejected. Up to **120** events/tasks/feedback records each and **160** API operation/path-reference entries render. The manifest retains original record counts and notes omissions. Long text is truncated with a visible marker and counted. Slides use selected excerpts; PDF registers are the fuller reference.
- Each operation shows at most 32 parameters, 8 request content types, 16 response entries and 4 content types per response. Schema summaries show up to 16 top-level property and required names. Constraints, nested schema expansion, scopes, response headers, callbacks and links require the original spec. Reference depth is capped at 24. No remote reference is fetched.
- PDFs use bundled Vera fonts. Unsupported Unicode characters become `?` and are counted per document in the manifest; HTML/VTT retain Unicode. The exporter does not provide complex-script shaping or translation.
- Output filenames are fixed. Other output-directory contents remain untouched. All seven artifacts are built in a temporary directory under `OUTDIR` before publication; each file is then replaced atomically. Concurrent exports to the same directory are unsupported. Publication is **not** one transaction across all files; an interruption during replacement may leave mixed generations, detectable using the manifest hashes. Input/output collisions, output symlinks and output-directory filename collisions are rejected. Do not share an output directory with an untrusted writer.

## Verification

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s delivery -v
python3 delivery/render.py delivery/example.json delivery/sample-output
```

Tests cover the complete artifact bundle and hashes, empty evidence, credential redaction, inactive HTML/script input, VTT cue injection, local/external/cyclic references, parameter overrides, long tables, Unicode fallback, malformed input, preserving prior exports on a build failure and rejecting symlink outputs. Tests need only Python and ReportLab. The included example is synthetic and is not evidence of a deployed system.

Implementation verification was performed with Python 3.9.6 / ReportLab 5.0.1 on macOS. The implementation uses cross-platform Python paths and ReportLab only; a Linux execution environment was not available in this workstream. Re-run the same tests in the target Linux runtime before deployment. No server access, deployment or global tool installation is part of this deliverable.
