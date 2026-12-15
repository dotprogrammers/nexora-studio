# Native client verification — 2026-12-15

## Additional package verification

The [Android CI build](https://github.com/Riseuplabs-Mission-Control/riseuplabs-studio/actions/runs/49475063804) completed successfully on a Linux runner with Java 21. The downloaded debug artifact matched GitHub's SHA-256 digest. The APK is available in the local dist folder. The macOS workstation also produced an unsigned x64 Windows NSIS installer and an x64 Linux AppImage and tarball. SHA256SUMS identifies the five local packages. Physical devices, production signing and target-OS runtime behavior still need testing.

## Checked locally

- `npm test`: **6/6 pass**. Covers exact HTTPS origin, credential/port/prefix spoofing, dangerous schemes, inherited-origin blob URLs, local-file restrictions, foreign frames and secure resource loading.
- `npm run smoke:desktop`: **pass** with the actual Electron 45.7.0 macOS renderer. Confirmed sandbox/context isolation, disabled Node integration and webviews, no `process` in the page, rendered offline screen, fixed retry URL and rejection of a lookalike domain with `ERR_BLOCKED_BY_CLIENT`.
- `npm run build:ios`: **BUILD SUCCEEDED**, Debug `iphoneos` arm64, `CODE_SIGNING_ALLOWED=NO`. Builds the Capacitor package and custom Swift navigation guard with Xcode 27.2 / iOS SDK 27.2. Minimum deployment target iOS 16.0.
- `npm run pack:mac`: **pass**, macOS arm64 app bundle, version 0.1.0. Code signing was skipped because no valid signing identity was present.
- `node --check desktop/main.cjs`, `node --check scripts/build-native.cjs`: **pass**.
- `plutil -lint` on iOS Info.plist and Xcode project: **pass**.
- Desktop screenshot visually inspected: branded charcoal/ember connection screen, readable heading and reconnect button.

Toolchain: Node 26.10.0, npm 11.19.1, Capacitor 9.2.0, Electron 45.7.0, Electron Builder 26.18.0. All installed JavaScript packages and downloaded desktop runtime are project-local.

## Local artifacts and logs

Paths are relative to `clients/` and ignored by Git:

- `dist/mac-arm64/Riseup Labs Studio.app` — unsigned desktop app, approximately 265 MB.
- `build/ios/Build/Products/Debug-iphoneos/App.app` — unsigned iOS device app, approximately 2.5 MB; compilation artifact, not an installable IPA.
- `build/desktop-smoke.png` — rendered desktop connection view.
- `build/desktop-smoke.log`, `build/ios-build.log`, `build/mac-package.log` — test/build receipts.
- `build/dependency-audit.json` — npm advisory report.

## Gaps and release conditions

- **Android build blocked locally:** `npm run build:android` stops with an actionable prerequisite message because Java/JDK and Android SDK are absent. Native Android project, Gradle wrapper, manifest, branding and navigation plugin exist, but Java compilation and device behavior are unverified. Requires JDK 21 and SDK 37; no SDKs were installed.
- **Windows/Linux testing** — Packages were cross-built on macOS. They have not been run on their target operating systems.
- **No mobile device QA:** iOS compile success does not establish simulator/device rendering, login, keyboard, lifecycle or navigation behavior. No signing, IPA export, Android release keystore, notarization, store submission or deployment was performed.
- **No hosted-service integration claim:** smoke tests exercise the local shell and security policy, not production authentication or application features at the target URL. External OAuth documents, external embeds, downloads and deep links are intentionally blocked and need a specifically designed flow if required.
- **Build-tool dependency advisories:** npm audit reported **12 findings: 11 moderate, 1 high**, all in Electron Builder's development dependency tree. The high finding concerns transitive `tar`; moderate findings include `glob`/`minimatch`. Compatible `npm audit fix` changed nothing; npm's proposed force fix downgrades Electron Builder across a major version. No forced downgrade or untested dependency overrides were applied. The production dependency audit contains no reported vulnerabilities. Reassess the build-tool tree before release and process only trusted inputs in the meantime.

Independent read-only review identified and led to fixes for inherited-origin blob navigation, repeated session listeners, missing desktop branding and Linux DEB maintainer requirements (Linux output now uses AppImage/tar.gz). Source changes are confined to `clients/`; no commits, pushes or global installs were made.
