# Библиотека процедурного моделирования машин в Blender.
# Все координаты — «игровые» (x — влево, y — вверх, z — вперёд), переводятся в Blender (Z вверх).
import bpy, bmesh, math
from mathutils import Vector, Matrix, Euler

def P(x, y, z):
    return Vector((x, -z, y))

MATS = {}
PREVIEW = {
    'paint': ((0.02, 0.28, 0.3), 0.5, 0.3), 'plastic': ((0.02, 0.02, 0.02), 0, 0.7), 'metalDark': ((0.05, 0.05, 0.055), 0.9, 0.4),
    'chrome': ((0.8, 0.8, 0.8), 1, 0.1), 'rim': ((0.08, 0.06, 0.04), 0.9, 0.3), 'tire': ((0.01, 0.01, 0.01), 0, 0.9),
    'caliper': ((0.6, 0.08, 0.02), 0.3, 0.4), 'orange': ((1, 0.3, 0.02), 0, 0.5), 'interior': ((0.02, 0.02, 0.02), 0, 0.8),
    'seat': ((0.06, 0.03, 0.02), 0, 0.7), 'glass': ((0.01, 0.015, 0.02), 0, 0.02), 'headLens': ((0.9, 0.9, 0.9), 0, 0.05),
    'headEmit': ((0.9, 0.9, 0.85), 0.3, 0.2), 'drl': ((0.9, 0.95, 1), 0, 0.2), 'tail': ((0.5, 0.0, 0.0), 0, 0.2),
    'reverse': ((0.8, 0.8, 0.8), 0, 0.2), 'lightbar': ((0.8, 0.8, 0.8), 0.3, 0.2), 'amber': ((0.9, 0.4, 0), 0, 0.2),
    'camper': ((0.75, 0.72, 0.65), 0.1, 0.5), 'decal': ((1, 1, 1), 0, 0.4), 'number': ((1, 1, 1), 0, 0.4),
    'gauge': ((0.02, 0.02, 0.02), 0, 0.3), 'screen': ((0.01, 0.02, 0.03), 0, 0.1), 'rubber': ((0.015, 0.015, 0.015), 0, 0.85),
    'orangeFlag': ((1, 0.35, 0), 0, 0.7), 'grille': ((0.02, 0.02, 0.02), 0.5, 0.5),
}

def mat(name):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    col, met, rough = PREVIEW.get(name, ((0.5, 0.5, 0.5), 0, 0.5))
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = met
    b.inputs['Roughness'].default_value = rough
    if name == 'glass':
        b.inputs['Alpha'].default_value = 0.4
        m.blend_method = 'BLEND'
    MATS[name] = m
    return m

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()

