# Nexora Studio

[Homepage](https://studio.cuteadmoa.site/) · [Virtual office](https://studio.cuteadmoa.site/office) · [Private sign-in](https://studio.cuteadmoa.site/login) · [Administrator](https://studio.cuteadmoa.site/admin) · [Delivery checklist](https://studio.cuteadmoa.site/progress) · [Verification](https://studio.cuteadmoa.site/verification/) · [Architecture](https://studio.cuteadmoa.site/architecture.html) · [Swagger](https://studio.cuteadmoa.site/swagger.html)

Studio is an invite-only software delivery pilot. The public department view shows 29 specialists in seven departments. Three separate public examples run on six workstations. Private projects run on Laravel, PostgreSQL and dedicated workers. The public site reads a limited site configuration, static examples and the published delivery checklist. The React project console polls the authenticated API for changes while visible.

## 3D team floor

The [interactive architecture](https://studio.cuteadmoa.site/architecture) is also available on the separate office page. It aligns five review gates with the selected agent pack, current Laravel services and intended Cindy integrations. The [original planning atlas](https://studio.cuteadmoa.site/planning-atlas.html) retains the earlier Python design and larger reference library. Only the curated pack is provisioned in Studio. The [requirements review](https://studio.cuteadmoa.site/progress) lists verified, partial, blocked and planned work. Build-time exports at /studio-flow.html and /requirements-review.html run offline.

The [homepage](https://studio.cuteadmoa.site/) introduces customer outcomes, three sample projects with downloadable source files and results, and the original video tour. Its navigation leads to examples, the tour, the demo and sign-in. The technical pages remain accessible by direct URL. This separation concerns presentation and does not change permissions.

The [virtual office](https://studio.cuteadmoa.site/office) simulates a 29-person team across seven storeys. Choose **Walkthrough** for a guided tour of 27 stops from the main gate to the roof terrace. Use **Rooms** to jump to a stop or **Walk freely** to explore with the map and elevators. Open **Roster** to find a teammate and view their desk. See the [building guide](docs/building.md) for the floor plan and preview tools.

### Test a role

Open [Demo sign-in](https://studio.cuteadmoa.site/demo/login) and choose **Demo user** or **Demo admin**. Both sample logins also appear alongside the private form. All changes are simulated in memory. Reloading starts with fresh sample records. Only the role is saved in tab session storage when available, and **Exit demo** clears it. Direct demo navigation never uses the private API. Uploads, passwords, invitations, provider requests, secret storage and publication are excluded. Test with fictional data only.

| Public example | Email | Sample password |
| --- | --- | --- |
| Demo user | user@studio.example.invalid | StudioUserDemo! |
| Demo admin | admin@studio.example.invalid | StudioAdminDemo! |

The demo lets you create a text project, review assignments, hold or approve the scope, send feedback and export filtered reports. The demo administrator can try member access, frontend settings, connector policies and audit filters. See [the browser test matrix](qa/homepage_demo.md) for reproducible checks.

The [department view](https://studio.cuteadmoa.site/full-office.html) includes 22 reporting relationships. Use Active only to track the current team. Public demonstrations make no provider requests. The signed-in office is the first section in the project view. It draws one person per distinct working agent, adds desks for concurrent specialists and leaves the office empty when work stops. Queued work and planned assignments do not occupy seats. Short-lived, revision-specific worker markers cover planning, review and briefing jobs and clear on completion or failure. The browser refreshes about every 1.2 seconds during work and every five seconds when idle. Very short jobs can finish between refreshes. The arrow from Feedback to Strategy shows a recorded change request. A completed planning review says nothing about production deployment. The private motion control only freezes the display.

[Replay the three live-site tests](https://studio.cuteadmoa.site/project-runs) to compare a PDF library procedure, an accessible walking-tour statement of work in Word and an offline mobile product brief in Markdown. Each test includes a downloadable source, nine generated files and a narrated recording. These fictional examples cover hold and resume, feedback-driven replanning and the provider gate. Only the briefing worker executed during the recorded office activity. The engineering assignments remained proposals.

The production build also creates a [single-file offline office](https://studio.cuteadmoa.site/office-demo.html). Save the HTML locally to show the public simulation without a network connection. The scene and its textures are generated locally with Three.js. See [the verification guide](qa/README.md#team-floor) for the browser and state checks. The initial [art direction](docs/office-art-direction.md) is a proposal. The seven shipped status labels are Active, Inactive, Idle, Paused, Stopped, Completed and Pending.

## Access and walkthrough

[Watch the narrated tour](https://studio.cuteadmoa.site/#tour) with 35 chapters and [English captions](https://studio.cuteadmoa.site/studio-tour.vtt). It shows a synthetic workspace. Admins can open [frontend settings](https://studio.cuteadmoa.site/admin#site), [Cindy policy](https://studio.cuteadmoa.site/admin#cindy), [connector drafts](https://studio.cuteadmoa.site/admin#integrations), [audit history](https://studio.cuteadmoa.site/admin#audit) and [activity](https://studio.cuteadmoa.site/admin#reports). Connector drafts do not execute third-party operations.

The owner can run `python3 docs/studio-access.py /path/outside/repository/owner-guide.html` on the original computer. The guide links to its private sign-in record without reading or embedding it. Keep the guide local.

## Working with the pilot

1. An administrator creates an account in Studio controls. Share the initial password through a private channel. Members can change their password and routing preference in Profile.
2. Start a project from a brief or reference file. Plain text, Markdown, CSV and JSON are inspected directly. DOCX and PDF extraction depends on the file and installed readers. Images, native Figma files and links are references that may require a written summary.
3. The local planner matches requirement terms to roles, checks the selected skill files against their manifests, and creates a private plan. The owner may hold, resume or approve it. Feedback supersedes the old approval and creates another revision. The workspace stores a project-only registry, hashes and changes under skills/revisions for each revision. Only approved references from the 57-skill library are selected. New custom lessons still require review.
4. The project vault encrypts submitted values and shows labels only. Put no credentials into descriptions or documents. Sensitive-pattern detection is a secondary safeguard and cannot detect everything.
5. Approval queues a narrated overview. The private media worker uses a local Piper voice and FFmpeg. PDFs, slides and captions are available for review. Documents distinguish supplied evidence from missing checks. The video is a presentation of project records. A deployed-app screen capture still needs a test environment and a recording workflow.
6. Cindy reviews are disabled until an approved model completes the provider check. Only approved role identifiers and a whitelisted model can pass the local socket. The broker constructs a prompt from the reviewed role descriptions and skill names. It never forwards arbitrary prompts, project briefs, uploaded files or vault contents. A successful review returns a checklist for the owner. It gives no release permission.

## Operational boundaries

The fresh Linux Host is separate from the web application user. Its OS keyring, API bearer, profile and account stay private. The Host has no public ingress. The 23-role pack is available to the planner and the review adapter. It is separate from a collection of 23 independently running workers. The app does not currently implement autonomous coding, authenticated third-party project connectors, automatic release promotion, or installation of newly discovered skills. Keep those capabilities disabled until scoped runners and approval receipts have been verified. The broader lifecycle in the animated map describes intended delivery.

The first authorized background test received provider access and budget denials. No provider billing changes were made. Model choices are preferences. A visible catalog entry does not indicate successful inference. Project time counts measured processing time and excludes idle queue time. Unknown usage stays null. The review adapter accepts only a reported terminal total and leaves it absent otherwise.

For the operator, after the account has authorized a listed model and its usage budget is available, run the following from the deployed API directory. The route command sends one minimal provider check and enables only a verified response. The separate pause command disables reviews. Previous approvals need an explicit review request from their owner.

```sh
runuser -u nexora -- /usr/local/bin/php artisan studio:route "$APPROVED_MODEL_ID"
runuser -u nexora -- /usr/local/bin/php artisan studio:route --pause
```

Run the Host's local status and account tools from its dedicated installation. The account helper uses the same private D-Bus session as the Host. Never publish account links or bearer credentials.

## Development and checks

Use Node 24+, PHP 8.3+ with Composer, PostgreSQL, and Python 3.12 for the Linux workers. The API uses a secure, first-party, database-backed session in production. Use a separate development environment and database. Keep APP_KEY stable and backed up separately from project archives.

```sh
cd api
composer install
if [ ! -f .env ]; then cp .env.example .env && php artisan key:generate; fi
# Configure the development database and session settings before migrating.
php artisan migrate
php artisan test
cd ../web
npm ci
npm run build
cd ..
python3 harness/pack/validate_pack.py
python3 -m unittest discover -s harness/runtime -p 'test_*.py'
python3 qa/acceptance.py --origin https://studio.cuteadmoa.site --timeout-ms 60000 --settle-ms 2600
```

Serve web/dist and pass only /api/ requests to Laravel on the same origin. Run the default queue and a separate media queue. See infra for the deployment units. The service account cannot administer the Host. Keep model checks, PostgreSQL credentials and application encryption keys outside the repository. The backup job covers the PostgreSQL database and private project storage with a 14-day local retention policy. Full recovery also needs the original encryption key and secure re-pairing of the provider account. Production details and test limits are in docs/03-production-report.

## Artifacts

- web/public/architecture.html is the self-contained animated map. Regenerate it with the web build.
- [The media workflow](docs/media/README.md) records all 35 tour chapters and three replays in isolated browser sessions. Piper and FFmpeg generate the narration, chapter markers and captions. The same local voice reads the three downloadable briefings.
- clients contains Capacitor and Electron projects. See clients/VERIFICATION.md for target-specific checks, signing gaps and the Android CI run. Local packages are under clients/dist and intentionally excluded from Git.
- harness/pack includes the curated licenses and upstream file digests. The review adapter accepts only known role IDs.
- Update a public milestone using infra/progress.py, commit progress.json, and deploy it. The report refreshes every 30 seconds. It never reads customer workspace data.

### Motion and directories

Use the waveform button in the header to pause the decorative background. The device’s reduced-motion preference takes priority. Pausing background motion does not change a project or its working-agent count.

The directory view returns lightweight project summaries and one authorized project revision. Search and filter before paging. CSV exports include every matching row across pages and omit private briefs, vault data and account passwords. Administrator provider JSON imports stay in a local draft until settings are saved. See [browser verification](docs/03-production-report/responsive.html) and [test instructions](qa/README.md).


## Engineering and service projects

Try the [public service architecture lab](https://studio.cuteadmoa.site/engineering), [offline editor](https://studio.cuteadmoa.site/service-lab.html) or [example JSON](https://studio.cuteadmoa.site/examples/fieldwork-blueprint.json). Edit a design, open Map preview, then export it locally. The public lab does not create a project or call a model. Use a private account to import the JSON alongside the brief or source under **New project**.

The [contract](docs/engineering-blueprints.md) supports up to 40 services, 12 deployment targets and 100 event connections per design. Build waves describe startup prerequisites. Cyclic event flows prompt human review. The [catalog](harness/engineering/README.md) records planning guidance for 77 stacks and 28 targets, and eight additional engineering skills are checked and assigned for structured projects only. Custom combinations require implementation and test planning.

Review the assignments and evidence checklist before approving scope. A separate owner confirmation creates a private, checksum-verified ZIP for this revision. Changing scope revokes the download. [Starter documentation](delivery/blueprints/README.md) lists the eight HTTP templates, unsupported combinations and how to review a generated project. [Local verification](delivery/blueprints/VERIFICATION.md) covers four example services on macOS. The [Linux run](https://github.com/dotprogrammers/nexora-studio/actions/runs/49501465326) at 4c825c7 passed 136 HTTP checks and all seven handoffs across all eight templates. See the [engineering report](https://studio.cuteadmoa.site/engineering-verification.html). Design checks, test results and release authorizations have separate meanings.

Run the [independent checks](qa/engineering/README.md) and the Laravel test suite with real Python 3 and PHP ZIP support in a separate testing environment. The starter job runs only the reviewed generator. It never executes generated application code. Use `python3 qa/service_lab.py https://studio.cuteadmoa.site` for anonymous Chrome and WebKit checks.
