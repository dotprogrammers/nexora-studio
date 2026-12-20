#!/usr/bin/env python3
"""Generate Nexora Studio icons from the geometric N nexus mark (Pillow).

Mark (512-space, mirrors brand/*.svg):
  left pillar violet #7C3AED, diagonal gradient violet->pink #EC4899,
  right pillar cyan #06B6D4, pink orbit node, cyan orbit ellipse.
  Background deep #050816.
Run: python3 brand/generate-icons.py   (from repo root)
"""
import glob, os, shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BG = (5, 8, 22)          # #050816
VIOLET = (124, 58, 237)  # #7C3AED
CYAN = (6, 182, 212)     # #06B6D4
PINK = (236, 72, 153)    # #EC4899
WHITE = (255, 255, 255)

def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

def gradient_512():
    """512x512 violet->pink gradient along the (1,1) diagonal."""
    im = Image.new("RGB", (512, 512))
    px = im.load()
    for y in range(512):
        for x in range(512):
            t = max(0.0, min(1.0, ((x - 128) + (y - 128)) / 512.0))
            px[x, y] = lerp(VIOLET, PINK, t)
    return im

GRAD512 = gradient_512()

def xform(pt, scale, size, ss):
    # base 512-coords -> canvas coords (canvas = size*ss, mark centered)
    factor = size * ss * scale / 512
    return (size * ss / 2 + (pt[0] - 256) * factor,
            size * ss / 2 + (pt[1] - 256) * factor)

def render(size, bg="dark", mark_scale=1.0):
    """Render an icon of `size`px. bg: dark|rounded|transparent."""
    ss = max(4, min(16, 1024 // max(1, size) + 4))
    W = size * ss
    if bg == "transparent":
        im = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    else:
        im = Image.new("RGBA", (W, W), BG + (255,))
        if bg == "rounded":
            mask = Image.new("L", (W, W), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, W - 1], radius=int(112 * ss * size / 512), fill=255)
            base = Image.new("RGBA", (W, W), (0, 0, 0, 0))
            base.paste(im, (0, 0), mask)
            im = base
    k = ss * mark_scale  # base-unit -> px factor (at size==512)
    # orbit ellipse on overlay, rotated -24deg (SVG) == Pillow rotate(+24)
    ov = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    cx, cy = W / 2, W / 2
    rx, ry = 208 * k * size / 512, 84 * k * size / 512
    od.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=CYAN + (115,), width=max(2, int(6 * k * size / 512)))
    ov = ov.rotate(24, resample=Image.BICUBIC, center=(cx, cy))
    im.alpha_composite(ov)
    # diagonal gradient polygon
    poly512 = [(128, 128), (192, 128), (384, 384), (320, 384)]
    poly = [xform(p, mark_scale, size, ss) for p in poly512]
    mask = Image.new("L", (W, W), 0)
    ImageDraw.Draw(mask).polygon(poly, fill=255)
    grad = GRAD512.resize((W, W), Image.BICUBIC).convert("RGBA")
    im.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(im)
    # pillars
    for (x0, y0), (x1, y1), col in [((128,128),(192,384),VIOLET), ((320,128),(384,384),CYAN)]:
        a = xform((x0, y0), mark_scale, size, ss); b = xform((x1, y1), mark_scale, size, ss)
        d.rectangle([a[0], a[1], b[0], b[1]], fill=col + (255,))
    # orbit node
    c = xform((384, 128), mark_scale, size, ss)
    r = 32 * k * size / 512
    d.ellipse([c[0]-r, c[1]-r, c[0]+r, c[1]+r], fill=PINK + (255,), outline=BG + (255,), width=max(1, int(8 * k * size / 512)))
    return im.resize((size, size), Image.LANCZOS)

def save(im, path, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, **kw)
    print(f"  {os.path.relpath(path, ROOT)}  {im.size} {im.format if hasattr(im,'format') and im.format else ''}")
    return path

def load_font(size):
    cands = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    ]
    for p in cands:
        if os.path.exists(p):
            try: return ImageFont.truetype(p, size)
            except Exception: pass
    try: return ImageFont.load_default(size=size)
    except TypeError: return ImageFont.load_default()

