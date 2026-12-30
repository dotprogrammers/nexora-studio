# Full-office browser acceptance

Run from the project root with Python 3, Playwright (1.49 or newer), Pillow, installed Google Chrome and/or Playwright WebKit. The runner never installs packages or downloads browsers. It needs an explicit target. Use a local integrated build first.

```sh
python3 qa/full_office.py --origin http://127.0.0.1:5173 --browser both --expected 29
```

Replace the origin with the integrated public demo's HTTPS origin when ready. The runner only navigates to the public `/office` page. HTTP is limited to loopback. Use `--browser chrome` (default), `webkit`, or `both`. Chrome allows SwiftShader for headless WebGL. The exact expected count defaults to the number of roles in `web/src/catalog.json` with a minimum of 29. Set `--expected` to the actual total if the demo adds roles outside that file. A value below 29 is rejected.

Each engine checks an animated 1440×900 desktop and a 320×740 touch viewport with reduced motion. The narrow case expects playback to begin paused and zero active employees. The desktop sample should have active employees. Both cases require a real WebGL drawing buffer, department signs, roster groups, projected head positions and unique numbered badges. The independent roster, canvas, badge statuses and displayed counts must agree. The seven office departments from `web/src/workforce.mjs` must be present. These are Direction, Engineering, Assurance, Creative, Growth, Publishing and Knowledge. The older catalog directory uses different group names. The check requires one Connector and reporting lines for Graphic Designer, Social Media Marketing, Content Creator, Content Planner, Google Play Publisher and App Store Publisher. The runner selects one subordinate using Enter and checks the inspector, parent link, skills and selected badge. It opens focus mode, exits with Escape and checks that the retired office switch is absent.

The browser starts in an empty session. Service workers, WebSockets, cross-origin HTTP requests, private application routes, API calls other than the public `/api/site` configuration and HTTP methods outside GET/HEAD/OPTIONS are blocked. Blocked requests, HTTP errors, failed downloads, console errors and uncaught exceptions fail the run. Use a self-contained build or preview server. A dev server that opens a hot-reload WebSocket will fail the network check.

## Building navigation

On the real page, the runner opens the selected desk and returns to the building, checks zoom and orbit, then chooses **G** on the floor picker. It checks every floor group in **Rooms**, verifies that typing 0 in search leaves the selected floor alone, and verifies that Escape returns focus to **Rooms**. Searching for **CEO** opens **CEO office**. A fresh walkthrough starts at **Main gate**, advances to **Forecourt** and returns to **Main gate**. On desktop the runner also pauses and resumes the automatic tour. **Walk freely** opens the floor map. On the reduced-motion phone the runner takes the elevator to the games floor and selects **Gaming arena** on the map. Escape exits free walk. Returning to the building must restore all numbered badges. On two open floors, the canvas must describe the same person that Enter selects. On desktop the runner also switches the browser to reduced motion during a tour, which must stop the picture.

Run the plan and walking tests from the repository root with Node.js. The plan tests cover empty and populated rosters, a large single team, room and seat assignments, wall clearance, all routes between successive stops, and position lookup. The walking tests raise the real building without a browser. They follow the whole guided tour, open every room, ride the elevators with a key held down and tap the floor during a fade, with reduced motion and beyond the street.

```sh
node --test qa/building.test.mjs qa/walkthrough.test.mjs
```

After building the site, run `python3 qa/office_offline.py` to check the same controls and roster in both portable HTML files with networking disabled.

## Evidence

The command exits 0 on success, 1 on a failed check or browser run, and 2 for invalid CLI arguments. By default it writes `qa/artifacts/full-office-<UTC timestamp>/result.json` and PNGs. Choose a new directory with `--output` to retain separate runs. A checkpoint with `finished: false` always counts as incomplete. Each case records the viewport, playback, roster and badge IDs, statuses, department signs, projected head coordinates, graphics buffer, visual metrics, errors, skips and individual checks. Screenshots cover the hero, isolated WebGL pixels, selection, the forecourt stop and the free walk map. If loading fails, the runner tries to capture the failing page.

The visual check temporarily hides DOM overlays in canvas screenshots. It compares 256×160 samples of the composited image, so WebGL can leave `preserveDrawingBuffer` off. At least 8 of 32 tiles must contain tonal variation of 18 or more across at least four columns and two rows, with at least 40 colors overall. Two comparisons check that desktop animation changes at least four pixels by six luminance levels or more and that the final reduced-motion comparison changes at most three. These are smoke-test thresholds. Inspect the saved images for occlusion, visually missing people, overlapping labels, artwork quality and smooth movement. DOM IDs and projected positions cannot prove that every individual mesh is recognizable.

## Local runner checks

The following fixtures intercept every page request in Playwright, including the synthetic document. They require no live site, development server, login, project data or uploads. They use a real WebGL2 context with synthetic colored blocks and DOM controls that mirror the hero's selectors.

```sh
python3 qa/full_office.py --fixture good --browser both --expected 29
python3 qa/full_office.py --fixture blank --browser chrome --expected 29
python3 qa/full_office.py --fixture partial --browser chrome --expected 29
python3 qa/full_office.py --fixture status --browser chrome --expected 29
python3 qa/full_office.py --fixture frozen --browser chrome --expected 29
```

Only `good` should exit 0. The other modes intentionally leave a blank WebGL frame behind populated DOM labels, remove a seat, miscount active employees or freeze desktop animation. Fixtures exercise the roster and canvas checks. The building controls require the integrated page. WebKit emulation does not replace physical iPhone or iPad testing. The suite does not run the specialists' skills or establish their output quality.
