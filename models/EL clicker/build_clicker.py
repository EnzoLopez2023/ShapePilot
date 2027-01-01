"""EL fidget clicker: the interlocking-EL mark on a keycap that rides a Cherry MX style switch.

    python3 build_clicker.py     -> el_clicker_cap.3mf, el_clicker_base.3mf, el_clicker_base_keyring.3mf

The outlines are drawn from ../../interlocking-el.svg. The numbers under "feel" are the switch
interface measured off the user's favourite clicker (a flower-shaped one): no mesh of it is used.
z = 0 is the bed for every part; the switch axis is x = y = 0.
"""
import os
import re

import numpy as np
import trimesh
from manifold3d import CrossSection, FillRule, Manifold, OpType
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
SVG = os.path.join(HERE, "../../interlocking-el.svg")

# --- feel -----------------------------------------------------------------------------------
STEM_L, STEM_W = 4.208, 1.402      # cross slot
STEM_D = 3.0                       # slot depth = tube length
TUBE_R = 2.8
CAP_T = 6.0                        # solid cap, which is where the weight comes from
CAP_POCKET = (15.06, 13.52, 11.62, 10.02, 3.0)   # mouth x, y -> ceiling x, y, depth (clears the housing)
PLATE_Z = 12.0                     # the switch flange rests here
POCKET_Y = 14.31
# half-width in x against z: the body is pinched by the 13.84 ridge at z 7.4-8.0
POCKET_X = [(3.6, 7.37), (6.98, 7.37), (7.42, 6.92), (7.99, 6.92), (8.95, 7.89), (11.26, 7.89), (12.0, 8.63)]
WELL_R, WELL_Z = 2.65, 1.0         # centre post of the switch
# --- shape ----------------------------------------------------------------------------------
SCALE = 0.14                       # logo units (mm at full size) -> mm; stroke = 3.9 mm
LOGO_T = 2.0                       # raised height
BORDER = 2.6                       # cap showing around the logo
CLOSE_R = 5.0                      # how far the outline's inside corners are filled
GAP = 1.5                          # cap to wall, per side
WALL = 2.0
RIM = 8.0                          # wall above PLATE_Z
CH = 0.5                           # edge chamfer
RING_HOLE_R, RING_R, RING_T = 2.5, 5.0, 5.0
CAP_COLOR, LOGO_COLOR, BASE_COLOR = 1, 2, 2
SEG = 48


