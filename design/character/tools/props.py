"""Props in the character's own style: white shapes, ink outlines, blush accents.
All coordinates are in the shared 1024 frame. Ink line weights match the drawings (~5 px)."""
INK, WHITE, PINK = '#141414', '#ffffff', '#eedcdb'
LINE = 7


def _shape(d, fill=WHITE, width=LINE):
    return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{width}" stroke-linejoin="round"/>'


def _ink(d, width=LINE):
    return f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{width}" stroke-linecap="round"/>'


def _haloed(d, width=4):
    """An ink line drawn outside the silhouette keeps a white edge, like the rest of her."""
    return (f'<path d="{d}" fill="none" stroke="{WHITE}" stroke-width="{width + 8}" stroke-linecap="round"/>'
            + _ink(d, width))


def _white_line(d, width=5):
    return f'<path d="{d}" fill="none" stroke="{WHITE}" stroke-width="{width}" stroke-linecap="round"/>'


def heart(cx, cy, s, fill=PINK, width=4):
    d = (f'M{cx},{cy + 0.55 * s} C{cx - 1.1 * s},{cy - 0.2 * s} {cx - 0.55 * s},{cy - 0.95 * s} {cx},{cy - 0.35 * s} '
         f'C{cx + 0.55 * s},{cy - 0.95 * s} {cx + 1.1 * s},{cy - 0.2 * s} {cx},{cy + 0.55 * s}Z')
    return _shape(d, fill, width)


def mug_held():
    body = _shape('M515,596 L597,594 L595,660 Q594,679 577,679 L535,680 Q518,679 517,661Z')
    handle = (f'<path d="M596,612 Q630,609 628,634 Q626,657 595,657" fill="none" stroke="{INK}" stroke-width="20"/>'
              f'<path d="M596,612 Q630,609 628,634 Q626,657 595,657" fill="none" stroke="{WHITE}" stroke-width="9"/>')
    rim = _ink('M519,603 Q556,612 593,601', 5)
    steam = _white_line('M541,582 q-9,-12 0,-23 q9,-11 0,-23') + _white_line('M571,582 q-9,-12 0,-23 q9,-11 0,-23')
    return handle + body + rim + heart(556, 634, 15) + steam


def mug_on_ground():
    """Beside her when she sits; outside the silhouette, so the steam is ink with a white edge."""
    body = _shape('M108,826 L184,824 L182,884 Q181,900 166,900 L126,901 Q111,900 110,885Z')
    handle = (f'<path d="M183,840 Q212,838 210,860 Q208,880 182,880" fill="none" stroke="{INK}" stroke-width="19"/>'
              f'<path d="M183,840 Q212,838 210,860 Q208,880 182,880" fill="none" stroke="{WHITE}" stroke-width="8"/>')
    rim = _ink('M112,833 Q146,841 180,831', 4)
    steam = _haloed('M132,808 q-8,-11 0,-21 q8,-10 0,-21', 5) + _haloed('M159,810 q-8,-11 0,-21 q8,-10 0,-21', 5)
    return handle + body + rim + heart(146, 862, 13) + steam


def book_open():
    left = _shape('M474,616 Q515,598 556,614 L556,690 Q515,674 474,690Z')
    right = _shape('M556,614 Q597,598 638,616 L638,690 Q597,674 556,690Z')
    lines = ''.join(_ink(f'M{x0},{y} Q{(x0 + x1) / 2},{y - 5} {x1},{y}', 4)
                    for x0, x1, y in [(486, 545, 628), (486, 540, 640), (567, 626, 628), (567, 620, 640)])
    return left + right + _ink('M556,614 L556,690', 4) + lines


def hot_water_bottle():
    neck = _shape('M541,562 L571,562 L571,592 L541,592Z')
    cap = _shape('M534,546 L578,546 L578,566 L534,566Z') + _ink('M546,550 L546,562 M556,550 L556,562 M566,550 L566,562', 4)
    body = _shape('M512,600 Q512,586 528,586 L584,586 Q600,586 600,600 L600,668 Q600,684 584,684 '
                  'L528,684 Q512,684 512,668Z', PINK)
    stitches = ''.join(_ink(f'M{524},{y} L{588},{y}', 4) for y in (606, 620, 634))
    return body + neck + cap + stitches


def cushion():
    d = ('M492,598 Q520,586 555,594 Q590,586 618,598 Q628,630 618,684 Q590,696 555,688 '
         'Q520,696 492,684 Q482,640 492,598Z')
    tufts = (_ink('M492,598 l-10,-9 M618,598 l10,-9', 4))
    stitch = _ink('M503,610 Q555,600 607,610 M503,672 Q555,682 607,672', 4)
    return tufts + _shape(d) + stitch + heart(555, 636, 17)