def og_image(path):
    W, H = 1200, 630
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    # accent diagonal gradient bar at bottom (violet->pink->cyan feel via segments)
    for x in range(W):
        t = x / W
        col = lerp(VIOLET, PINK, t * 2) if t < 0.5 else lerp(PINK, CYAN, (t - 0.5) * 2)
        d.line([(x, H - 10), (x, H)], fill=col)
    mark = render(1024, bg="dark", mark_scale=1.0).resize((360, 360), Image.LANCZOS)
    # paste mark cropped to its dark square (same bg color, seamless)
    im.paste(mark, (90, (H - 360) // 2 - 10))
    f1 = load_font(92)
    while d.textlength("Nexora Studio", font=f1) > 625:
        f1 = load_font(f1.size - 2)
    f2 = load_font(40)
    d.text((510, 235), "Nexora Studio", font=f1, fill=WHITE)
    d.text((514, 345), "studio.cuteadmoa.site", font=f2, fill=CYAN)
    im.save(path)
    print(f"  {os.path.relpath(path, ROOT)}  {im.size}")

def splash(width, height, mark):
    # Some Android screens are wider than they are tall. Never stretch the mark.
    size = min(width, height)
    page = Image.new("RGB", (width, height), BG)
    page.paste(mark.resize((size, size), Image.LANCZOS), ((width-size)//2, (height-size)//2))
    return page


def main():
    web = os.path.join(ROOT, "web/public")
    print("== web ==")
    master = render(1024).convert("RGB")
    save(render(512, bg="transparent"), os.path.join(web, "logo.png"))
    save(master, os.path.join(web, "favicon.ico"), sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
    for s in (16, 32, 48):
        save(render(s, bg="rounded", mark_scale=1.15), os.path.join(web, f"favicon-{s}.png"))
    save(render(180, bg="dark", mark_scale=1.0), os.path.join(web, "apple-touch-icon.png"))
    save(master.resize((192,192), Image.LANCZOS), os.path.join(web, "android-chrome-192x192.png"))
    save(master.resize((512,512), Image.LANCZOS), os.path.join(web, "android-chrome-512x512.png"))
    og_image(os.path.join(web, "og-image.png"))
    shutil.copyfile(os.path.join(ROOT, "brand/favicon.svg"), os.path.join(web, "favicon.svg"))
    print("  web/public/favicon.svg (copied)")

    generate_clients(master)


def generate_clients(master=None):
    if master is None:
        master = render(1024).convert("RGB")
    print("== clients/assets ==")
    save(master, os.path.join(ROOT, "clients/assets/icon.png"))

    print("== android launchers (preserve existing sizes) ==")
    for p in sorted(glob.glob(os.path.join(ROOT, "clients/android/app/src/main/res/mipmap-*/ic_launcher*.png"))):
        w, h = Image.open(p).size
        fg = "foreground" in os.path.basename(p)
        im = render(w, bg="transparent", mark_scale=.76) if fg else render(w, bg="dark", mark_scale=1.0)
        if im.size != (w, h): im = im.resize((w, h), Image.LANCZOS)
        im.save(p); print(f"  {os.path.relpath(p, ROOT)}  {im.size} {'(foreground/transparent)' if fg else ''}")

    print("== android splash (preserve existing sizes) ==")
    splash_mark = render(1024, mark_scale=.78).convert("RGB")
    for p in sorted(glob.glob(os.path.join(ROOT, "clients/android/app/src/main/res/drawable*/splash*.png"))):
        w, h = Image.open(p).size
        im = splash(w, h, splash_mark)
        im.save(p); print(f"  {os.path.relpath(p, ROOT)}  {im.size}")

    print("== ios ==")
    icon = os.path.join(ROOT, "clients/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png")
    if os.path.exists(icon):
        w, h = Image.open(icon).size
        master.resize((w, h), Image.LANCZOS).save(icon); print(f"  {os.path.relpath(icon, ROOT)}  {(w,h)}")
    for p in sorted(glob.glob(os.path.join(ROOT, "clients/ios/App/App/Assets.xcassets/Splash.imageset/*.png"))):
        w, h = Image.open(p).size
        splash(w, h, splash_mark).save(p)
        print(f"  {os.path.relpath(p, ROOT)}  {(w,h)}")
    print("DONE")

if __name__ == "__main__":
    main()
