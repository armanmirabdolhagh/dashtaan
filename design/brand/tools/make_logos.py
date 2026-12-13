"""Master logo files for design/brand/: mark, app icon, and the light/dark lockups with outlined text.

Run: VAZIRMATN_DIR=/path/to/vazirmatn/fonts/ttf python3 design/brand/tools/make_logos.py
Needs: pip install cairosvg fonttools uharfbuzz, and Vazirmatn TTFs (npm pack vazirmatn).
"""
import os
from pathlib import Path
import cairosvg
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from mark import mark_dal
from make_assets import tile, TANGERINE, INK, PAPER, SCALE_FULL_BLEED

OUT = Path(__file__).resolve().parents[1]
FONT_DIR = Path(os.environ.get("VAZIRMATN_DIR", "."))
LOCKUP_W, LOCKUP_H = 2200, 1024
LOCKUP_MARK_SCALE = 0.95
LOCKUP_MARK_X = 1130
TEXT_RIGHT_EDGE = 1170


def text_to_path(text, font_file, size, right_x, baseline):
    """Shape with HarfBuzz (Persian joining) and outline, right-aligned at right_x."""
    font_path = str(FONT_DIR / font_file)
    font = hb.Font(hb.Face(hb.Blob.from_file_path(font_path)))
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf)
    tt = TTFont(font_path)
    glyphs, order = tt.getGlyphSet(), tt.getGlyphOrder()
    scale = size / tt["head"].unitsPerEm
    start = right_x - sum(p.x_advance for p in buf.glyph_positions) * scale
    pen, cursor = SVGPathPen(glyphs), 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        dx = start + (cursor + pos.x_offset) * scale
        glyphs[order[info.codepoint]].draw(TransformPen(pen, (scale, 0, 0, -scale, dx, baseline - pos.y_offset * scale)))
        cursor += pos.x_advance
    return pen.getCommands()


def lockup(mark_stroke, text_color):
    fa = text_to_path("دشتان", "Vazirmatn-Bold.ttf", 400, TEXT_RIGHT_EDGE, 600)
    en = text_to_path("D A S H T A A N", "Vazirmatn-Medium.ttf", 96, TEXT_RIGHT_EDGE, 780)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {LOCKUP_W} {LOCKUP_H}">'
            f'<g transform="translate({LOCKUP_MARK_X} 0)">{mark_dal(mark_stroke, TANGERINE, LOCKUP_MARK_SCALE)}</g>'
            f'<path d="{fa}" fill="{text_color}"/><path d="{en}" fill="{text_color}"/></svg>')


def save(name, svg, png_width):
    (OUT / f"{name}.svg").write_text(svg)
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(OUT / f"{name}.png"), output_width=png_width)


if __name__ == "__main__":
    save("mark", f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{mark_dal(INK, TANGERINE)}</svg>', 1024)
    save("app-icon", tile(TANGERINE, SCALE_FULL_BLEED, "rounded"), 1024)
    save("logo-light", lockup(INK, INK), 1100)
    save("logo-dark", lockup(PAPER, PAPER), 1100)