def logo():
    """The mark, y up, scaled, centred on its bounding box. M/H/V paths only."""
    text = open(SVG).read()
    width = float(re.search(r'stroke-width="([\d.]+)"', text).group(1))
    strokes = []
    for d in re.findall(r'<path d="([^"]+)"', text):
        t, pts, i = d.split(), [], 0
        while i < len(t):
            if t[i] == "M":
                pts.append((float(t[i + 1]), float(t[i + 2]))); i += 3
            elif t[i] == "H":
                pts.append((float(t[i + 1]), pts[-1][1])); i += 2
            elif t[i] == "V":
                pts.append((pts[-1][0], float(t[i + 1]))); i += 2
            else:
                raise ValueError(t[i])
        strokes.append(LineString(pts).buffer(width / 2, quad_segs=SEG // 2))
    g = affinity.scale(unary_union(strokes), SCALE, -SCALE, origin=(0, 0))
    x0, y0, x1, y1 = g.bounds
    return affinity.translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2)


def cs(poly):
    rings = []
    for p in getattr(poly, "geoms", [poly]):
        rings += [np.array(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
    return CrossSection(rings, FillRule.EvenOdd)


def prism(poly, z0, z1):
    return cs(poly).extrude(z1 - z0).translate((0, 0, z0))


def off(poly, d):
    return poly.buffer(d, quad_segs=SEG // 2)


def chamfered(poly, z0, z1, bottom=0.0, top=0.0, steps=5):
    """Prism with stepped 45 degree edges (each step is far under one layer line's width)."""
    out = [prism(poly, z0 + bottom, z1 - top)]
    for i in range(steps):
        if bottom:
            out.append(prism(off(poly, -bottom * (steps - i) / steps), z0 + bottom * i / steps, z0 + bottom))
        if top:
            out.append(prism(off(poly, -top * (steps - i) / steps), z1 - top, z1 - top * i / steps))
    return Manifold.batch_boolean(out, OpType.Add)


def frustum(x0, y0, x1, y1, z0, z1):
    pts = [(sx * x / 2, sy * y / 2, z) for x, y, z in ((x0, y0, z0), (x1, y1, z1)) for sx in (-1, 1) for sy in (-1, 1)]
    return Manifold.hull_points(np.array(pts))


def outline(mark, close_r=CLOSE_R):
    """One outline round every piece of the mark, inside corners filled to a soft radius."""
    g = off(off(mark, BORDER + close_r), -close_r)
    assert g.geom_type == "Polygon"
    return Polygon(g.exterior).simplify(0.005)


def build(mark=None, raise_parts=None, close_r=CLOSE_R, cap_shape=None):
    """Solids for a clicker round `mark` (a shapely shape in mm; the EL logo by default).
    raise_parts(dx, dy) -> {name: solid} replaces the plain raised mark, and
    cap_shape the outline drawn round it; the other clickers in
    models/ use it, so all of them share one switch fit."""
    mark = logo() if mark is None else mark
    cap2 = outline(mark, close_r) if cap_shape is None else cap_shape
    # the switch goes under the cap's centroid: the press is balanced, and the pocket stays clear
    # of the notch at the right of the outline
    dx, dy = -cap2.centroid.x, -cap2.centroid.y
    mark, cap2 = affinity.translate(mark, dx, dy), affinity.translate(cap2, dx, dy)
    assert cap2.buffer(-2).contains(box(-CAP_POCKET[0] / 2, -CAP_POCKET[1] / 2, CAP_POCKET[0] / 2, CAP_POCKET[1] / 2))
    # --- cap: printed as it sits, open side down
    cap = chamfered(cap2, 0, CAP_T, bottom=0.4, top=CH)
    mx, my, cx, cy, depth = CAP_POCKET
    k = 0.01 / depth                                    # run the mouth just past the face
    pocket = frustum(mx + (mx - cx) * k, my + (my - cy) * k, cx, cy, -0.01, depth)
    tube = Manifold.cylinder(depth, TUBE_R, TUBE_R, 96)
    a, b = STEM_L / 2, STEM_W / 2
    cross = unary_union([box(-a, -b, a, b), box(-b, -a, b, a)])
    cap = cap - (pocket - tube) - prism(cross, -1, STEM_D)
    raised = raise_parts(dx, dy) if raise_parts else dict(logo=chamfered(mark, CAP_T, CAP_T + LOGO_T, top=CH))

    # --- base
    inner, outer = off(cap2, GAP), off(cap2, GAP + WALL)
    body = chamfered(outer, 0, PLATE_Z + RIM, bottom=CH, top=CH)
    prof = POCKET_X + [(PLATE_Z + 1, POCKET_X[-1][0] + 1)]
    ring = [(x, z) for z, x in prof] + [(-x, z) for z, x in reversed(prof)]
    # extrude the x-z profile along y
    slot = cs(Polygon(ring)).extrude(POCKET_Y).rotate((90, 0, 0)).translate((0, POCKET_Y / 2, 0))
    slot = slot ^ Manifold.cube((60, 60, PLATE_Z + 0.01), False).translate((-30, -30, 0))
    well = Manifold.cylinder(PLATE_Z, WELL_R, WELL_R, 64).translate((0, 0, WELL_Z))
    cut = prism(inner, PLATE_Z, PLATE_Z + RIM + 1) + slot + well
    base = body - cut

    top = outer.intersection(LineString([(0, -99), (0, 99)])).bounds[3]
    c = (0, top + RING_HOLE_R + 0.8)
    lug = unary_union([Point(c).buffer(RING_R, quad_segs=32), box(-RING_R, top - WALL - RING_R, RING_R, c[1])])
    lug = chamfered(lug, 0, RING_T, bottom=CH, top=CH) - prism(off(outer, -WALL / 2), -1, RING_T + 1)
    eye = Manifold.cylinder(RING_T + 2, RING_HOLE_R, RING_HOLE_R, 64).translate((*c, -1))
    keyring = (body + lug) - cut - eye
    return dict(cap=cap, **raised, base=base, base_keyring=keyring), dict(mark=mark, cap=cap2, inner=inner, outer=outer)


def to_mesh(m):
    q = m.to_mesh()
    t = trimesh.Trimesh(np.asarray(q.vert_properties)[:, :3], np.asarray(q.tri_verts), process=True)
    assert t.is_watertight and t.volume > 0
    return t


def write_3mf_parts(path, parts, title):
    """One object made of several parts, as src/export/threemf.ts writes it for Bambu Studio:
    the bodies are components of a single object, and Metadata/model_settings.config names each
    part and gives it a filament, so the slicer treats them as parts (locked together, one
    filament each) rather than loose objects. Zip timestamps are pinned (src/export/zip.ts)."""
    import zipfile
    from xml.sax.saxutils import escape

    def f(v):
        s = f"{v:.4f}".rstrip("0").rstrip(".")
        return s if s not in ("", "-0") else "0"

    objs = []
    for i, (name, mesh, _) in enumerate(parts):
        v = "".join(f'<vertex x="{f(a)}" y="{f(b)}" z="{f(c)}"/>' for a, b, c in mesh.vertices)
        t = "".join(f'<triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in mesh.faces)
        objs.append(f'<object id="{i + 1}" type="model" name="{escape(name)}"><mesh><vertices>{v}</vertices>'
                    f'<triangles>{t}</triangles></mesh></object>')
    gid = len(parts) + 1
    comps = "".join(f'<component objectid="{i + 1}"/>' for i in range(len(parts)))
    objs.append(f'<object id="{gid}" type="model" name="{escape(title)}"><components>{comps}</components></object>')
    model = ('<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" '
             'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n'
             f'<metadata name="Title">{escape(title)}</metadata>\n<metadata name="Application">ShapePilot</metadata>\n'
             f'<resources>{"".join(objs)}</resources>\n<build><item objectid="{gid}"/></build>\n</model>')
    ident = "1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"
    part_xml = "\n".join(f'<part id="{i + 1}" subtype="normal_part">\n<metadata key="name" value="{escape(n)}"/>\n'
                         f'<metadata key="matrix" value="{ident}"/>\n<metadata key="extruder" value="{e}"/>\n</part>'
                         for i, (n, _, e) in enumerate(parts))
    settings = (f'<?xml version="1.0" encoding="UTF-8"?>\n<config>\n<object id="{gid}">\n'
                f'<metadata key="name" value="{escape(title)}"/>\n<metadata key="extruder" value="{parts[0][2]}"/>\n'
                f'{part_xml}\n</object>\n<plate>\n<metadata key="plater_id" value="1"/>\n<metadata key="plater_name" value=""/>\n'
                f'<metadata key="locked" value="false"/>\n<model_instance>\n<metadata key="object_id" value="{gid}"/>\n'
                '<metadata key="instance_id" value="0"/>\n</model_instance>\n</plate>\n</config>')
    files = {
        "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
                               '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n'
                               '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n</Types>',
        "_rels/.rels": '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
                       '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>',
        "3D/3dmodel.model": model,
        "Metadata/model_settings.config": settings,
    }
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)


if __name__ == "__main__":
    solids, _ = build()
    m = {k: to_mesh(v) for k, v in solids.items()}
    write_3mf_parts(f"{HERE}/el_clicker_cap.3mf", [("Cap", m["cap"], CAP_COLOR), ("EL logo", m["logo"], LOGO_COLOR)], "EL clicker cap")
    write_3mf_parts(f"{HERE}/el_clicker_base.3mf", [("Base", m["base"], BASE_COLOR)], "EL clicker base")
    write_3mf_parts(f"{HERE}/el_clicker_base_keyring.3mf", [("Base", m["base_keyring"], BASE_COLOR)], "EL clicker base, keyring")
    for k, t in m.items():
        print(f"{k:13s} {np.round(t.extents, 2)} mm  {t.volume / 1000:.2f} cm3  bodies {t.body_count}")
