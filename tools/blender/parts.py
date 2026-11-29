# Общие детали: колёса, фары, зеркала, сиденья, люстры, багажник, руль.
import math
from lib import *

# ---------------- колесо ----------------
def tire(R, W, rim_r, seg=72, tread='at'):
    bm = bmesh.new()
    hw = W / 2
    prof = [(-hw * 0.78, rim_r), (-hw * 0.9, rim_r + 0.02)]
    sh = 0.05 * R / 0.43
    for i in range(7):
        a = math.pi - i / 6 * (math.pi / 2)
        prof.append((-hw + sh + math.cos(a) * sh, R - 0.03 - sh + math.sin(a) * sh))
    for i in range(1, 7):
        a = math.pi / 2 - i / 6 * (math.pi / 2)
        prof.append((hw - sh + math.cos(a) * sh, R - 0.03 - sh + math.sin(a) * sh))
    prof += [(hw * 0.9, rim_r + 0.02), (hw * 0.78, rim_r)]
    # сидеволл с выпуклостью
    rings = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ring = []
        for (x, r) in prof:
            ring.append(bm.verts.new(P(x, r * math.cos(a), r * math.sin(a))))
        rings.append(ring)
    n = len(prof)
    for i in range(seg):
        A, B = rings[i], rings[(i + 1) % seg]
        for j in range(n - 1):
            bm.faces.new((A[j], A[j + 1], B[j + 1], B[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    t = obj_from_bm(bm, 'tire', 'tire')
    smooth(t, 50)
    parts = [t]
    # протектор
    N = int(2 * math.pi * R / (0.105 if tread != 'sand' else 0.16))
    for i in range(N):
        a = 2 * math.pi * i / N
        for s in (-1, 1):
            if tread == 'sand':
                b = box(W * 0.9, 0.05, 0.035, (0, R - 0.005, 0), r=0.008, seg=2, material='tire', rot=(0, s * 0.0, 0))
                transform(b, (0, 0, 0), (a, 0, 0)); parts.append(b)
                break
            if tread == 'road':
                b = box(W * 0.36, 0.018, 0.06, (s * W * 0.22, R - 0.018, 0), r=0.006, seg=1, material='tire', rot=(0, s * 0.5, 0))
            else:
                b = box(W * 0.36, 0.035, 0.07, (s * W * 0.24, R - 0.012, 0), r=0.01, seg=2, material='tire', rot=(0, s * 0.35, 0))
            transform(b, (0, 0, 0), (a + (s > 0) * math.pi / N, 0, 0))
            parts.append(b)
            if tread in ('at', 'mt') and i % 2 == 0:
                lug = box(0.05, 0.045, 0.07, (s * (hw - 0.012), R - 0.045, 0), r=0.01, seg=2, material='tire')
                transform(lug, (0, 0, 0), (a + (s > 0) * math.pi / N, 0, 0))
                parts.append(lug)
    # рёбрышки на боковине
    for i in range(36):
        a = 2 * math.pi * i / 36
        for s in (-1, 1):
            b = box(0.006, 0.03, 0.008, (s * (hw * 0.93), rim_r + (R - rim_r) * 0.55, 0), r=0.002, seg=1, material='tire')
            transform(b, (0, 0, 0), (a, 0, 0)); parts.append(b)
    return join(parts, 'tire')

def rim(R_rim, W, style='beadlock', spokes=6):
    hw = W / 2
    parts = []
    barrel = cyl(R_rim, W * 0.82, (0, 0, 0), 'x', 64, 'rim', caps=False)
    parts.append(barrel)
    parts.append(torus(R_rim - 0.006, 0.014, (hw * 0.82, 0, 0), 'x', 64, 10, 'rim'))
    parts.append(torus(R_rim - 0.006, 0.012, (-hw * 0.82, 0, 0), 'x', 64, 8, 'rim'))
    face_x = hw * 0.42
    if style in ('beadlock', 'buggy'):
        ring = cyl(R_rim + 0.012, 0.03, (hw * 0.8, 0, 0), 'x', 64, 'rim', bevel=0.005)
        hole = cyl(R_rim - 0.045, 0.05, (hw * 0.8, 0, 0), 'x', 64)
        boolean(ring, hole); parts.append(ring)
        for b in around(lambda i: cyl(0.008, 0.018, (hw * 0.8 + 0.018, R_rim - 0.016, 0), 'x', 6, 'chrome'), 24):
            parts.append(b)
    n = spokes
    for i in range(n):
        a = 2 * math.pi * i / n
        if style == 'gt':
            for d in (-0.06, 0.06):
                sp = box(0.03, R_rim * 0.82, 0.025, (face_x + 0.02, R_rim * 0.5, 0), r=0.008, seg=2, material='rim', rot=(d * 2.2, 0, 0))
                transform(sp, (0, 0, 0), (a + d, 0, 0)); parts.append(sp)
        elif style == 'steel':
            pass
        else:
            sp = box(0.05, R_rim * 0.8, 0.06 if style == 'beadlock' else 0.04, (face_x, R_rim * 0.48, 0), r=0.012, seg=2, material='rim')
            transform(sp, (0, 0, 0), (a, 0, 0)); parts.append(sp)
    if style == 'steel':
        disc = cyl(R_rim - 0.01, 0.025, (face_x, 0, 0), 'x', 64, 'rim', bevel=0.006)
        for i in range(8):
            a = 2 * math.pi * i / 8
            h = cyl(0.045, 0.1, (face_x, math.cos(a) * R_rim * 0.62, math.sin(a) * R_rim * 0.62), 'x', 20)
            boolean(disc, h)
        parts.append(disc)
    hub = cyl(R_rim * 0.3, 0.07, (face_x + 0.01, 0, 0), 'x', 32, 'rim', r2=R_rim * 0.26, bevel=0.006)
    parts.append(hub)
    nl = 8 if style == 'steel' else 6 if style != 'gt' else 5
    for i in range(nl):
        a = 2 * math.pi * i / nl
        parts.append(cyl(0.014, 0.03, (face_x + 0.05, math.cos(a) * R_rim * 0.2, math.sin(a) * R_rim * 0.2), 'x', 6, 'chrome'))
    parts.append(cyl(R_rim * 0.12, 0.02, (face_x + 0.055, 0, 0), 'x', 24, 'chrome', bevel=0.004))
    return join(parts, 'rim')

def wheel(R, W, rim_ratio=0.6, style='beadlock', spokes=6, tread='at'):
    rr = R * rim_ratio
    t = tire(R, W, rr, tread=tread)
    r = rim(rr, W, style, spokes)
    return join([t, r], 'Wheel')

def brake(R, W, rim_ratio=0.6):
    rr = R * rim_ratio
    k = R / 0.43
    parts = []
    d1 = cyl(rr * 0.7, 0.012, (-W * 0.05, 0, 0), 'x', 48, 'metalDark')
    d2 = cyl(rr * 0.7, 0.012, (-W * 0.05 - 0.026, 0, 0), 'x', 48, 'metalDark')
    parts += [d1, d2]
    for b in around(lambda i: box(0.016, rr * 0.25, 0.008, (-W * 0.05 - 0.013, rr * 0.55, 0), r=0, material='metalDark'), 28):
        parts.append(b)
    parts.append(cyl(rr * 0.34, 0.05, (-W * 0.06, 0, 0), 'x', 32, 'metalDark'))
    cal = box(0.07, 0.1 * k, 0.17 * k, (-W * 0.05 - 0.013, rr * 0.58, -0.04), r=0.025, seg=3, material='caliper', rot=(0.5, 0, 0))
    parts.append(cal)
    return join(parts, 'Brake')

# ---------------- фара ----------------
def headlamp(x, y, z, r=0.105, depth=0.06):
    parts = []
    parts.append(cyl(r * 1.18, 0.03, (x, y, z - 0.005), 'z', 40, 'plastic', bevel=0.006))     # ободок
    cup = cyl(r * 1.02, depth, (x, y, z - depth / 2 - 0.01), 'z', 40, 'chrome', r2=r * 0.55)
    parts.append(cup)
    parts.append(torus(r * 0.86, r * 0.07, (x, y, z - 0.012), 'z', 48, 8, 'drl'))
    parts.append(cyl(r * 0.42, 0.04, (x, y, z - 0.03), 'z', 32, 'chrome'))
    lens = cyl(r * 0.36, 0.03, (x, y, z - 0.01), 'z', 32, 'headEmit')
    parts.append(lens)
    cover = cyl(r * 1.05, 0.012, (x, y, z + 0.004), 'z', 48, 'headLens', bevel=0.004)
    parts.append(cover)
    return parts

def rect_lamp(w, h, loc, material, rot=(0, 0, 0), segs=1, axis='z', depth=0.04):
    parts = [box(w + 0.02, h + 0.02, depth, loc, r=0.008, seg=2, material='plastic', rot=rot)]
    lx, ly, lz = loc
    off = {'z': (0, 0, depth / 2), 'x': (depth / 2, 0, 0)}
    for i in range(segs):
        if axis == 'z':
            sw = w / segs
            parts.append(box(sw - 0.008, h, 0.012, (lx - w / 2 + sw * (i + 0.5), ly, lz + depth / 2), r=0.003, seg=1, material=material, rot=rot))
        else:
            sh = h / segs
            parts.append(box(0.012, sh - 0.008, w, (lx + depth / 2 * (1 if lx > 0 else -1), ly - h / 2 + sh * (i + 0.5), lz), r=0.003, seg=1, material=material, rot=rot))
    return parts

def lightbar(y, z, w, n=8, rot=(0, 0, 0)):
    parts = [box(w, 0.1, 0.11, (0, y, z), r=0.025, seg=3, material='metalDark', rot=rot)]
    for i in range(n):
        x = -w * 0.44 + i * (w * 0.88 / (n - 1))
        parts.append(cyl(0.04, 0.03, (x, y, z + 0.05), 'z', 20, 'chrome', r2=0.025, rot=rot))
        parts.append(cyl(0.036, 0.01, (x, y, z + 0.062), 'z', 20, 'lightbar', rot=rot))
    for sx in (1, -1):
        parts.append(box(0.03, 0.12, 0.06, (sx * (w / 2 - 0.05), y - 0.08, z - 0.02), r=0.008, material='metalDark'))
    return parts

def mirror(x, y, z, side, arm=0.16, h=0.16, w=0.24):
    parts = []
    parts.append(tube([(x, y, z), (x + side * arm * 0.6, y + 0.03, z - 0.03), (x + side * arm, y + 0.06, z - 0.05)], 0.018, 'plastic'))
    parts.append(box(0.08, h, w, (x + side * (arm + 0.05), y + 0.08, z - 0.06), r=0.03, seg=3, material='paint', rot=(0, side * 0.12, 0)))
    parts.append(box(0.012, h * 0.8, w * 0.85, (x + side * (arm + 0.03), y + 0.08, z - 0.12), r=0.01, material='chrome', rot=(0, side * 0.12 + math.pi / 2 * 0, 0)))
    return parts

def seat(x, y, z, w=0.52, tilt=0.18, color='seat', sport=False):
    parts = []
    parts.append(box(w, 0.13, 0.52, (x, y, z), r=0.05, seg=3, material=color))
    for sx in (1, -1):
        parts.append(box(0.08, 0.12, 0.48, (x + sx * (w / 2 - 0.03), y + 0.06, z), r=0.035, seg=3, material=color))
    back_y, back_z = y + 0.38, z - 0.3
    parts.append(box(w * 0.92, 0.66, 0.12, (x, back_y, back_z), r=0.05, seg=3, material=color, rot=(tilt, 0, 0)))
    for sx in (1, -1):
        parts.append(box(0.09, 0.6, 0.16, (x + sx * (w / 2 - 0.04), back_y, back_z + 0.02), r=0.04, seg=3, material=color, rot=(tilt, 0, 0)))
    if sport:
        parts.append(box(w * 0.8, 0.26, 0.1, (x, back_y + 0.42, back_z - 0.09), r=0.04, seg=3, material=color, rot=(tilt, 0, 0)))
    else:
        parts.append(box(0.28, 0.16, 0.1, (x, back_y + 0.44, back_z - 0.1), r=0.04, seg=3, material=color, rot=(tilt, 0, 0)))
        for sx in (1, -1):
            parts.append(cyl(0.008, 0.12, (x + sx * 0.08, back_y + 0.34, back_z - 0.08), 'y', 8, 'chrome'))
    return parts

def steering_wheel(r=0.18, kind='round'):
    parts = [torus(r, 0.02, (0, 0, 0), 'z', 48, 10, 'interior')]
    parts.append(cyl(0.065, 0.05, (0, 0, 0.0), 'z', 32, 'interior', bevel=0.01))
    parts.append(box(r * 1.9, 0.035, 0.025, (0, -0.01, 0), r=0.01, material='interior'))
    parts.append(box(0.04, r * 0.95, 0.025, (0, -r / 2, 0), r=0.01, material='interior'))
    parts.append(cyl(0.025, 0.01, (0, 0, 0.03), 'z', 24, 'chrome'))
    return join(parts, 'SteeringWheel')

def jerrycan(loc, rot=(0, 0, 0), material='metalDark'):
    x, y, z = loc
    parts = [box(0.17, 0.46, 0.34, (x, y, z), r=0.025, seg=3, material=material, rot=rot)]
    for d in (-1, 1):
        parts.append(box(0.18, 0.02, 0.3, (x, y + d * 0.08, z), r=0.008, material=material, rot=(rot[0], rot[1], rot[2] + d * 0.6)))
    parts.append(box(0.05, 0.05, 0.12, (x, y + 0.26, z - 0.06), r=0.01, material=material, rot=rot))
    parts.append(cyl(0.025, 0.04, (x, y + 0.24, z + 0.11), 'y', 12, 'metalDark', rot=rot))
    return parts

def sand_ladder(loc, length=1.15, width=0.32):
    x, y, z = loc
    parts = []
    base = box(width, 0.035, length, (x, y, z), r=0.01, seg=2, material='orange')
    parts.append(base)
    for i in range(int(length / 0.09)):
        zz = z - length / 2 + 0.06 + i * 0.09
        for sx in (-1, 0, 1):
            parts.append(box(0.04, 0.025, 0.02, (x + sx * width * 0.3, y + 0.025, zz), r=0.004, seg=1, material='orange'))
    return parts

def light_pod(loc, r=0.06, depth=0.08, material='headEmit', rot=(0, 0, 0)):
    x, y, z = loc
    return [cyl(r * 1.15, depth, (x, y, z - depth / 2), 'z', 24, 'metalDark', r2=r * 0.9, bevel=0.005, rot=rot),
            cyl(r, 0.01, (x, y, z + 0.002), 'z', 24, material, rot=rot)]

def tow_hook(loc):
    x, y, z = loc
    return [torus(0.045, 0.016, (x, y, z), 'x', 24, 8, 'caliper'), box(0.04, 0.05, 0.08, (x, y + 0.04, z - 0.05), r=0.01, material='metalDark')]
