"""Code-cube fidget clicker: < cube > -- code brackets round an isometric cube, code that becomes an object.

    python3 build_code_cube.py   -> code_cube_cap.3mf, code_cube_base.3mf, code_cube_base_keyring.3mf

Switch fit, cap, base and keyring loop all come from ../EL clicker/build_clicker.py; only the mark
is drawn here. The cube's three faces are raised to different heights, so it reads as a cube under
the thumb as well as by eye. The maker's EL mark is inlaid flush in the underside of the base.
"""
import os
import sys

import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../EL clicker"))
import build_clicker as ck  # noqa: E402

CUBE_R = 10.4                      # centre to corner of the cube's hexagon
SEAM = 1.1                         # cap colour showing between two faces
FACE_T = dict(top=2.0, left=1.6, right=1.2)   # raised heights, whole 0.2 mm layers
STROKE = 3.4                       # bracket stroke, round ends
BRACKET_W, BRACKET_H = 5.2, 13.6   # centreline size of one bracket
BRACKET_GAP = 1.6                  # cube side to the bracket's nearest edge
BRACKET_T = 2.0
CLOSE_R = 14.0                     # a soft waist either side of the cube, not a wavy edge
MAKER_H = 19.0                     # height of the EL mark under the base
MAKER_T = 0.6                      # inlay depth: three 0.2 mm layers, under the 1 mm floor of the post well
MAKER_EDGE = 3.0                   # least base showing round it
CAP_COLOR, BRACKET_COLOR, CUBE_COLOR, BASE_COLOR, MAKER_COLOR = 1, 2, 2, 2, 1


def hexpt(deg):
    return CUBE_R * np.cos(np.radians(deg)), CUBE_R * np.sin(np.radians(deg))


def faces():
    o = (0.0, 0.0)
    f = dict(top=[o, hexpt(30), hexpt(90), hexpt(150)],
             left=[o, hexpt(150), hexpt(210), hexpt(270)],
             right=[o, hexpt(270), hexpt(330), hexpt(30)])
    # inset by half a seam, then soften the corners
    return {k: ck.off(Polygon(p).buffer(-SEAM / 2 - 0.4, join_style=2), 0.4) for k, p in f.items()}


def brackets():
    x = CUBE_R * np.cos(np.radians(30)) - SEAM / 2 + BRACKET_GAP + STROKE / 2
    right = LineString([(x, BRACKET_H / 2), (x + BRACKET_W, 0), (x, -BRACKET_H / 2)]).buffer(STROKE / 2, quad_segs=24)
    return unary_union([right, affinity.scale(right, -1, 1, origin=(0, 0))])


def raised(dx, dy):
    def up(poly, h):
        return ck.chamfered(affinity.translate(poly, dx, dy), ck.CAP_T, ck.CAP_T + h, top=ck.CH)
    return dict(brackets=up(brackets(), BRACKET_T),
                cube=ck.Manifold.batch_boolean([up(p, FACE_T[k]) for k, p in faces().items()], ck.OpType.Add))


def maker_mark(outer):
    """The EL mark, mirrored so it reads right when the clicker is turned over sideways."""
    g = ck.logo()
    k = MAKER_H / (g.bounds[3] - g.bounds[1])
    g = affinity.scale(g, -k, k, origin=(0, 0))
    x0, y0, x1, y1 = outer.bounds
    g = affinity.translate(g, (x0 + x1) / 2, (y0 + y1) / 2)
    assert outer.buffer(-MAKER_EDGE).contains(g) and MAKER_T < ck.WELL_Z
    return g


def build():
    solids, shapes = ck.build(unary_union([*faces().values(), brackets()]), raised, CLOSE_R)
    g = maker_mark(shapes["outer"])
    solids["maker"] = ck.prism(g, 0, MAKER_T)
    for k in ("base", "base_keyring"):
        solids[k] = solids[k] - ck.prism(g, -1, MAKER_T)
    return solids, shapes


if __name__ == "__main__":
    solids, _ = build()
    m = {k: ck.to_mesh(v) for k, v in solids.items()}
    ck.write_3mf_parts(f"{HERE}/code_cube_cap.3mf", [("Cap", m["cap"], CAP_COLOR), ("Brackets", m["brackets"], BRACKET_COLOR),
                                                     ("Cube", m["cube"], CUBE_COLOR)], "Code cube clicker cap")
    ck.write_3mf_parts(f"{HERE}/code_cube_base.3mf", [("Base", m["base"], BASE_COLOR), ("EL logo", m["maker"], MAKER_COLOR)], "Code cube clicker base")
    ck.write_3mf_parts(f"{HERE}/code_cube_base_keyring.3mf", [("Base", m["base_keyring"], BASE_COLOR), ("EL logo", m["maker"], MAKER_COLOR)],
                         "Code cube clicker base, keyring")
    for k, t in m.items():
        print(f"{k:13s} {np.round(t.extents, 2)} mm  {t.volume / 1000:.2f} cm3  bodies {t.body_count}")
