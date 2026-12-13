"""Compose the hand-drawn character: swap faces between aligned drawings, add props, re-trace to SVG.

All drawings share one 1024x1024 frame. Work happens on a 2048 label map:
0 background, 1 white (silhouette), 2 ink, 3 blush.
"""
import io
import os
import cairosvg
import cv2
import numpy as np
from PIL import Image

SCALE = 2
SIZE = 1024 * SCALE
SRC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + os.sep  # design/character/
INK, WHITE, BLUSH = '#141414', '#ffffff', '#eedcdb'
BG, L_WHITE, L_INK, L_BLUSH = 0, 1, 2, 3

# Face region, 1024 space: covers brows, eyes, nose, mouth and blush; its edge sits on skin or identical hair.
FACE_CENTRE, FACE_RADII = (558, 360), (100, 62)
HOLD_HANDS_BOX = (495, 638, 615, 702)


def to_labels(rgba):
    """Classify a rendered RGBA image into the four labels."""
    alpha = rgba[..., 3] > 128
    rgb = rgba[..., :3].astype(int)
    lum = rgb.sum(2)
    labels = np.zeros(rgba.shape[:2], np.uint8)
    labels[alpha] = L_WHITE
    labels[alpha & (lum < 300)] = L_INK
    pink = alpha & (lum >= 300) & (rgb[..., 0] - rgb[..., 1] > 8)
    labels[pink] = L_BLUSH
    return labels


def render_svg(svg_text):
    png = cairosvg.svg2png(bytestring=svg_text.encode(), output_width=SIZE, output_height=SIZE)
    return np.array(Image.open(io.BytesIO(png)).convert('RGBA'))


def load(name):
    with open(f'{SRC_DIR}character-{name}.svg') as f:
        return to_labels(render_svg(f.read()))


def ellipse_mask(centre, radii):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    cx, cy = (c * SCALE for c in centre)
    rx, ry = (r * SCALE for r in radii)
    return ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1


BLUSH_MARGIN = 30   # 1024 px beyond the face ellipse where a blush can sit
_MASKS = {}


def _face_masks():
    if not _MASKS:
        _MASKS['core'] = ellipse_mask(FACE_CENTRE, FACE_RADII)
        _MASKS['wide'] = ellipse_mask(FACE_CENTRE, tuple(r + BLUSH_MARGIN for r in FACE_RADII))
    return _MASKS['core'], _MASKS['wide']


FEATURE_MAX_AREA = 4000   # 2048 px; brows, lashes and mouths are small, the hair is not


