# Engineering editor and service map

Owned implementation: `web/src/Engineering.jsx`, `web/src/engineering.css` and helpers/tests under `web/src/engineering/`. No shared component, route, project-creation handler or package file is edited by this implementation. Initial workspace checkpoint: `f797b09`.

## Mount points

```jsx
import {BlueprintEditor, BlueprintPanel} from './Engineering.jsx';

// Inside the existing new-project form; this component never creates a form.
<BlueprintEditor />

// Inside the existing project detail view.
<BlueprintPanel project={p} api={api} refresh={refresh} />
```

`BlueprintEditor` defaults to ordinary-project mode. Its hidden `blueprint` input submits an empty string until opted in, then normalized compact JSON when valid. Invalid JSON remains editable; a native capture guard prevents an invalid enabled editor from reaching its parent form's submit handler. The isolated fixture verifies this with an actual React form and FormData. Existing source inputs are not touched. Parent form reset returns the editor to ordinary mode.

Optional editor props: `disabled` (default false), `initialSpec` (object, initial-mount seed only), and `onChange(serializedString, {enabled, valid, spec})`. Disabled context submits an empty blueprint while retaining the draft for recovery. The hidden field is the primary integration interface; no callback is required.

`BlueprintPanel` reads `project.meta.blueprint` and `project.meta.starter` exactly as documented in `docs/engineering-blueprints.md`. Warnings and evidence checks use the server's plain-text entries. Map waves are recalculated deterministically from the validated normalized spec, preserving service order, so malformed wave metadata cannot crash navigation. The server remains authoritative for validation, digest, revision, approvals, ownership and archive eligibility.

Both components load the same-origin `/engineering-catalog.json`, with a bounded wait and an eight-stack/eight-target built-in fallback. Catalog labels describe planning coverage, not runnable or tested combinations. Custom identifiers remain explicitly custom implementation decisions.

## Starter interaction

The panel offers a review step only for `awaiting_harness` or `handoff_review` with a positive current revision and a lowercase 64-character digest. A separately checked confirmation is required before calling:

```js
api('projects/' + encodeURIComponent(project.id) + '/starter', 'POST', {
  revision: project.meta.revision,
  digest: project.meta.blueprint.digest,
  confirm: true,
});
```

The response must declare queued or ready. Queued/running/failed states remain distinct. The existing parent refresh loop supplies project updates; a manual refresh action is also provided. A failed archive offers a separately reviewed retry, never an automatic retry. A changed revision/digest closes old confirmation state. A download appears only for an eligible current record matching **both** revision and digest, with positive byte count and a SHA-256 receipt:

```text
/api/projects/{encoded id}/starter?revision={revision}&digest={digest}
```

This direct same-origin link uses the server's authenticated download route. No public-folder URL is generated. No paid AI eligibility check is imposed for deterministic source preparation. No project source, package manager, container or external endpoint is executed or contacted by these components.

## Isolated verification

From the repository root, using existing local dependencies only:

```sh
node --test web/src/engineering/blueprint.test.mjs
./web/node_modules/.bin/vite web/src/engineering/fixture --config web/src/engineering/fixture/vite.config.mjs --host 127.0.0.1 --port 5278 --strictPort
```

Open the loopback fixture in Cindy's browser and click **Run component interaction checks**. The fixture imports the actual components with the site's existing CSS; the project API, catalog response, input files, claims and metrics are synthetic. Its source-export test inspects the local Blob and prevents a real file download. No API network operation occurs. No `web/dist` rebuild is involved. The fixture's filesystem serving boundary is limited to `web/`; Vite's disposable cache and evidence writes are isolated below this helper directory.

For phone layout, click **Open 320px phone preview** and run the same suite inside that embedded viewport. This is an actual 320 CSS-pixel browsing context, not a physical phone or touch hardware test. For the reduced-motion and unavailable-catalog paths, open `http://127.0.0.1:5278/?reduced=1&catalog-failure=1`. That fixture mocks only its own matchMedia result; it does not change system preferences. The checks verify that the component stops connection animation and uses manual wave highlighting. Production CSS also includes the native reduced-motion media query.

## Recorded results — 2026-12-15

| Verification | Result | Measured detail |
| --- | --- | --- |
| Node validation/model tests | 18/18 passed | 131.77 ms test-run duration |
| Desktop component interactions | 33/33 passed | 1280 × 720; 4,177 ms suite; page width 1280 |
| Phone component interactions | 33/33 passed | 320 × 1100; 4,091 ms suite; page width 320 |
| Reduced-motion + catalog fallback | 33/33 passed | 1280 × 720; 4,008 ms suite |
| Large design | Passed in every interaction run | 40 selectable services, 100 event routes, End-key navigation and internal scrolling |
| Local analysis benchmark | 100 maximum-size designs | 29.49 ms total; 0.295 ms mean on this Mac |
| Browser console | No messages | Cindy built-in browser, rsb-webview |

Full receipts: [interaction-results.json](fixture/evidence/interaction-results.json), [node-tests.txt](fixture/evidence/node-tests.txt) and [clean final development log](fixture/evidence/vite-log.txt). Visual review captures: [desktop reduced-motion map](fixture/evidence/desktop.webp), [320px map viewport](fixture/evidence/phone-320.webp). The fixture server was stopped after verification.

The normalized sample digest matches `678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503`. Both accepted and rejected cases cover collection/identifier limits, reserved Windows service IDs, unexpected executable fields, dependency cycles, event-cycle review, dangling/duplicate references, defaults, custom stacks/targets, safe imports, export normalization and parent-form recovery.

## Accessibility and limits

The actual component interaction suites exercise arrow/Home/End navigation, visible service buttons with accessible names, synchronized text-directory fallback, no nested forms, explicit archive consent, reduced-motion behavior, recoverable JSON errors, disabled context and contained map scrolling. All three final browser runs found zero visible non-checkbox controls below 44 px high; checkbox labels supply larger hit regions. Focus styling, named fields, polite notices and focus restoration are included. These checks are not a full WCAG audit, assistive-technology certification or physical touch-device test.

No production project, real upload, account, credential, paid model, cloud resource, generated application runtime or service/OS build was tested. Diagram and checklist content is design intent. Starter vs design-only support comes from the generated archive manifest and independent runtime receipts, owned by the integration/backend work. The API and download behavior here were exercised with a synthetic callback; actual authorization, queue processing, authenticated ZIP delivery and final app integration remain to be verified by the lead.
