"""Build, export, check and render the carrier shuttle in Blender 4.2.

Blender -b --factory-startup --python-exit-code 1 -P build_shuttle.py

Construction coordinates in metres are X across, +Y forward and Z up.
glTF uses X across, -Z forward and Y up. Dock coordinates are in glTF.
"""
from math import cos, sin, radians
from pathlib import Path
import json
import struct
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector
import numpy as np

HERE = Path(__file__).resolve().parent
PREVIEWS = HERE / "renders"
HULL, DARK, TRIM, LINE = range(4)
CARRIER = HERE / "carrier" / "tron_1982_carrier.glb"

# The wide shoulder enters the opening but must stop forward of
# the two side blocks. Only the waisted tail enters the deep socket.
AFT, WAIST, SHOULDER = -3.34, -1.90, 0.
BROW, CHEEK, NOSE = 2.60, 2.84, 3.82
CENTRE = (AFT + NOSE) / 2
TAIL, NECK, ROOT = 3.58, 2.50, 3.34
DECK_EDGE, BEAM, JAMB = 6.35, 6.85, 4.48
TAPER = .145
# The decks sit on either side of the two rectangular guide ribs.
RIDGE, SIDE, MOUTH = 2.225, 1.815, 1.58
GROOVE_IN, GROOVE_OUT, DEPTH = .84, .90, .24
SIDE_RELIEF, DECK_RELIEF, STRIP_WIDTH = .18, .27, .21
BASE = RIDGE + DECK_RELIEF

# Preserve the slight offset of the rails relative to the green border.
MID_Y = (228.62265 + 233.12874) / 2
GUIDE_Z = (119.65606 + 121.27504) / 2
SHOULDER_X = -104.71
DOCK = (SHOULDER_X + CENTRE, MID_Y - BASE, GUIDE_Z)
YAW = -90
FRAME = (-104.55205, MID_Y, 120.51409)

# Each entry is (material index, polygon). Coordinates are shared even
# at material boundaries. No overlapping shells or hidden strip bases.
faces = []


def panel(material, *loop):
    faces.append((material, loop))


def rails(surface, centres, rise, tip=None):
    """Cut the footprints out of a panel and return the two boundary paths.

    surface(u, y, h) lays the same ramp-ended prism across a deck or a side.
    The second path joins the strip bases to the shoulder bulkhead.
    """
    flat, ends = [], []
    for mid in centres:
        lo, hi = mid - STRIP_WIDTH / 2, mid + STRIP_WIDTH / 2
        a, b = (surface(u, SHOULDER, 0) for u in (lo, hi))
        c, d = (surface(u, 2.21, 0) for u in (lo, hi))
        e, f = (surface(u, SHOULDER, rise) for u in (lo, hi))
        g, h = (surface(u, 1.84, tip if tip else rise) for u in (lo, hi))
        panel(TRIM, a, c, g, e)
        panel(TRIM, b, d, h, f)
        panel(TRIM, e, g, h, f)
        panel(TRIM, c, d, h, g)
        panel(TRIM, a, b, f, e)
        flat.extend([a, c, d, b])
        ends.extend([a, b])
    return flat, ends


def half():
    """Build both decks and the sides of one mirrored half."""
    ends = {}
    for sign in (1, -1):
        def deck(x, y, rise=0):
            return (x, y, sign * (RIDGE + rise))

        # Both channels have a short, drafted flank and a flat bed.
        # The bed exits on the plane of the nose bevel.
        a = deck(TAIL, AFT)
        b = deck(NECK, WAIST)
        c = deck(ROOT, SHOULDER)
        w = deck(GROOVE_OUT, AFT)
        v = deck(GROOVE_IN, AFT, -DEPTH)
        vc = deck(0, AFT, -DEPTH)
        d, e = deck(DECK_EDGE, SHOULDER), deck(DECK_EDGE - TAPER * BROW, BROW)
        f = (BEAM, SHOULDER, sign * SIDE)
        g = (BEAM - TAPER * CHEEK, CHEEK, sign * SIDE)
        h = (JAMB, NOSE, sign * MOUTH)
        hc = (0, NOSE, sign * MOUTH)
        j = deck(GROOVE_OUT, BROW)
        y = BROW + (NOSE - BROW) * DEPTH / (RIDGE - MOUTH)
        k = (GROOVE_IN, y, sign * (RIDGE - DEPTH))
        kc = (0, y, k[2])

        cut, bases = rails(deck, [4.56, 5.49], DECK_RELIEF, .198)
        panel(HULL, w, a, b, c, *cut, d, e, j)
        panel(DARK, w, j, k, v)
        panel(DARK, vc, v, k, kc)
        panel(HULL, j, e, h, hc, kc, k)
        panel(HULL, e, g, h)
        panel(HULL, d, e, g, f)
        ends[sign] = (a, b, c, f, g, h, w, v, vc, [c, *bases, d, f])

    a, b, c, f, g, h, w, v, vc, upper = ends[1]
    a0, b0, c0, f0, g0, h0, w0, v0, vc0, lower = ends[-1]
    panel(HULL, vc, v, w, a, a0, w0, v0, vc0)
    panel(HULL, a, b, b0, a0)
    panel(HULL, b, c, c0, b0)
    panel(HULL, g, h, h0, g0)

    cut, bases = rails(lambda z, y, rise: (BEAM - TAPER * y + rise, y, z), [-1.45, 1.46], SIDE_RELIEF)
    panel(HULL, f0, *cut, f, g, g0)
    panel(HULL, *lower, *bases, *reversed(upper))
    window()


