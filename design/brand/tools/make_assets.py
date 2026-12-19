"""Generate the app icons: the mascot's face (the default since 2026-12-18) and the د mark.

Mascot (2026-12-18): the default icon on every platform is the Calendar mascot's face, cut
from her everyday drawing (design/character/variants/character-stand-open.svg) on the tangerine tile.
The «د» stays as a choice in Settings › «آیکون برنامه»: public/icon-letter-*.png + manifest-letter.json
on the web (src/appIcon.js), AppIconLetter on iOS, the .LauncherLetter alias on Android.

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
import re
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



# The mascot's face. Her drawing is a 1024 box (white silhouette + ink); it is scaled by MASCOT_SCALE
# and placed so the top of her bun sits MASCOT_TOP from the tile's top and MASCOT_CX (a drawing x,
# the middle of her head) on the tile's centre line. Her coat runs off the bottom edge, so she reads
# as a portrait rather than a floating head. The face stays inside a maskable icon's safe circle
# (radius 0.4 of the tile); only the top of the bun may touch it.
MASCOT_SRC = Path(__file__).resolve().parents[2] / "character/variants/character-stand-open.svg"
MASCOT_SCALE = 1.8
MASCOT_TOP = 135
MASCOT_CX = 510
MASCOT_BUN_TOP = 70        # the drawing's own y of the top of her bun


def mascot_paths():
    """[(fill, d)] of the drawing: the white silhouette first, then the ink."""
    src = MASCOT_SRC.read_text()
    return re.findall(r'<path fill="(#[0-9a-fA-F]{6})" fill-rule="evenodd" d="([^"]+)"', src)


def mascot_transform():
    """(scale, translate x, translate y) from drawing coordinates to the 1024 tile."""
    k = MASCOT_SCALE
    return k, BOX / 2 - MASCOT_CX * k, MASCOT_TOP - MASCOT_BUN_TOP * k


def mascot_tile(shape):
    k, tx, ty = mascot_transform()
    rx = f' rx="{TILE_RADIUS}"' if shape == "rounded" else ""
    paths = "".join(f'<path fill="{f}" fill-rule="evenodd" d="{d}"/>' for f, d in mascot_paths())
    return svg_box(
        f'<defs><clipPath id="t"><rect width="{BOX}" height="{BOX}"{rx}/></clipPath></defs>'
        f'<rect width="{BOX}" height="{BOX}"{rx} fill="{TANGERINE}"/>'
        f'<g clip-path="url(#t)"><g transform="translate({tx:.2f},{ty:.2f}) scale({k})">{paths}</g></g>'
    )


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
    sets = {
        "icon": (mascot_tile("square"), mascot_tile("rounded")),
        "icon-letter": (tile(TANGERINE, SCALE_FULL_BLEED, "square"), tile(TANGERINE, SCALE_FULL_BLEED, "rounded")),
    }
    for prefix, (maskable, rounded) in sets.items():
        for size in (192, 384, 512):
            render(maskable, f"public/{prefix}-{size}x{size}.png", size)
            render(rounded, f"public/{prefix}-any-{size}x{size}.png", size)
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
IOS_PREVIEW_PX = 132       # 44pt at @3x: the Settings row's choices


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
    # name -> (svg, the LauncherIconModel choice its Settings preview belongs to)
    icons = {
        "AppIcon": (mascot_tile("square"), "mascot"),
        "AppIconLetter": (tile(TANGERINE, SCALE_FULL_BLEED, "square"), "letter"),
        "AppIconDisguised": (svg_box(f'<rect width="{BOX}" height="{BOX}" fill="{DISGUISED_BG}"/>' + DISGUISED_PAGE), "disguised"),
    }
    for name, (svg, choice) in icons.items():
        folder = f"{IOS_ASSETS}/{name}.appiconset"
        render_opaque(svg, f"{folder}/icon-1024.png", BOX)
        write_contents(folder, {
            "images": [{"filename": "icon-1024.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
            "info": {"author": "xcode", "version": 1},
        })
        preview = f"{IOS_ASSETS}/launcher_preview_{choice}.imageset"
        render_opaque(svg, f"{preview}/preview@3x.png", IOS_PREVIEW_PX)
        write_contents(preview, {
            "images": [{"filename": "preview@3x.png", "idiom": "universal", "scale": "3x"}],
            "info": {"author": "xcode", "version": 1},
        })


# Android (2026-12-18): the mascot's adaptive-icon layers, as VectorDrawables. The 1024 tile maps onto
# the middle 72 units (18..90) of the 108-unit adaptive viewport, the part every launcher mask shows;
# outside it the drawing simply continues (no clip), so the parallax wobble never shows an edge. The
# «د» layers are hand-written (ic_launcher_letter_*.xml) and the disguised ones too.
ANDROID_RES = "android-native/app/src/main/res"


def android_vector(paths_xml, comment):
    k, tx, ty = mascot_transform()
    f = 72 / BOX
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        f'<!-- {comment} Generated by design/brand/tools/make_assets.py; do not edit. -->\n'
        '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
        '    android:width="108dp" android:height="108dp"\n'
        '    android:viewportWidth="108" android:viewportHeight="108">\n'
        f'    <group android:scaleX="{k * f:.5f}" android:scaleY="{k * f:.5f}"'
        f' android:translateX="{18 + tx * f:.3f}" android:translateY="{18 + ty * f:.3f}">\n'
        f'{paths_xml}'
        '    </group>\n'
        '</vector>\n'
    )


def build_android():
    paths = mascot_paths()
    colour = {"#ffffff": "#FFFFFFFF", "#141414": "#FF141414"}
    fg = "".join(
        f'        <path android:fillType="evenOdd" android:fillColor="{colour[c.lower()]}"\n'
        f'            android:pathData="{d}"/>\n' for c, d in paths)
    # Android 13+ themed icon: one colour, the launcher tints it. Her ink alone (hair, coat, eyes,
    # mouth): the white of her face stays open, so she reads as a line drawing.
    mono = "".join(
        f'        <path android:fillType="evenOdd" android:fillColor="#FFFFFFFF"\n'
        f'            android:pathData="{d}"/>\n' for c, d in paths if c.lower() == "#141414")
    for name, body, comment in (
        ("ic_launcher_foreground", fg, "The mascot's face (the default launcher icon)."),
        ("ic_launcher_monochrome", mono, "Android 13+ themed icon: the mascot's ink, one colour."),
    ):
        with open(os.path.join(OUT, ANDROID_RES, "drawable", f"{name}.xml"), "w") as fh:
            fh.write(android_vector(body, comment))


if __name__ == "__main__":
    build_web()
    build_ios()
    build_android()
