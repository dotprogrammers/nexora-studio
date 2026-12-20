# Nexora Studio native clients

Five native shells for **https://studio.cuteadmoa.site**, bundle ID `com.cuteadmoa.nexora`, version `0.1.0`.

Flutter was unavailable on the build computer. Android and iOS use Capacitor 9.2.0 with checked-in native projects. macOS, Windows and Linux share Electron 45.7.0. The server supplies the application UI and updates; these clients require connectivity and do not bundle an offline copy of the workspace.

## Setup

Use Node **22.12 or newer** and npm. All JavaScript tools are local to this folder. From `clients/`:

```sh
npm ci
npm run setup:electron
npm test
npm run sync
```

`setup:electron` downloads the pinned desktop runtime; it is explicit because this Electron package no longer has an automatic install lifecycle script. Mobile-only builds do not need this runtime. `sync` regenerates the native copies of `www/` and `capacitor.config.json` and restores the iOS local Swift package links. Run it after changing the URL, native dependencies or bundled connection view. Do not recreate the native projects with `cap add`: that would discard the custom navigation guard and branding.

## Build and package

| Platform | Command | Result | Toolchain |
| --- | --- | --- | --- |
| Android | `npm run build:android` | `android/app/build/outputs/apk/debug/app-debug.apk` | JDK 21, Android SDK 37; set `JAVA_HOME` and `ANDROID_HOME` |
| iOS | `npm run build:ios` | `build/ios/Build/Products/Debug-iphoneos/App.app` | macOS, Xcode 27.2 verified, Swift 6; unsigned device compile |
| macOS | `npm run pack:mac` | `dist/mac-arm64/Nexora Studio.app` on Apple Silicon | macOS; defaults to host architecture |
| macOS distribution | `npm run package:mac` | DMG and ZIP under `dist/` | macOS; Apple credentials needed for trusted distribution |
| Windows | `npm run package:windows` | x64 NSIS installer under `dist/` | Prefer Windows for packaging and runtime QA |
| Linux | `npm run package:linux` | x64 AppImage and tar.gz under `dist/` | Prefer Linux for packaging and runtime QA |

Start desktop development with `npm start`. `npm run open:android` and `npm run open:ios` open the existing native projects when their IDEs are available. Android's Gradle wrapper is checked in; no global Gradle is needed. iOS uses local Swift Package Manager dependencies; CocoaPods is unnecessary. Android supports API 26+, iOS 16+. Electron supports macOS 13+, Windows 10+ and supported modern Linux distributions.

For Android distribution, configure a private release keystore in Android Studio and build an AAB with `./gradlew bundleRelease` from `android/`. For an iOS IPA, select your team and signing identity in Xcode, then Archive and Export. The unsigned `.app` from the scripted check is **not** an installable IPA. Never commit keystores, provisioning profiles, certificates, SDK paths or credentials. Desktop packaging intentionally permits unsigned local builds; no publishing endpoint or update feed is configured. Set signing/notarization credentials outside source control before distribution. Windows and Linux installers still need installation and runtime verification on their target OS.

## Navigation and security

Only the exact HTTPS origin `https://studio.cuteadmoa.site` (implicit or explicit port 443, without credentials) can appear as a remote document. Android and iOS implement this in `StudioNavigationPlugin`; Electron enforces it for document requests, frames, navigation, redirects and popups. There are no wildcard host entries. The bundled connection screen is the sole permitted local fallback document. `blob:`, `data:`, `file:`, HTTP, custom-scheme and foreign-origin navigations are denied. Same-origin popups use the existing desktop window; foreign popups are denied. No untrusted URL is passed to the operating system. The desktop menu can open the fixed Studio URL in the default browser.

This policy deliberately blocks external OAuth login pages, external embeds, arbitrary downloads and deep links. If Studio needs them, design and test the specific authentication/callback or download flow first; do not add a wildcard to `allowNavigation`. WebView sign-in cookies and the system browser are separate, so signing into the browser does not authenticate the shell.

Electron runs sandboxed, with context isolation, no Node integration, no preload/IPC bridge, no webviews, denied permission requests and denied downloads. It allows HTTPS/WSS subresources so the hosted app can use its own secure APIs/CDNs, while restricting document origins. Mobile uses standard HTTPS/TLS validation, no cleartext or mixed content, no extra permission plugins or JavaScript-callable custom native methods. Android backup is disabled. iOS App Transport Security is explicit and inspection is disabled. Native runtime behavior still needs device QA. Keep the pinned runtimes patched as part of normal releases.

`server.url` makes these online shells; Capacitor normally documents it for remote development. Its deliberate use here matches the requested hosted workspace model. Apple/Google store acceptance is **not** established; review minimum-functionality and remote-content requirements before submission. A remotely hosted page may access Capacitor's built-in bridge APIs, so the Studio origin must remain trusted. No additional device-access plugins are installed.

## Branding and verification

Nexora Studio uses navy `#050816`, violet `#7C3AED`, cyan `#06B6D4` and pink `#EC4899`. Run `python3 scripts/generate-assets.py` with Pillow installed to generate the N mark, launch screens and app icons from the [shared brand renderer](../brand/generate-icons.py). The offline screen supports narrow screens, safe areas and keyboard focus, and contains no scripts or native bridge calls.

```sh
npm test                 # origin spoofing, blob URL, local-file and frame/resource policies
npm run smoke:desktop    # actual Electron renderer + blocked foreign-origin load
```

The smoke run writes `build/desktop-smoke.png`. Build outputs, logs, SDK caches and `node_modules/` are ignored; they are not source deliverables. See [VERIFICATION.md](VERIFICATION.md) for the checked results and limitations on the build computer. No SDKs were installed globally, and no artifacts were signed, published or deployed.