def window():
    """Open deck and empty control stand. The green return is part of the shell."""
    rear, start, end = .46, 2.96, 3.035

    def jamb(y, sign):
        x = JAMB - .26 * (NOSE - y)
        z = MOUTH - .24 * (NOSE - max(start, y))
        return (x, y, sign * z)

    def centre(y, sign):
        return (0, y, jamb(y, sign)[2])

    # The green returns along the ceiling in the low-angle launch views.
    for y0, y1, mat in ((rear, start, HULL), (start, end, LINE), (end, NOSE, DARK)):
        panel(mat if mat == LINE else HULL,
              jamb(y0, -1), jamb(y1, -1), jamb(y1, 1), jamb(y0, 1))
        panel(mat, centre(y0, 1), jamb(y0, 1), jamb(y1, 1), centre(y1, 1))
        if y0 != rear:
            panel(mat, centre(y0, -1), jamb(y0, -1), jamb(y1, -1), centre(y1, -1))
    panel(DARK, centre(rear, -1), jamb(rear, -1), jamb(rear, 1), centre(rear, 1))

    # Faceted control stand seen on the deck at 1:20:37. Start the pedestal
    # at an actual cut in the floor, keeping the whole mesh a single shell.
    floor = centre(start, -1)[2]
    foot = [(0, 1.84, floor), (.38, 1.84, floor), (.38, 2.32, floor), (0, 2.32, floor)]
    panel(HULL, centre(rear, -1), jamb(rear, -1), jamb(start, -1),
          centre(start, -1), *reversed(foot))
    prev = foot
    for width, back, front, height, slot in [
            (.35, 1.86, 2.30, .83, HULL),
            (.84, 1.65, 2.55, 1.10, DARK),
            (.84, 1.65, 2.55, 1.21, DARK),
            (.73, 1.72, 2.44, 1.30, HULL)]:
        z = floor + height
        cur = [(0, back, z), (width, back, z), (width, front, z), (0, front, z)]
        for i in range(3):
            panel(slot, prev[i], prev[i+1], cur[i+1], cur[i])
        prev = cur
    panel(DARK, *prev)


