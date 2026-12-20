# Nexora Studio — Brand

**Nexora Studio** · studio.cuteadmoa.site

## Mark

Geometric **N nexus** mark: left pillar violet, diagonal gradient violet → pink,
right pillar cyan, pink orbit node on a tilted cyan orbit ring. Drawn on a
transparent background (`logo-mark.svg`) or on a deep rounded square
(`favicon.svg`, background `#050816`, corner radius 112/512).

| File | Use |
|---|---|
| `logo.svg` | Horizontal lockup: mark + "Nexora Studio" + domain (transparent) |
| `logo-mark.svg` | Mark only, transparent — headers, watermarks, overlays |
| `favicon.svg` | Deep rounded-square variant — browser favicon (`web/public/favicon.svg`) |
| `generate-icons.py` | Pillow script drawing the same mark at 1024 and exporting all raster icons |

## Palette

| Name | HEX | RGB | Use |
|---|---|---|---|
| Deep (background) | `#050816` | 5, 8, 22 | Page/app background, icon ground |
| Violet | `#7C3AED` | 124, 58, 237 | Left pillar, diagonal start, "Studio" word |
| Cyan | `#06B6D4` | 6, 182, 212 | Right pillar, orbit ring, domain line |
| Pink | `#EC4899` | 236, 72, 153 | Diagonal end, orbit node |
| White | `#FFFFFF` | 255, 255, 255 | "Nexora" wordmark on dark |

Gradient: `#7C3AED` → `#EC4899` along the N diagonal (top-left → bottom-right).

## Usage

- On dark (`#050816`) backgrounds use the mark as-is; on light backgrounds the
  violet/cyan/pink pillars remain legible, but prefer placing on deep dark.
- Minimum size: 16 px (favicon). Below that the orbit ring drops out visually —
  pillars + diagonal + node still read as "N".
- Do not recolor pillars, stretch, rotate, or add outlines/shadows.
- App icons: full-bleed `#050816` ground (OS applies its own mask); Android
  adaptive foregrounds use the transparent variant centered in the safe zone.

## Regenerating icons

```sh
python3 brand/generate-icons.py   # from repo root, requires Pillow
```

Exports `web/public/logo.png` (transparent, 512), `web/public/favicon.ico`, `favicon-{16,32,48}.png`, `favicon.svg`,
`apple-touch-icon.png` (180), `android-chrome-{192,512}.png`, `og-image.png`
(1200×630), `clients/assets/icon.png` (1024); overwrites every existing
`ic_launcher*.png` in `clients/android/.../mipmap-*` and every `splash.png`
at its current dimensions with the mark centered. It also exports the iOS `AppIcon-512@2x.png` and Splash imageset PNGs
(preserved sizes). No other files are touched.