def _strokes_crossing(labels, area, limit):
    """Small ink strokes near the face that reach into area (a brow that pokes past the edge)."""
    ink = (limit & (labels == L_INK)).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(ink)
    keep = np.zeros(ink.shape, bool)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] <= FEATURE_MAX_AREA:
            comp = lab == i
            if (comp & area).any():
                keep |= comp
    return cv2.dilate(keep.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & limit


def with_face(body, face):
    """Return body with the face region taken from face. Blush is part of the face: near the face,
    any blush pixel in either drawing is taken from the incoming face, so no old blush is left behind.
    Brows or lashes that cross the face edge come along whole, from both drawings."""
    core, wide = _face_masks()
    mask = core | (wide & ((body == L_BLUSH) | (face == L_BLUSH)))
    mask |= _strokes_crossing(face, core, wide) | _strokes_crossing(body, core, wide)
    out = body.copy()
    out[mask] = face[mask]
    return out


def box_mask(box):
    m = np.zeros((SIZE, SIZE), bool)
    x0, y0, x1, y1 = (v * SCALE for v in box)
    m[y0:y1, x0:x1] = True
    return m


def resting_face():
    """Closed eyes from asleep-v1, the gentle smile and blush from soft-v2."""
    asleep, soft = load('asleep-v1'), load('soft-v2')
    face = asleep.copy()
    mouth = box_mask((540, 386, 600, 420))
    face[mouth] = soft[mouth]
    blush = (soft == L_BLUSH) & (asleep == L_WHITE)
    face[blush] = L_BLUSH
    return face


WOBBLE_PX = 3.0      # brush-like edge wobble, in 2048 pixels
WOBBLE_GRAIN = 9.0   # how smooth the wobble is (gaussian sigma)


def _wobble(rgba, seed):
    """Displace the prop slightly so its edges read hand-drawn like the character's ink."""
    rng = np.random.default_rng(seed)
    h, w = rgba.shape[:2]
    field = [cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), WOBBLE_GRAIN) for _ in range(2)]
    field = [f / (np.abs(f).max() or 1) * WOBBLE_PX for f in field]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return cv2.remap(rgba, xx + field[0], yy + field[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


MITTEN_MIN_AREA = 800    # 2048 px; ignores coat specks inside the hands box
MITTEN_OUTLINE = 9       # 2048 px; same weight as her other ink outlines


def _redraw_mittens(out, base, box):
    """Put her mittens back on top of a held prop: their white shape and inner lines from the
    base drawing, plus a fresh ink outline, so no coat pixels from between the hands come along."""
    white = (box_mask(box) & (base == L_WHITE)).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(white)
    mittens = np.zeros_like(white)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= MITTEN_MIN_AREA:
            mittens[lab == i] = 1
    filled = mittens.copy()
    contours, _ = cv2.findContours(mittens, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(filled, contours, -1, 1, cv2.FILLED)
    filled = filled.astype(bool)
    ring = cv2.dilate(filled.astype(np.uint8), np.ones((MITTEN_OUTLINE, MITTEN_OUTLINE), np.uint8)).astype(bool) & ~filled
    out = out.copy()
    out[ring] = L_INK
    out[filled] = base[filled]
    return out


def add_prop(labels, prop_svg_body, keep_from=None, keep_box=None, scale=1.0, anchor=(556, 670), seed=1):
    """Paint a prop (SVG elements in 1024 space) over labels.
    scale/anchor: enlarge the prop about a point (the hands, for held props).
    keep_from/keep_box: re-apply those base pixels on top (mittens holding the prop)."""
    ax, ay = anchor
    group = f'<g transform="translate({ax} {ay}) scale({scale}) translate({-ax} {-ay})">{prop_svg_body}</g>'
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{group}</svg>'
    prop = to_labels(_wobble(render_svg(svg), seed))
    out = labels.copy()
    out[prop > 0] = prop[prop > 0]
    if keep_from is not None:
        out = _redraw_mittens(out, keep_from, keep_box)
    return out


def _path_for(mask):
    contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    parts = []
    for c in contours:
        if cv2.contourArea(c) < 6:
            continue
        c = cv2.approxPolyDP(c, 1.0, True).reshape(-1, 2) / SCALE
        if len(c) < 3:
            continue
        pts = [f'{x:g},{y:g}' for x, y in np.round(c, 1)]
        parts.append('M' + 'L'.join(pts) + 'Z')
    return ' '.join(parts)


def to_svg(labels):
    """Trace back into the source format: white silhouette, blush, ink (even-odd paths)."""
    layers = [(WHITE, labels > 0), (BLUSH, labels == L_BLUSH), (INK, labels == L_INK)]
    paths = [f'  <path fill="{c}" fill-rule="evenodd" d="{_path_for(m)}" />' for c, m in layers if m.any()]
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">\n'
            + '\n'.join(paths) + '\n</svg>\n')


# ---- Faces drawn as features only (design/character/faces/, 2026-11-23) ------------------------
# the maintainers drew these faces on her FIRST drawing's head (character-original: tilted, smaller), as ink
# on a transparent 236x326 canvas with no silhouette. They cannot be swapped in as whole files, so
# their features (brows, eyes, nose, mouth, blush: every shape except the two big body outlines)
# are moved onto the current round head: a similarity transform fitted on the eyes, measured once
# on face-smile.svg (all four share one head), applied to every face. The result is a full face
# label image (happy's head with its own features removed) for with_face().

FACES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'faces')
_BODY_OUTLINE_MIN_LEN = 1500   # path data longer than this is the hair+coat or legs outline


def _feature_shapes(svg):
    """(ink shapes, blush shapes) of a features-only face file, as (tag, data) pairs."""
    import re
    styles = dict(re.findall(r'\.(cls-\d)\s*\{[^}]*?fill:\s*(#[0-9a-fA-F]{6})', svg))
    ink, blush = [], []
    for tag, cls, data in re.findall(r'<(polygon|path) class="(cls-\d)" (?:points|d)="([^"]+)"', svg):
        if tag == 'path' and len(data) > _BODY_OUTLINE_MIN_LEN:
            continue
        (ink if styles.get(cls, '#141414').lower() == '#141414' else blush).append((tag, data))
    return ink, blush


def _eye_centres(svg):
    """The two eye shapes of an open-eyed face file: tall polygons left and right of the nose."""
    import re
    found = {}
    for pts in re.findall(r'points="([^"]+)"', svg):
        v = np.array([float(t) for t in re.split(r'[ ,]+', pts.strip())]).reshape(-1, 2)
        if np.ptp(v[:, 1]) <= 12:
            continue
        c = v.mean(0)
        if 90 < c[0] < 115 and 140 < c[1] < 170:
            found['L'] = c
        if 165 < c[0] < 185 and 125 < c[1] < 155:
            found['R'] = c
    return found['L'], found['R']


def _draw_shapes(shapes, M):
    """Rasterise (tag, data) shapes through the 2x3 matrix M (face units -> label pixels)."""
    body = ''.join(f'<{t} {"points" if t == "polygon" else "d"}="{d}"/>' for t, d in shapes)
    a, b, c, d, e, f = M[0, 0], M[1, 0], M[0, 1], M[1, 1], M[0, 2], M[1, 2]
    doc = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}">'
           f'<g fill="#000" fill-rule="evenodd" transform="matrix({a} {b} {c} {d} {e} {f})">{body}</g></svg>')
    rgba = np.array(Image.open(io.BytesIO(cairosvg.svg2png(bytestring=doc.encode()))).convert('RGBA'))
    return rgba[..., 3] > 128