def make_mesh():
    faces.clear()
    half()
    points, polys, slots = {}, [], []
    for reflection in (1, -1):
        for mat, loop in faces:
            poly = []
            for x, y, z in loop:
                p = (reflection * x, y - CENTRE, z + BASE)
                poly.append(points.setdefault(p, len(points)))
            polys.append(poly)
            slots.append(mat)
    mesh = bpy.data.meshes.new("Shuttle")
    mesh.from_pydata(list(points), [], polys)
    mesh.update()
    for material in materials:
        mesh.materials.append(material)
    for poly, slot in zip(mesh.polygons, slots):
        poly.material_index = slot
        poly.use_smooth = False
    # Join the centre seam on continuous flat surfaces. The green material
    # boundaries remain edges of the actual hull.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    seam = [e for e in bm.edges if all(v.co.x == 0 for v in e.verts)]
    bmesh.ops.dissolve_edges(bm, edges=seam, use_verts=True)
    bm.normal_update()
    assert all(e.is_contiguous for e in bm.edges) and bm.calc_volume(signed=True) > 0
    assert all(abs((v.co - p.verts[0].co).dot(p.normal)) < 1e-5
               for p in bm.faces for v in p.verts)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    mesh.calc_loop_triangles()
    assert len(mesh.loop_triangles) < 1500
    assert min(p.area for p in mesh.loop_triangles) > 1.e-7
    obj = bpy.data.objects.new("Shuttle", mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    assert len(mesh.vertices) - len(mesh.edges) + len(mesh.polygons) == 2
    print(f"Shuttle: {len(mesh.vertices)} vertices, {len(mesh.polygons)} panels, "
          f"{len(mesh.loop_triangles)} triangles")
    return obj


def material(name, rgb, glow=False):
    m = bpy.data.materials.new("Shuttle_" + name)
    m.use_nodes = True
    m.use_backface_culling = True
    m.diffuse_color = (*rgb, 1)
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = .88
    if glow:
        shader.inputs['Emission Color'].default_value = (.003, .96, .005, 1)
        shader.inputs['Emission Strength'].default_value = 1
    return m


def export():
    bpy.ops.export_scene.gltf(
        filepath=str(HERE / "shuttle.glb"), export_format='GLB',
        use_selection=True, export_yup=True, export_materials='EXPORT',
        export_normals=True, export_texcoords=False, export_animations=False,
        export_cameras=False, export_lights=False, export_extras=False)


# The film cameras use a unit of one hull half-width. The measured dock
# camera uses metres. Each shot gives azimuth, elevation, roll (radians),
# inverse range, pixels per unit, and the reference point in 1920 x 872.
SHOTS = {
    "01h20m40.5s": (.282481, .265637, .005096, .246023, 591.611, 828.264, 460.386),
    "01h20m42.0s": (-.061389, .241109, -.005106, .281511, 632.916, 827.049, 474.800),
    "01h20m43.0s": (-1.054331, -.060868, -.003423, .165391, 271.720, 763.160, 594.075),
    "01h20m59.0s": (.056659, .919158, .084719, .122681, 161.949, 933.688, 476.657),
}


def lens(shot, origin=Vector((0, -CENTRE, BASE)), unit=BEAM):
    a, e, r, inv, scale, u, v = shot
    out = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    horizontal = Vector((-sin(a), cos(a), 0))
    vertical = out.cross(horizontal)
    right = cos(r) * horizontal + sin(r) * vertical
    up = cos(r) * vertical - sin(r) * horizontal
    # Preserve the width of the film frame, revealing a little extra height
    # at top and bottom in the 16:9 previews.
    centre = -right * ((u - 960) / scale) + up * ((v - 436) / scale)
    camera.location = origin + (centre + out / inv) * unit
    camera.rotation_euler = Matrix((right, up, out)).transposed().to_euler()
    camera.data.type = 'PERSP'
    camera.data.lens = camera.data.sensor_width * scale / (1920 * inv)


def ortho(out, up, width):
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = width * BEAM
    out, up = Vector(out), Vector(up)
    camera.location = out * (5 * BEAM) + Vector((0, 0, BASE))
    camera.rotation_euler = Matrix((up.cross(out), up, out)).transposed().to_euler()


def setup_render():
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples = 48
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.dither_intensity = 0.0
    scene.view_settings.view_transform = 'Standard'
    scene.render.film_transparent = False
    camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
    scene.collection.objects.link(camera)
    camera.data.clip_end = 1000
    scene.camera = camera
    # A matte diffuse response keeps highlights off the broad planes.
    for m in materials[:LINE]:
        tree = m.node_tree
        diffuse = tree.nodes.new('ShaderNodeBsdfDiffuse')
        diffuse.inputs['Color'].default_value = m.diffuse_color
        tree.links.new(diffuse.outputs[0], tree.nodes.get('Material Output').inputs[0])
    scene.world = bpy.data.worlds.new('Blue violet')
    scene.world.use_nodes = True
    tree = scene.world.node_tree
    coords = tree.nodes.new('ShaderNodeTexCoord')
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    tree.links.new(coords.outputs['Window'], split.inputs[0])
    tree.links.new(split.outputs['Y'], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], tree.nodes['Background'].inputs['Color'])
    return camera