def lantern():
    """Held by its handle; every part is white with ink lines so it reads against the black coat."""
    handle = _white_line('M538,686 Q555,716 572,686', 7)
    top = _shape('M532,704 L578,704 L590,720 L520,720Z')
    body = _shape('M525,720 L585,720 L582,796 L528,796Z')
    bars = _ink('M545,724 L545,792 M565,724 L565,792', 4)
    flame = f'<ellipse cx="555" cy="758" rx="11" ry="17" fill="{PINK}" stroke="{INK}" stroke-width="4"/>'
    base = _shape('M519,796 L591,796 L584,810 L526,810Z')
    return handle + top + body + flame + bars + base


def notebook():
    book = _shape('M506,590 L604,586 L606,684 L508,688Z')
    rings = ''.join(f'<circle cx="{x}" cy="589" r="4" fill="{WHITE}" stroke="{INK}" stroke-width="3"/>'
                    for x in (522, 540, 558, 576, 594))
    lines = ''.join(_ink(f'M520,{y} L592,{y - 2}', 4) for y in (612, 628, 644))
    tick = _ink('M528,664 l9,9 l18,-20', 5)
    return book + rings + lines + tick


def sprout_pot():
    stem = _white_line('M556,630 Q554,600 558,572', 6) + _ink('M556,630 Q554,600 558,572', 4)
    leaf_l = _shape('M557,592 Q528,590 520,566 Q546,562 557,592Z')
    leaf_r = _shape('M558,580 Q586,576 596,552 Q568,550 558,580Z')
    pot = _shape('M522,628 L590,628 L582,684 L530,684Z', PINK)
    rim = _shape('M516,620 L596,620 L596,634 L516,634Z')
    return stem + leaf_l + leaf_r + pot + rim


def balloon():
    """A heart balloon on a string from her raised hand (wave pose)."""
    string = _haloed('M797,318 Q815,262 848,226', 5)
    return string + heart(858, 172, 72, PINK, 7) + _white_line('M826,150 q8,-13 22,-15', 6)


def flower():
    """A small flower in her lower hand (wave pose)."""
    stem = _haloed('M288,652 Q280,606 262,566', 6)
    leaf = _shape('M282,616 Q254,604 248,582 Q276,586 282,616Z')
    petals = ''.join(f'<ellipse cx="{262 + 21 * dx}" cy="{540 + 21 * dy}" rx="15" ry="15" fill="{WHITE}" '
                     f'stroke="{INK}" stroke-width="6"/>'
                     for dx, dy in [(0, -1), (0.95, -0.31), (0.59, 0.81), (-0.59, 0.81), (-0.95, -0.31)])
    centre = f'<circle cx="262" cy="540" r="12" fill="{PINK}" stroke="{INK}" stroke-width="5"/>'
    return stem + leaf + petals + centre


def flower_in_hair():
    """The flower tucked into her hair beside her face when she sits."""
    cx, cy = 650, 232
    leaf = _shape(f'M{cx - 4},{cy + 18} Q{cx - 34},{cy + 30} {cx - 46},{cy + 14} Q{cx - 22},{cy + 2} {cx - 4},{cy + 18}Z')
    petals = ''.join(f'<ellipse cx="{cx + 19 * dx:.1f}" cy="{cy + 19 * dy:.1f}" rx="14" ry="14" fill="{WHITE}" '
                     f'stroke="{INK}" stroke-width="6"/>'
                     for dx, dy in [(0, -1), (0.95, -0.31), (0.59, 0.81), (-0.59, 0.81), (-0.95, -0.31)])
    centre = f'<circle cx="{cx}" cy="{cy}" r="11" fill="{PINK}" stroke="{INK}" stroke-width="5"/>'
    return leaf + petals + centre



def pomegranate():
    """Yalda's pomegranate: a round fruit with a bold white crown, a highlight and a leaf. No cut
    side: at 112px any seeds read as a little face (tried 2026-11-23)."""
    fruit = _shape('M556,590 C622,590 640,640 624,680 C606,716 506,716 488,680 C472,640 490,590 556,590Z', PINK, 9)
    leaf = _shape('M590,592 Q622,560 652,572 Q628,604 590,592Z', WHITE, 6)
    crown = _shape('M524,600 L514,560 L540,578 L556,546 L572,578 L598,560 L588,600Z', WHITE, 7)
    shine = _white_line('M512,640 Q514,616 532,604', 9)
    return fruit + leaf + crown + shine