def _bare_face(head):
    """head with every mark that lies mostly inside the face, and all blush near it, removed."""
    core, wide = _face_masks()
    out = head.copy()
    n, lab, st, _ = cv2.connectedComponentsWithStats(((out == L_INK) & wide).astype(np.uint8))
    for i in range(1, n):
        comp = lab == i
        if (comp & ~core).sum() < 0.15 * st[i, cv2.CC_STAT_AREA]:
            out[comp] = L_WHITE
    out[(out == L_BLUSH) & wide] = L_WHITE
    return out


_FACE_FIT = None


def _face_fit():
    """Face-file units -> label pixels, fitted on the eyes of face-smile.svg and happy's head."""
    global _FACE_FIT
    if _FACE_FIT is None:
        core, _ = _face_masks()
        ink = (load('open') == L_INK) & core
        n, _lab, st, cen = cv2.connectedComponentsWithStats(ink.astype(np.uint8))
        eyes = sorted(range(1, n), key=lambda i: -st[i, cv2.CC_STAT_AREA])[:2]  # brows and mouth are smaller
        dst = sorted([cen[i] for i in eyes], key=lambda c: c[0])
        with open(os.path.join(FACES_DIR, 'face-smile.svg')) as f:
            src = _eye_centres(f.read())
        _FACE_FIT, _ = cv2.estimateAffinePartial2D(np.float32(src).reshape(-1, 1, 2), np.float32(dst).reshape(-1, 1, 2))
    return _FACE_FIT


def _polygon_box(data):
    v = np.array([float(t) for t in __import__('re').split(r'[ ,]+', data.strip())]).reshape(-1, 2)
    return v.mean(0), np.ptp(v[:, 1])


def _in_eye_area(centre):
    x, y = centre
    return (90 < x < 120 and 140 < y < 170) or (155 < x < 185 and 125 < y < 155)


def _is_open_eye(shape):
    tag, data = shape
    if tag != 'polygon':
        return False
    centre, height = _polygon_box(data)
    return height > 12 and _in_eye_area(centre)


def drawn_face(name, eyes_from=None):
    """A face label image built from design/character/faces/face-<name>.svg. With eyes_from, the
    open eyes are replaced by that face's eyes (e.g. 'content', closed): a blink frame whose mouth,
    brows and blush stay exactly as they are."""
    with open(os.path.join(FACES_DIR, f'face-{name}.svg')) as f:
        ink, blush = _feature_shapes(f.read())
    if eyes_from:
        with open(os.path.join(FACES_DIR, f'face-{eyes_from}.svg')) as f:
            other, _ = _feature_shapes(f.read())
        ink = [s for s in ink if not _is_open_eye(s)]
        ink += [s for s in other if s[0] == 'polygon' and _in_eye_area(_polygon_box(s[1])[0])]
    _, wide = _face_masks()
    M = _face_fit()
    face = _bare_face(load('happy'))
    if blush:
        face[_draw_shapes(blush, M) & wide & (face == L_WHITE)] = L_BLUSH
    face[_draw_shapes(ink, M) & wide] = L_INK
    return face