def lighting(background, sources):
    for obj in list(scene.objects):
        if obj.type == 'LIGHT':
            bpy.data.objects.remove(obj, do_unlink=True)
    # The backdrop is just a vertical gradient in window space.
    ramp = scene.world.node_tree.nodes["Color Ramp"].color_ramp
    while len(ramp.elements) > 2:
        ramp.elements.remove(ramp.elements[1])
    ramp.elements[0].color = (*background[0][1], 1)
    ramp.elements[1].color = (*background[-1][1], 1)
    for stop, color in background[1:-1]:
        ramp.elements.new(stop).color = (*color, 1)
    for direction, color, energy in sources:
        sun = bpy.data.lights.new('Sun', 'SUN')
        lamp = bpy.data.objects.new('Sun', sun)
        scene.collection.objects.link(lamp)
        lamp.rotation_euler = Vector(direction).to_track_quat('Z', 'Y').to_euler()
        sun.color = color
        sun.energy = energy
        sun.use_shadow = False


def render(name):
    if FILTER and name not in FILTER:
        return
    scene.render.filepath = str(PREVIEWS / (name + ".png"))
    bpy.ops.render.render(write_still=True)


def previews():
    PREVIEWS.mkdir(exist_ok=True)
    for name, shot in SHOTS.items():
        lens(shot)
        if name == "01h20m59.0s":
            lighting([(0, (.013, .016, .046)), (1, (.009, .011, .025))], [
                ((-.68, 1, .29), (.90, 1, .74), 4.25),
                ((1, 1.48, -.58), (.95, .93, .88), .52)])
        elif name == "01h20m43.0s":
            lighting([(0, (.044, .051, .155)), (.27, (.004, .004, .017)),
                      (.376, (.0003, .0003, .0008)), (.380, (.061, .002, .215)),
                      (.42, (.025, .002, .082)), (.63, (.004, .002, .015)),
                      (1, (.001, .001, .003))], [
                ((0, -1, 0), (.74, .81, 1), .43),
                ((1, -.03, -1.22), (.76, .92, 1), 1.18),
                ((-.24, 1, -.80), (.62, .86, 1), 4.45)])
        else:
            lighting([(0, (.0045, .0038, .021)), (.39, (.005, .004, .020)),
                      (.65, (.003, .0025, .010)), (1, (.0008, .0008, .002))], [
                ((-.24, -.92, -.31), (.43, .79, 1), 1.24),
                ((-.53, .85, .008), (.69, .99, 1), 1.52),
                ((-.40, .91, .15), (.96, .80, 1), .38),
                ((.57, -.755, -.34), (.76, .99, 1), .77),
                ((.53, -.32, -.78), (.89, .55, 1), .20)])
        render("match-" + name)
    lighting([(0, (.015, .019, .044)), (1, (.004, .005, .014))], [
        ((-.38, 1, .47), (.88, .94, 1), 2.7),
        ((-1, .1, .85), (.76, .83, 1), 1.62),
        ((1, -2.4, -1.47), (.63, .85, 1), 3.45)])
    for name, out, up, width in [
        ("top", (0, 0, 1), (0, 1, 0), 2.64),
        ("front", (0, 1, 0), (0, 0, 1), 2.60),
        ("side", (1, 0, 0), (0, 0, 1), 1.77),
    ]:
        ortho(out, up, width)
        render(name)


def to_blender(p):
    x, y, z = p
    return Vector((x, -z, y))


def round_trip(source):
    """Use the actual file for the installed views and all clearance tests."""
    path = HERE / "shuttle.glb"
    data = path.read_bytes()
    assert data[:4] == b'glTF'
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20+size])
    assert doc["nodes"] == [{"name": "Shuttle", "mesh": 0}]
    assert [m["name"] for m in doc["materials"]] == [m.name for m in materials]
    assert len(doc["meshes"]) == 1 and len(doc["meshes"][0]["primitives"]) == 4

    bpy.ops.import_scene.gltf(filepath=str(path))
    obj, = bpy.context.selected_objects
    pts = {tuple(v.co) for v in obj.data.vertices}
    assert pts == {tuple(v.co) for v in source.data.vertices}
    assert all((-x, y, z) in pts for x, y, z in pts)
    assert len(obj.data.loop_triangles) == len(source.data.loop_triangles)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    assert all(e.is_contiguous for e in bm.edges) and bm.calc_volume(signed=True) > 0
    bm.free()
    # Use the four original material datablocks to light the previews.
    for slot in obj.material_slots:
        slot.material = next(m for m in materials if slot.material.name.startswith(m.name))
    bpy.data.objects.remove(source, do_unlink=True)
    obj.name = "Shuttle"
    return obj


