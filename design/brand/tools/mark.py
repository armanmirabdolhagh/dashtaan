"""Dashtan mark: a geometric د (first letter of دشتان) ending in a tangerine day-dot.

Geometry lives in a 1024 box at scale 1; `mark_dal` scales it about the box centre.
"""
import math

STROKE = 128
TOP = (470.0, 330.0)
ELBOW = (700.0, 668.0)
ELBOW_RADIUS = 230.0   # smaller pinches the inner corner into a cusp; larger turns it blobby
CURVE_TENSION = 0.6    # cubic handle length toward the elbow
BASE_END_X = 400.0
DOT_GAP = 54.0
OPTICAL_CENTRE = (512.0, 500.0)  # a touch above true centre: the heavy base sits low
CURVE_SAMPLES = 64


def _cubic_point(p0, p1, p2, p3, t):
    u = 1 - t
    return tuple(u**3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t**3 * d
                 for a, b, c, d in zip(p0, p1, p2, p3))


def _raw_geometry():
    """Unshifted control points of the stroke and the dot centre."""
    dx, dy = ELBOW[0] - TOP[0], ELBOW[1] - TOP[1]
    length = math.hypot(dx, dy)
    curve_start = (ELBOW[0] - ELBOW_RADIUS * dx / length, ELBOW[1] - ELBOW_RADIUS * dy / length)
    curve_end = (ELBOW[0] - ELBOW_RADIUS, ELBOW[1])
    handle_in = tuple(s + CURVE_TENSION * (e - s) for s, e in zip(curve_start, ELBOW))
    handle_out = tuple(s + CURVE_TENSION * (e - s) for s, e in zip(curve_end, ELBOW))
    dot = (BASE_END_X - STROKE - DOT_GAP, ELBOW[1])
    return [TOP, curve_start, handle_in, handle_out, curve_end, (BASE_END_X, ELBOW[1])], dot


def _centring_shift(points, dot):
    """Offset that puts the ink's bounding box on OPTICAL_CENTRE (curve extent sampled, not guessed)."""
    curve = [_cubic_point(*points[1:5], i / CURVE_SAMPLES) for i in range(CURVE_SAMPLES + 1)]
    xs = [p[0] for p in curve + [points[0], points[5]]] + [dot[0]]
    ys = [p[1] for p in curve + [points[0], points[5]]] + [dot[1]]
    half = STROKE / 2
    left, right = min(xs) - half, max(xs) + half
    top, bottom = min(ys) - half, max(ys) + half
    return OPTICAL_CENTRE[0] - (left + right) / 2, OPTICAL_CENTRE[1] - (top + bottom) / 2


def mark_dal(stroke, accent, scale=1.0):
    points, dot = _raw_geometry()
    shift_x, shift_y = _centring_shift(points, dot)

    def place(pt):
        return 512 + (pt[0] + shift_x - 512) * scale, 512 + (pt[1] + shift_y - 512) * scale

    top, c_start, h_in, h_out, c_end, base_end = (place(p) for p in points)
    dot_x, dot_y = place(dot)
    width = STROKE * scale
    path = (f"M{top[0]:.1f} {top[1]:.1f} L{c_start[0]:.1f} {c_start[1]:.1f} "
            f"C{h_in[0]:.1f} {h_in[1]:.1f} {h_out[0]:.1f} {h_out[1]:.1f} {c_end[0]:.1f} {c_end[1]:.1f} "
            f"L{base_end[0]:.1f} {base_end[1]:.1f}")
    return (f'<path d="{path}" fill="none" stroke="{stroke}" stroke-width="{width:.1f}" '
            f'stroke-linecap="round" stroke-linejoin="round"/>'
            f'<circle cx="{dot_x:.1f}" cy="{dot_y:.1f}" r="{width / 2:.1f}" fill="{accent}"/>')
