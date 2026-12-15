# Native client verification — 2026-12-15

## Additional package verification

The [first Android CI build](https://github.com/Riseuplabs-Mission-Control/riseuplabs-studio/actions/runs/49475063804) and the [rebuild with updated tooling](https://github.com/Riseuplabs-Mission-Control/riseuplabs-studio/actions/runs/49477259479) passed on Linux with Java 21. The updated artifact matched GitHub’s SHA-256 digest. Its APK passed ZIP integrity checks and contains the manifest, application bytecode, and Capacitor configuration for the exact Studio HTTPS origin. Android installation and runtime behavior remain unverified.

- Latest debug build — `dist/Studio-Android-debug-68049f3.apk`
- Archive SHA-256 — `306736807e067704836ed9ed855f4e6e4cf28f60796d6467ad4b5cef1804cae3`
- APK SHA-256 — `13ae8b178489962d529678ee5426efc2276a33cb55de95032867c54df6a7b8a4`

Both builds are retained separately because CI runners may use different debug signing identities. The original five checksums are in `dist/SHA256SUMS`. Run `shasum -a 256 -c SHA256SUMS-68049f3` in `dist` for the new Android files.

The macOS workstation also produced an unsigned x64 Windows NSIS installer and x64 Linux AppImage and tarball. Production signing and physical-device verification remain open.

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

- **Local Android toolchain** — This Mac lacks JDK 21 and SDK 37. Both Android builds used CI.
- **Windows/Linux testing** — Packages were cross-built on macOS. They have not been run on their target operating systems.
- **Mobile runtime checks pending** — The iPhone 17 simulator boot timed out during a separate simulator build. The build was stopped under memory pressure, and the simulator was confirmed shut down. Only the unsigned device build has compiled. Launch, login, keyboard, lifecycle and navigation still need device tests. No release signing, IPA export, notarization or store submission was performed.
- **Native integration** — Desktop smoke tests cover shell isolation and navigation rules. Hosted login has only been verified in a browser. The current shells restrict external OAuth, external embeds, downloads and deep links. Use the browser for document downloads until native handling has been tested.
- **Build-tool advisories** — The original packages were built before a transitive tar update. The lockfile now pins tar 8.1.8 and a clean install passed the six client policy tests and macOS packaging. The development audit has 11 moderate findings in the Electron packaging toolchain and no high or critical findings. Both the application client and web production dependency audits returned zero findings. Review packaging dependencies again before release.

Independent read-only review identified and led to fixes for inherited-origin blob navigation, repeated session listeners, missing desktop branding and Linux DEB maintainer requirements (Linux output now uses AppImage/tar.gz). The lead integrated these changes in the private repository.