def triangles(obj):
    """World triangles in carrier (X, Y, Z) order, including all parent transforms."""
    p = np.array([obj.matrix_world @ v.co for v in obj.data.vertices], dtype=float)
    p = p[:, [0, 2, 1]] * (1, 1, -1)
    return p[[t.vertices[:] for t in obj.data.loop_triangles]]


def check_sweep(ship, carrier):
    """Conservative continuous test of the complete path, including the dock.
    Each ship triangle sweeps a subset of its bounding box extended to +infinity
    along X. Here *even the boxes* clear the stationary triangle boxes.
    """
    lo, hi = ship.min(axis=1), ship.max(axis=1)
    hi[:, 0] = np.inf
    amin, amax = carrier.min(axis=1), carrier.max(axis=1)
    # Include neighbours up to a metre away to measure a lower bound on clearance.
    near = ((amin < hi.max(0) + 1) & (amax > lo.min(0) - 1)).all(axis=1)
    gaps = np.maximum(amin[near] - hi[:, None], lo[:, None] - amax[near])
    clearance = gaps.max(axis=2).min()
    assert clearance > .027, clearance
    print(f"Continuous +X sweep clear. {len(ship)} shuttle and {len(carrier)} carrier "
          f"triangles, minimum box separation {clearance:.5f} m.")


def profile(tris, x, upper=False):
    """Cross the actual triangles at X and retain the two horizontal seats,
    both flanks and the flat between them. Return (screen right, height).
    """
    cut = tris[(tris[:, :, 0].min(1) < x) & (tris[:, :, 0].max(1) > x)]
    cut = cut[(cut[:, :, 2].min(1) < GUIDE_Z + 2) & (cut[:, :, 2].max(1) > GUIDE_Z - 2)]
    pts = set()
    for tri in cut:
        for a, b in zip(tri, np.roll(tri, 1, axis=0)):
            if (a[0] < x) == (b[0] < x):
                continue
            _, y, z = a + (b - a) * ((x - a[0]) / (b[0] - a[0]))
            if abs(z - GUIDE_Z) < 6 and 1.9 < (y - MID_Y) * (1 if upper else -1) < 2.3:
                pts.add((round(GUIDE_Z - z, 5), round(y, 5)))
    # Reduce triangulation splits along lines, retaining vertical steps.
    pts = sorted(pts, key=lambda p: (p[0], -p[1] if (p[0] > 0) != upper else p[1]))
    path = []
    for p in pts:
        while len(path) > 1:
            (a, b), (c, d) = path[-2:]
            if abs((c-a)*(p[1]-b) - (d-b)*(p[0]-a)) > .00005:
                break
            path.pop()
        path.append(p)
    assert len(path) == 6, path
    return np.array(path)


def check_fit():
    ship = triangles(shuttle)
    carrier = np.concatenate([triangles(o) for o in scene.objects
                              if o.type == 'MESH' and o != shuttle and not o.hide_render])
    lo, hi = ship.min(axis=(0, 1)), ship.max(axis=(0, 1))
    print("Docked carrier XYZ:", lo, hi, "Size XYZ:", hi - lo)
    assert np.allclose(lo, (SHOULDER_X + AFT, DOCK[1], GUIDE_Z - BEAM - SIDE_RELIEF))
    assert np.allclose(hi, (SHOULDER_X + NOSE, MID_Y + BASE, GUIDE_Z + BEAM + SIDE_RELIEF))

    # Check the outer reveal as well as the deepest part of the socket.
    tower = triangles(scene.objects["Mesh5"])
    wall = tower.reshape(-1, 3)
    bay = wall[(wall[:, 2] > 113) & (wall[:, 2] < 128) &
               (wall[:, 1] > 228) & (wall[:, 1] < 234) & (wall[:, 0] > -109)]
    for x in sorted(set(bay[:, 0]), reverse=True):
        layer = bay[bay[:, 0] == x]
        print(f"Bay X {x:.5f}   Y {layer[:,1].min():.5f} to {layer[:,1].max():.5f}"
              f"   Z {layer[:,2].min():.5f} to {layer[:,2].max():.5f}")
    border = bay[abs(bay[:, 0] - FRAME[0]) < .0001]
    for ax, centre in [(1, MID_Y), (2, FRAME[2])]:
        radius = min(abs(border[:, ax] - centre))
        margins = (lo[ax] - centre + radius, centre + radius - hi[ax])
        print("Inside border", "XYZ"[ax], "clearances:", margins)
        assert .02 < min(margins) <= max(margins) < .18
    assert lo[0] - bay[:, 0].min() > .04
    assert SHOULDER_X - max(bay[bay[:, 0] < -104.8, 0]) > .03

    for upper in (False, True):
        for x in (-108.01, -107., -105.36, SECTION_X):
            hull = profile(ship, x, upper)
            rail = profile(tower, x, upper)
            assert np.allclose(rail[1:5, 0], [-.80949, -.80949, .80949, .80949], atol=.00005)
            assert np.allclose(hull[1:5, 0], [-GROOVE_OUT, -GROOVE_IN, GROOVE_IN, GROOVE_OUT],
                               atol=.00005)
            gap = (hull[:, 1] - rail[:, 1]) * (-1 if upper else 1)
            assert .027 < min(gap) and max(gap) < .032
            assert abs(rail[2, 1] - rail[1, 1]) > .236
        print("Upper" if upper else "Lower", "guide at X =", x, rail, "shuttle", hull)
        if not upper:
            section = hull, rail
    check_sweep(ship, carrier)
    return section


