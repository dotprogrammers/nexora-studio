#!/usr/bin/env python3
"""Generate the shell's simple N/ monogram with Python's standard library."""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parent.parent
BG = (5, 8, 22)  # #050816
PRIMARY = (124, 58, 237)  # #7C3AED
ACCENT_CYAN = (6, 182, 212)  # #06B6D4
ACCENT_PINK = (236, 72, 153)  # #EC4899


def png(path, size, mark_scale=1):
    pixels = bytearray(bytes(BG) * size * size)

    def polygon(points, color):
        points = [((x - 64) * mark_scale * size / 128 + size / 2,
                   (y - 64) * mark_scale * size / 128 + size / 2)
                  for x, y in points]
        for y in range(max(0, int(min(p[1] for p in points))), min(size, int(max(p[1] for p in points)) + 1)):
            intersections = []
            for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
                if (ay <= y + .5 < by) or (by <= y + .5 < ay):
                    intersections.append(ax + (y + .5 - ay) * (bx - ax) / (by - ay))
            intersections.sort()
            for a, b in zip(intersections[::2], intersections[1::2]):
                left, right = max(0, round(a)), min(size, round(b))
                offset = (y * size + left) * 3
                pixels[offset:offset + (right - left) * 3] = bytes(color) * (right - left)

    polygon([(26, 35), (54, 35), (68, 46), (68, 61), (58, 70), (73, 93), (54, 93), (41, 72), (41, 93), (26, 93)], PRIMARY)
    polygon([(41, 48), (52, 48), (54, 50), (54, 57), (51, 59), (41, 59)], BG)
    polygon([(84, 35), (101, 35), (80, 93), (63, 93)], ACCENT_CYAN)
    polygon([(94, 84), (103, 84), (103, 93), (94, 93)], ACCENT_PINK)

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)

    raw = b''.join(b'\x00' + pixels[y * size * 3:(y + 1) * size * 3] for y in range(size))
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
    data += chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


png(ROOT / 'assets/icon.png', 1024)
png(ROOT / 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024)
for path in (ROOT / 'ios/App/App/Assets.xcassets/Splash.imageset').glob('*.png'):
    png(path, 1024, .3)
for density, size in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    base = ROOT / f'android/app/src/main/res/mipmap-{density}'
    for name in ['ic_launcher', 'ic_launcher_round']:
        png(base / f'{name}.png', size)
    png(base / 'ic_launcher_foreground.png', round(size * 2.25), .7)
for path in (ROOT / 'android/app/src/main/res').glob('drawable*/splash.png'):
    png(path, 512, .3)
print('Generated desktop, iOS and Android brand assets.')
