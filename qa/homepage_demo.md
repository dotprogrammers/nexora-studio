# Homepage and browser demo release check

Run from the Studio repository root. The runner needs Python 3.9+, Playwright 1.49+, Pillow, installed Google Chrome and the Playwright WebKit binary. It reuses the existing `qa/full_office.py` pixel sampler and its synthetic WebGL fixture. It installs nothing.

## Run against the integrated update

Use a static preview of the integrated build on loopback, with browser-history fallback for all six routes. Do not use a production URL or an HMR development server. An origin must use HTTP or HTTPS on `127.0.0.1`, `localhost` or `[::1]` with an explicit port.

```sh
python3 -B qa/homepage_demo.py --origin http://127.0.0.1:4173 --browser both
python3 -B qa/homepage_demo.py --origin http://127.0.0.1:4173 --browser webkit --width 320 --width 390 --scope demo
python3 -B qa/homepage_demo.py --origin http://127.0.0.1:4173 --browser chrome --scope home
```

The first command is the full matrix. It creates 24 isolated cases across two browser engines, four widths (320×740, 390×844, 768×1024 and 1440×900), the homepage, the virtual office and the demo journey. The narrower viewports emulate touch with reduced motion. The desktop uses normal motion. A restricted run records omitted browsers, widths and routes. Use `--output NEW_DIRECTORY` to select a new artifact directory. Otherwise the runner creates a timestamped folder in `qa/artifacts/`.

The runner saves screenshots and a checkpointed `result.json`. A completed passing integrated matrix has `finished`, `passed`, `complete_matrix` and `release_candidate` set to true. Partial runs and fixtures never qualify as an integrated release candidate. A case stops after its first failed assertion and records the step. Other cases continue. Read `errors`, `manual`, `omitted_*` and the PNGs before sign-off. Exit status is 0 for a passing selected scope, 1 for failures and 2 for invalid arguments.

## Fixture-only checks

```sh
python3 -B qa/homepage_demo.py --fixture good --browser both --width 320
python3 -B qa/homepage_demo.py --fixture partial --browser chrome --width 390 --scope home
python3 -B qa/homepage_demo.py --fixture request --browser chrome --width 390 --scope demo
python3 -B qa/homepage_demo.py --fixture exposure --browser chrome --width 390 --scope demo
```

Every synthetic document is fulfilled in Playwright. The good fixture uses a WebGL grid, keyboard-operable camera/roster controls, sample tables and an in-browser identity simulation. The three negative fixtures should each exit 1. They remove one person, attempt a demo API GET and a POST, or supply a non-approved dummy password value. The synthetic camera moves between two departments. Floor and room navigation require the integrated office. No synthetic endpoint is contacted. These results validate the harness only.

## Integration contract

- The homepage at `/` presents the benefits, sample demo, three project examples and video. It excludes technical links, internal diagrams and the office simulation. Switching examples updates the download to the matching project.
- The separate `/office` page renders exactly one `.full-office` with one visible `canvas[data-people][data-working]`, 29 unique `.fo-badge[data-employee]` controls including one `connector-agent`, and seven visible `.fo-sign` labels. Active badge counts must match the canvas. The WebGL context must be usable and its isolated pixels must have detail across the frame. Legacy `.team-floor`, `.floor-return`, `.fo-working` and the Working view button fail this check.
- Camera selectors use `data-camera` values `zoomIn`, `zoomOut`, `rotateRight`, `reset`, `walkStart`, `walkNext`, `walkPrev`, `walkStop` and `freeStart`. The hero reports numeric `data-zoom` and `data-rotation`. The current room appears in `.fo-stops strong`. The tour starts at **Main gate**, goes to **Forecourt** and returns to **Main gate**. **Walk freely** shows a collapsible map. The reduced-motion cases take the elevator to the games floor and open **Gaming arena** from the map. Escape exits free walk. Reset must restore 29 people.
- The floor picker lists **R** through **G**, with the numbered floors in descending order. The row scrolls horizontally on phones. Selecting **G** opens the welcome floor. **Rooms** opens a searchable dialog with every tour stop grouped by floor. Typing 0 must leave the floor unchanged, Escape restores button focus and searching for **CEO** leads to **CEO office**.
- The **Team roster** button opens `.fo-drawer`. It contains a searchbox, a department combobox, `[data-seat-id]` rows under `[data-department]`, **Reset roster filters**, **Employees per page** (All followed by 5), **Next roster page** and **Previous roster page**. Enter selects a seat and Escape closes the dialog.
- The demo starts at `/demo/login`. The exact accessible button names **Demo user** and **Demo admin** lead to `/demo/app` and `/demo/admin`. The four visible `.demo-access code` values must exactly match the approved fictional account pairs. Authenticated pages have `.demo-banner`, **Reset demo** and **Exit demo**. A user visiting `/demo/admin` must see an access denial or return to the demo workspace, without member or project-activity records.
- The demo profile link uses `a[href="/demo/profile"]`. On mobile, **Open navigation** supports Enter and Escape with restored focus. The profile uses `input[name="name"]`, **Save profile** and a success message. The test changes only a synthetic display name, checks reset against the original value, exits and verifies that reopening the workspace requires demo login. It does not require edits to persist across reloads.
- The **Projects**, **Members** and **Project activity** regions must each contain more than one page of sample rows. They use `.results [role=status]` with a visible range, a searchbox, a primary `.tools` combobox, **Reset**, and accessible names **Next LABEL page**, **Previous LABEL page**, **LABEL rows per page**. The runner checks actual row changes, larger page sizes, filters, empty search results and reset. It expects rows under `.workspace-list > button`, `.task` or `.event`.

## Boundaries and remaining review

Each case starts in an empty context. Only same-origin GETs to the intended document routes and public assets are allowed. The homepage may read `/api/site`. The local prompt attachment picker is separate from project uploads. The demo may fetch the same public entry page to check for a newer version when the window regains focus. Any demo API request, non-GET, private navigation, redirect, credential-bearing request, WebSocket or popup fails. Service workers and accepted downloads are disabled. There is no production sign-in, server mutation, connector call, upload or real account. Use a dedicated preview serving public assets only.

Before screenshots the runner checks the rendered text, form values and browser storage for recognizable credential patterns and unexpected password values. Error messages contain generic labels instead of page data. Pattern checks cannot guarantee the absence of all confidential content. Use only synthetic preview data. Inspect the overview and roster PNGs for the intended detailed office appearance, readable labels and occlusion. The pixel test detects flat or sparse canvases but cannot judge 3D modeling quality or identify every mesh. Native dropdown focus, keyboard interaction and selected values are automated. Physical-device Safari picker painting and touch ergonomics still need review.