SECTION_X = -106.50


def section_view(hull, rail):
    """Draw the measured section in Blender. One scale for both axes, including the gaps."""
    if FILTER and "groove-section" not in FILTER:
        return
    for obj in list(scene.objects):
        if obj.type in {'MESH', 'LIGHT'}:
            obj.hide_render = True
    camera.location = (640, -360, 900)
    camera.rotation_euler = (0, 0, 0)
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1280

    def ink(name, rgb):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        tree = mat.node_tree
        flat = tree.nodes.new('ShaderNodeEmission')
        flat.inputs['Color'].default_value = (*rgb, 1)
        tree.links.new(flat.outputs[0], tree.nodes.get('Material Output').inputs[0])
        return mat

    def shape(points, color, layer=1):
        mesh = bpy.data.meshes.new("Section")
        mesh.from_pydata([(x, -y, layer) for x, y in points], [], [list(range(len(points)))])
        mesh.materials.append(color)
        scene.collection.objects.link(bpy.data.objects.new("Section", mesh))

    def line(a, b, color, weight=2):
        a, b = np.array(a), np.array(b)
        dx, dy = b - a
        across = np.array([-dy, dx]) * (.5 * weight / np.hypot(dx, dy))
        shape([a + across, a - across, b - across, b + across], color, 3)

    def label(text, x, y, size, color, align='CENTER', tracking=1.):
        font = bpy.data.curves.new("Annotation", 'FONT')
        font.body, font.size = text, size
        font.align_x, font.align_y, font.space_character = align, 'CENTER', tracking
        font.materials.append(color)
        obj = bpy.data.objects.new(text, font)
        scene.collection.objects.link(obj)
        obj.location = (x, -y, 6)

    def dimension(edge, y, color, title):
        a, b = edge
        direction = 1 if a[1] > y else -1
        line((a[0], y), (b[0], y), color)
        for (x, h), sign in [(a, 1), (b, -1)]:
            line((x, h - 9*direction), (x, y - 12*direction), color, 1.5)
            shape([(x, y), (x+sign*15, y-5), (x+sign*15, y+5)], color, 4)
        label(title, 640, y - 31, 31, color)

    black = ink("Void", (.002, .005, .012))
    navy = ink("Ink", (.008, .029, .066))
    blue = ink("Carrier section", (.024, .072, .14))
    pale = ink("Shuttle section", (.59, .75, .88))
    mint = ink("Guide", (.10, .98, .61))
    white = ink("Paper", (.91, .96, 1))
    px = 390.
    def screen(points):
        return np.column_stack((640 + px*points[:, 0], 434 - px*(points[:, 1] - rail[0, 1])))

    top, bottom = screen(hull), screen(rail)
    shape([(-10,-10), (1290,-10), (1290,730), (-10,730)], black, 0)
    shape([*top, (top[-1,0], 98), (top[0,0], 98)], pale)
    shape([*bottom, (bottom[-1,0], 730), (bottom[0,0], 730)], blue)
    for a, b in zip(bottom, bottom[1:]):
        line(a, b, mint, 2.5)
    label("Docked section", 48, 49, 42, white, 'LEFT')
    label(f"X = {SECTION_X:.3f} m     /     VIEW ALONG -X", 1232, 50, 23, mint, 'RIGHT', 1.12)
    label("SHUTTLE", 48, 147, 22, navy, 'LEFT', 1.35)
    label("CARRIER", 48, 666, 22, mint, 'LEFT', 1.35)
    dimension(top[2:4], 220, navy, f"{np.ptp(hull[2:4,0]):.3f} m groove bed")
    dimension(bottom[2:4], 539, white, f"{np.ptp(rail[2:4,0]):.3f} m floor rail")
    label(f"Shared centreline     Z = {GUIDE_Z:.5f} m", 640, 619, 25, pale)
    label(f"{(hull[2,1]-hull[1,1])*1000:.0f} mm deep", 640, 261, 22, navy)
    label(f"{(rail[2,1]-rail[1,1])*1000:.0f} mm high", 640, 466, 22, pale)

    # Leader ends mark the centres of the actual air gaps.
    for i, x, y, tx, color in [(1, 156, 548, 199, white), (2, 1109, 210, 889, navy)]:
        h = (top[i, 1] + bottom[i, 1]) * .5
        dy = 1 if y > h else -1
        gap = 1000 * (hull[i, 1] - rail[i, 1])
        label(f"{gap:.1f} mm", x, y, 33, color)
        label("clearance", x, y + 32, 23, color)
        elbow = (x, y - 32 if dy > 0 else y + 84)
        line(elbow, (tx, h + 18*dy), color)
        line((tx, h+18*dy), (tx, h), color)
        shape([(tx-4, h), (tx, h+4), (tx+4, h), (tx, h-4)], mint, 4)
    render("groove-section")