def obj_from_bm(bm, name, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if material:
        o.data.materials.append(mat(material))
    return o

def set_mat(o, material):
    o.data.materials.clear()
    o.data.materials.append(mat(material))
    return o

def apply_all(o):
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        with bpy.context.temp_override(object=o, active_object=o):
            bpy.ops.object.modifier_apply(modifier=m.name)
    return o

def smooth(o, angle=35):
    for p in o.data.polygons:
        p.use_smooth = True
    if hasattr(o.data, 'use_auto_smooth'):
        o.data.use_auto_smooth = True
        o.data.auto_smooth_angle = math.radians(angle)
    return o

def flat(o):
    for p in o.data.polygons:
        p.use_smooth = False
    return o

def transform(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    """loc/rot в игровых координатах; rot — эйлер (x, y, z) игровых осей, порядок XYZ"""
    me = o.data
    R = Matrix.Identity(4)
    if scale:
        R = Matrix.Diagonal((*scale, 1.0))
    # игровой поворот → матрица в игровых осях → перевод в Blender
    eg = Euler(rot, 'XYZ').to_matrix().to_4x4()
    C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # blender ← game: (x, -z, y)
    Ci = C.inverted()
    M = Matrix.Translation(P(*loc)) @ C @ eg @ Ci @ R
    me.transform(M)
    me.update()
    return o

def box(sx, sy, sz, loc=(0, 0, 0), r=0.02, seg=3, material='plastic', rot=(0, 0, 0)):
    """размеры в игровых осях (ширина x, высота y, длина z)"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sz, v.co.z * sy))
    o = obj_from_bm(bm, 'box', material)
    if r > 0:
        m = o.modifiers.new('bev', 'BEVEL'); m.width = min(r, sx / 2.05, sy / 2.05, sz / 2.05); m.segments = seg; m.limit_method = 'NONE'
        apply_all(o)
    smooth(o, 40)
    return transform(o, loc, rot)

def cyl(r, length, loc=(0, 0, 0), axis='x', verts=32, material='plastic', r2=None, bevel=0.0, rot=(0, 0, 0), caps=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=length)
    o = obj_from_bm(bm, 'cyl', material)
    if bevel > 0:
        m = o.modifiers.new('bev', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(50)
        apply_all(o)
    smooth(o, 40)
    # blender-цилиндр вдоль Z(blender)=Y(игра). Поворачиваем к нужной игровой оси
    base = {'y': (0, 0, 0), 'x': (0, 0, math.pi / 2), 'z': (math.pi / 2, 0, 0)}[axis]
    transform(o, (0, 0, 0), base)
    return transform(o, loc, rot)

def torus(R, r, loc=(0, 0, 0), axis='z', seg=48, rseg=12, material='plastic', arc=2 * math.pi, rot=(0, 0, 0)):
    bm = bmesh.new()
    verts = []
    n_major = seg if arc >= 2 * math.pi - 1e-6 else seg + 1
    for i in range(n_major):
        a = arc * i / seg
        ring = []
        for j in range(rseg):
            b = 2 * math.pi * j / rseg
            # тор в игровой плоскости XY (ось вдоль Z игры)
            x = (R + r * math.cos(b)) * math.cos(a); y = (R + r * math.cos(b)) * math.sin(a); z = r * math.sin(b)
            ring.append(bm.verts.new(P(x, y, z)))
        verts.append(ring)
    closed = n_major == seg
    for i in range(seg if closed else seg):
        a, b2 = verts[i], verts[(i + 1) % n_major]
        if not closed and i + 1 >= n_major:
            break
        for j in range(rseg):
            bm.faces.new((a[j], a[(j + 1) % rseg], b2[(j + 1) % rseg], b2[j]))
    o = obj_from_bm(bm, 'torus', material)
    smooth(o, 60)
    base = {'z': (0, 0, 0), 'x': (0, math.pi / 2, 0), 'y': (math.pi / 2, 0, 0)}[axis]
    transform(o, (0, 0, 0), base)
    return transform(o, loc, rot)

def tube(points, radius, material='metalDark', res=10, smooth_curve=False):
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = max(1, res // 4)
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY' if not smooth_curve else 'NURBS')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        v = P(*p)
        sp.points[i].co = (v.x, v.y, v.z, 1)
    if smooth_curve:
        sp.order_u = 3; sp.use_endpoint_u = True; cu.resolution_u = 8
    o = bpy.data.objects.new('tube', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    with bpy.context.temp_override(selected_editable_objects=[o], active_object=o, object=o):
        bpy.ops.object.convert(target='MESH')
    o = bpy.context.view_layer.objects.active
    set_mat(o, material)
    smooth(o, 50)
    return o

def boolean(target, cutter, op='DIFFERENCE', keep=False):
    before = target.data.copy()
    n0 = len(target.data.polygons)
    m = target.modifiers.new('b', 'BOOLEAN')
    m.operation = op
    m.object = cutter
    m.solver = 'EXACT'
    apply_all(target)
    # защита: если разность «съела» почти весь объект — откатываем
    if op == 'DIFFERENCE' and n0 > 200 and len(target.data.polygons) < n0 * 0.4:
        print(f'WARN boolean collapsed {target.name}: {n0} -> {len(target.data.polygons)}, retry FAST')
        target.data = before
        m = target.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = cutter; m.solver = 'FAST'
        apply_all(target)
        if len(target.data.polygons) < n0 * 0.4:
            print('WARN skip boolean')
            target.data = before.copy()
    else:
        bpy.data.meshes.remove(before)
    if not keep:
        bpy.data.objects.remove(cutter, do_unlink=True)
    return target

def dup(o):
    n = o.copy()
    n.data = o.data.copy()
    bpy.context.scene.collection.objects.link(n)
    return n

def join(objs, name):
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    ctx = {'active_object': objs[0], 'selected_editable_objects': objs, 'selected_objects': objs, 'object': objs[0]}
    with bpy.context.temp_override(**ctx):
        bpy.ops.object.join()
    o = objs[0]
    o.name = name
    o.data.name = name
    return o

def loft(stations, name='loft', material='paint', creases=None, ring_creases=None, cap=True):
    """stations: [(z, [(x, y), ...])] — правая половина от низа (x=0) до верха (x=0).
    Строим полное кольцо зеркалом. creases: {индекс точки профиля: сила}, ring_creases: {индекс станции: сила}"""
    bm = bmesh.new()
    rings = []
    for z, half in stations:
        pts = list(half) + [(-x, y) for (x, y) in reversed(half[1:-1])]
        rings.append([bm.verts.new(P(x, y, z)) for (x, y) in pts])
    n = len(rings[0])
    nh = len(stations[0][1])
    cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(n):
            bm.faces.new((a[j], b[j], b[(j + 1) % n], a[(j + 1) % n]))
    bm.edges.ensure_lookup_table()
    def half_index(j):
        return j if j < nh else n - j
    for i, ring in enumerate(rings):
        for j in range(n):
            e = bm.edges.get((ring[j], ring[(j + 1) % n]))
            if ring_creases and i in ring_creases and e:
                hj = half_index(j)
                rc = ring_creases[i]
                if isinstance(rc, tuple):
                    lo, hi, val = rc
                    if lo <= hj <= hi and lo <= half_index((j + 1) % n) <= hi:
                        e[cl] = val
                else:
                    e[cl] = rc
            if creases and i < len(rings) - 1:
                hj = half_index(j)
                if hj in creases:
                    e2 = bm.edges.get((ring[j], rings[i + 1][j]))
                    if e2:
                        e2[cl] = max(e2[cl], creases[hj])
    if cap:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, name, material)
    return o

def subsurf(o, levels=2):
    m = o.modifiers.new('ss', 'SUBSURF')
    m.levels = levels; m.render_levels = levels
    m.use_creases = True
    apply_all(o)
    return smooth(o, 32)

def solidify(o, t, offset=-1):
    m = o.modifiers.new('sol', 'SOLIDIFY'); m.thickness = t; m.offset = offset
    return apply_all(o)

def prism(outline, z0, z1, axis='x'):
    """Призма: outline — 2D-контур (u, v), вытянутый по оси. axis='x': контур в (z, y), тянем по x от z0 до z1."""
    bm = bmesh.new()
    a, b = [], []
    for (u, v) in outline:
        if axis == 'x':
            a.append(bm.verts.new(P(z0, v, u))); b.append(bm.verts.new(P(z1, v, u)))
        elif axis == 'z':
            a.append(bm.verts.new(P(u, v, z0))); b.append(bm.verts.new(P(u, v, z1)))
        else:  # 'y'
            a.append(bm.verts.new(P(u, z0, v))); b.append(bm.verts.new(P(u, z1, v)))
    n = len(outline)
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, 'prism', 'plastic')

def plane_uv(w, h, loc, rot, material, flip_u=False):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    vs = [bm.verts.new(P(x, y, 0)) for (x, y) in [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]]
    f = bm.faces.new(vs)
    for loop, (u, v) in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv].uv = ((1 - u) if flip_u else u, v)
    o = obj_from_bm(bm, 'plane', material)
    return transform(o, loc, rot)

def disc_uv(r, loc, rot, material, seg=32):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    vs = [bm.verts.new(P(r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), 0)) for i in range(seg)]
    f = bm.faces.new(vs)
    for loop in f.loops:
        co = loop.vert.co
        loop[uv].uv = (0.5 + co.x / (2 * r), 0.5 + co.z / (2 * r))
    o = obj_from_bm(bm, 'disc', material)
    return transform(o, loc, rot)

def around(make, count, axis_center=(0, 0, 0), axis='x', phase=0.0):
    """make(i) возвращает объект в начале координат; копии поворачиваются вокруг оси"""
    out = []
    for i in range(count):
        o = make(i)
        a = phase + 2 * math.pi * i / count
        rot = {'x': (a, 0, 0), 'y': (0, a, 0), 'z': (0, 0, a)}[axis]
        transform(o, (0, 0, 0), rot)
        transform(o, axis_center)
        out.append(o)
    return out

def mirror_x(o):
    n = dup(o)
    n.data.transform(Matrix.Scale(-1, 4, Vector((1, 0, 0))))
    n.data.flip_normals()
    n.data.update()
    return n

def count_tris(objs):
    t = 0
    for o in objs:
        for p in o.data.polygons:
            t += len(p.vertices) - 2
    return t

def export(path, objs):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_normals=True, export_texcoords=True, export_materials='EXPORT', export_yup=True,
                              export_extras=False, export_cameras=False, export_lights=False)

def preview(path, target=(0, 0.6, 0), dist=7.5, yaw=-0.7, pitch=0.18, res=(960, 540), samples=24, lens=40, ground_y=-0.87):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = path
    sc.view_settings.view_transform = 'Filmic' if 'Filmic' in [v for v in ['Filmic']] else 'Standard'
    world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
    bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.55, 0.62, 0.75, 1); bg.inputs['Strength'].default_value = 0.8
    if 'cam' not in bpy.data.objects:
        cd = bpy.data.cameras.new('cam'); cd.lens = lens
        cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam)
        sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = 4; sd.angle = 0.05
        sun = bpy.data.objects.new('sun', sd); sc.collection.objects.link(sun)
        sun.rotation_euler = (0.9, 0.2, 2.4)
        gm = bpy.data.meshes.new('ground'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30); bm.to_mesh(gm)
        g = bpy.data.objects.new('ground', gm); sc.collection.objects.link(g)
        gmat = bpy.data.materials.new('groundMat'); gmat.use_nodes = True
        gmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.6, 0.4, 0.22, 1)
        g.data.materials.append(gmat)
    cam = bpy.data.objects['cam']; sc.camera = cam
    g = bpy.data.objects['ground']; g.location = P(0, ground_y, 0)
    t = P(*target)
    pos = t + P(math.sin(yaw) * dist * math.cos(pitch), math.sin(pitch) * dist, math.cos(yaw) * dist * math.cos(pitch))
    cam.location = pos
    d = (t - pos)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.render.render(write_still=True)

def inflate(o, d):
    """сдвиг вершин вдоль нормалей (d>0 — наружу)"""
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * d
    bm.to_mesh(o.data); bm.free(); o.data.update()
    return o

def grow2d(outline, d):
    cx = sum(p[0] for p in outline) / len(outline); cy = sum(p[1] for p in outline) / len(outline)
    out = []
    for (u, v) in outline:
        du, dv = u - cx, v - cy
        l = max(1e-6, math.hypot(du, dv))
        # сдвиг по осям отдельно — для почти прямоугольных окон
        out.append((u + d * (1 if du > 0 else -1) * min(1, abs(du) / l * 1.6), v + d * (1 if dv > 0 else -1) * min(1, abs(dv) / l * 1.6)))
    return out

def skin_part(skin, cutter, material, push=0.0, thick=0.0, minus=None):
    """кусок поверхности кузова внутри cutter (минус minus) — для стёкол, рамок, накладок"""
    g = dup(skin)
    boolean(g, cutter, 'INTERSECT')
    if minus is not None:
        boolean(g, minus, 'DIFFERENCE')
    if thick:
        solidify(g, thick, 1)
    if push:
        inflate(g, push)
    set_mat(g, material)
    return smooth(g, 40)

def arc_shell(r, width, a0, a1, center, material='plastic', seg=24, thick=0.012):
    """дуга-щиток вокруг оси X: углы в радианах (0 — вперёд по z, pi/2 — вверх)"""
    cx, cy, cz = center
    bm = bmesh.new()
    A, B = [], []
    for i in range(seg + 1):
        a = a0 + (a1 - a0) * i / seg
        y, z = cy + math.sin(a) * r, cz + math.cos(a) * r
        A.append(bm.verts.new(P(cx - width / 2, y, z))); B.append(bm.verts.new(P(cx + width / 2, y, z)))
    for i in range(seg):
        bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
    o = obj_from_bm(bm, 'arc', material)
    solidify(o, thick, 0)
    return smooth(o, 40)
