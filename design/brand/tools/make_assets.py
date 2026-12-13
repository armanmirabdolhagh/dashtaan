"""Generate the PWA's icon assets from the د mark into public/.

The native apps keep their own icons (Android: vector XML in android-native/app/src/main/res/).
Until the Capacitor wrapper (android/) was removed on 2026-10-29 this also wrote its PNG launcher
icons and splash screens; that half was removed 2026-11-23, because it recreated a stray android/.

iOS (2026-11-30): build_ios() writes the app icon and the disguised alternate icon into
ios-native/Dashtan/Resources/App.xcassets (an asset catalog has no vector app icon), plus the two
small previews the Settings «آیکون برنامه» row shows. The disguised page is Android's own
ic_launcher_disguised_foreground.xml geometry, so both apps hide behind the same picture.

Run: python3 design/brand/tools/make_assets.py   (needs: pip install cairosvg pillow)
"""
import io
import json
import os
from pathlib import Path
import cairosvg
from mark import mark_dal

TANGERINE = "#CC4429"
INK = "#141414"
PAPER = "#FFFFFF"
BOX = 1024
TILE_RADIUS = 230          # rounded-square corner for non-masked "any" icons
OUT = str(Path(__file__).resolve().parents[3])  # repo root

# Mark scale per surface; each keeps the ink inside that surface's safe zone
# (measured max ink radius at scale 1 ≈ 315 of a 1024 box).
SCALE_FULL_BLEED = 1.12    # maskable / legacy launcher: safe radius 410 → ink 353
SCALE_FAVICON = 1.3        # tiny sizes need the mark as large as the tile allows
SCALE_BADGE = 1.5          # monochrome notification badge, no tile



def svg_box(body, size=BOX):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">{body}</svg>'


def tile(background, scale, shape):
    shapes = {
        "square": f'<rect width="{BOX}" height="{BOX}" fill="{background}"/>',
        "rounded": f'<rect width="{BOX}" height="{BOX}" rx="{TILE_RADIUS}" fill="{background}"/>',
    }
    return svg_box(shapes[shape] + mark_dal(PAPER, INK, scale))


def render(svg, path, width, height=None):
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    cairosvg.svg2png(bytestring=svg.encode(), write_to=full, output_width=width,
                     output_height=height or width)


def build_web():
    maskable = tile(TANGERINE, SCALE_FULL_BLEED, "square")
    rounded = tile(TANGERINE, SCALE_FULL_BLEED, "rounded")
    for size in (192, 384, 512):
        render(maskable, f"public/icon-{size}x{size}.png", size)
        render(rounded, f"public/icon-any-{size}x{size}.png", size)
    render(svg_box(mark_dal(PAPER, PAPER, SCALE_BADGE)), "public/badge-96x96.png", 96)
    favicon = tile(TANGERINE, SCALE_FAVICON, "rounded")
    os.makedirs(f"{OUT}/public", exist_ok=True)
    with open(f"{OUT}/public/favicon.svg", "w") as f:
        f.write(favicon)


# The disguised icon (Android: ic_launcher_disguised_*.xml, values/ic_launcher_background.xml).
# Android draws it in a 108-unit adaptive viewport of which the middle 72 (18..90) shows; iOS shows
# the whole square, so the same middle 72 units fill the 1024 box.
DISGUISED_BG = "#E8EAED"
DISGUISED_STROKE = "#5F6368"
DISGUISED_PAGE = (
    f'<g transform="scale({BOX / 72}) translate(-18,-18)" stroke="{DISGUISED_STROKE}" stroke-width="3.2"'
    ' stroke-linejoin="round" stroke-linecap="round">'
    '<path d="M38,32 L64,32 L72,40 L72,76 L38,76 Z" fill="#FFFFFF"/>'
    '<path d="M64,32 L64,40 L72,40" fill="none"/>'
    '<path d="M45,50 L65,50 M45,58 L65,58 M45,66 L58,66" fill="none"/></g>'
)
IOS_ASSETS = "ios-native/Dashtan/Resources/App.xcassets"
IOS_PREVIEW_PX = 132       # 44pt at @3x: the Settings row's two choices


def render_opaque(svg, path, width):
    """iOS rejects an app icon with an alpha channel; flatten onto the tile's own colour."""
    from PIL import Image
    png = cairosvg.svg2png(bytestring=svg.encode(), output_width=width, output_height=width)
    full = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    Image.open(io.BytesIO(png)).convert("RGB").save(full, optimize=True)


def write_contents(folder, contents):
    with open(os.path.join(OUT, folder, "Contents.json"), "w") as f:
        json.dump(contents, f, indent=2)
        f.write("\n")


def build_ios():
    icons = {
        "AppIcon": tile(TANGERINE, SCALE_FULL_BLEED, "square"),
        "AppIconDisguised": svg_box(f'<rect width="{BOX}" height="{BOX}" fill="{DISGUISED_BG}"/>' + DISGUISED_PAGE),
    }
    for name, svg in icons.items():
        folder = f"{IOS_ASSETS}/{name}.appiconset"
        render_opaque(svg, f"{folder}/icon-1024.png", BOX)
        write_contents(folder, {
            "images": [{"filename": "icon-1024.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
            "info": {"author": "xcode", "version": 1},
        })
        preview = f"{IOS_ASSETS}/launcher_preview_{'disguised' if name.endswith('Disguised') else 'plain'}.imageset"
        render_opaque(svg, f"{preview}/preview@3x.png", IOS_PREVIEW_PX)
        write_contents(preview, {
            "images": [{"filename": "preview@3x.png", "idiom": "universal", "scale": "3x"}],
            "info": {"author": "xcode", "version": 1},
        })


if __name__ == "__main__":
    build_web()
    build_ios()