def dock_views():
    bpy.ops.import_scene.gltf(filepath=str(CARRIER))
    # Blender imports mesh_1, mesh_1_1, mesh_1_2 and mesh_1_3 as the
    # four primitives of Mesh2. Hide the entire object, including its line.
    inset = scene.objects["Mesh2"]
    assert len(inset.data.materials) == 4 and inset.data.materials[3].name == "TxTC03"
    inset.hide_render = True
    inset.hide_set(True)
    shuttle.location = to_blender(DOCK)
    shuttle.rotation_mode = 'XYZ'
    shuttle.rotation_euler.z = radians(YAW)
    bpy.context.view_layer.update()
    sections = check_fit()
    focus = to_blender(FRAME)
    background = [(0, (.002, .0025, .006)), (1, (.0006, .0007, .002))]
    lighting(background, [
        ((1, .09, -.4), (.49, .74, 1), 1.48),
        ((-.32, .02, -1), (.51, .86, 1), 1.30),
        ((.15, -.08, .93), (.32, .60, 1), .42)])
    lens((-.26, .24, 0, 1/32.5, 68, 960, 436), focus, 1.)
    render("docked-oblique")
    # Keep the same carrier draw order for the empty comparison.
    shuttle.location.z += 500
    render("bay-empty")
    shuttle.location = to_blender(DOCK)
    bpy.context.view_layer.update()

    # Keep the luminous threshold legible in the colder light of the bay.
    for mat in materials[:LINE]:
        tint = (.28, .48, .65) if mat != materials[DARK] else (.25, .3, .54)
        rgb = [a*b for a, b in zip(mat.diffuse_color, tint)]
        mat.node_tree.nodes['Diffuse BSDF'].inputs['Color'].default_value = (*rgb, 1)
    materials[LINE].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .33
    lens((.013, .015, 0, 1/32.5, 86, 960, 436), focus, 1.)
    render("docked-30m")

    # Rake light across the underside of the ring in the low-angle shot.
    lighting(background, [
        ((1, .05, -.04), (.50, .72, 1), 1.45),
        ((-.28, .13, -1), (.50, .80, 1), 1.59),
        ((.15, -.085, 1), (.39, .64, 1), .50)])
    lens((-.935, -.378, .004, .00845, 16.91, 794, 381), focus, 1.)
    render("docked-01h20m26.5s")

    section_view(*sections)


FILTER = set(sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else set()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
materials = [
    material("Hull", (.630, .685, .735)),
    material("Dark", (.026, .022, .037)),
    material("Trim", (.81, .855, .91)),
    material("Line", (.002, .12, .004), glow=True),
]
shuttle = make_mesh()
export()
shuttle = round_trip(shuttle)

camera = setup_render()
previews()
dock_views()
