# Сборка 4 машин игры «Бархан» в Blender → public/models/<id>.glb
# Запуск: blender -b --python tools/blender/cars.py -- [raid buggy truck gt] [--preview]
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from lib import *
from parts import *

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'models')

def finish(name, body_parts, wheel_obj, brake_obj, sw_obj, preview_args=None, previews=()):
    body = join(body_parts, 'Body')
    body.name = 'Body'; body.data.name = 'Body'
    for o, nm in ((wheel_obj, 'Wheel'), (brake_obj, 'Brake'), (sw_obj, 'SteeringWheel')):
        o.name = nm; o.data.name = nm
    tris = count_tris([body, wheel_obj, brake_obj, sw_obj])
    print(f'{name}: body+parts tris = {tris}')
    os.makedirs(OUT, exist_ok=True)
    export(os.path.join(OUT, f'{name}.glb'), [body, wheel_obj, brake_obj, sw_obj])
    return body

def place_wheels_preview(wheel_obj, brake_obj, positions, wy):
    """копии колёс для превью-рендера (в экспорт не идут)"""
    out = []
    for (x, z) in positions:
        for src in (wheel_obj, brake_obj):
            w = dup(src)
            if x < 0:
                transform(w, (0, 0, 0), (0, math.pi, 0))
            transform(w, (x, wy, z))
            out.append(w)
    return out

# ============================ БАРХАН RAID ============================
def sec(z, hw, bot, belt, top, tw, cabin=True):
    if cabin:
        up = [(tw, top - 0.12), (tw - 0.07, top - 0.005), (tw * 0.5, top + 0.012), (0, top + 0.015)]
    else:
        up = [(hw * 0.86, top + 0.012), (hw * 0.62, top + 0.026), (hw * 0.32, top + 0.036), (0, top + 0.04)]
    return (z, [(0, bot), (hw - 0.14, bot), (hw - 0.015, bot + 0.07), (hw, bot + 0.36), (hw + 0.004, belt - 0.14), (hw - 0.025, belt)] + up)

def windows_and_glass(body, skin, side_windows, front_rect, rear_rect, extra=()):
    parts = []
    def cut(pr_outline, axis, a, b):
        pr = prism(pr_outline, a, b, axis)
        parts.append(skin_part(skin, dup(pr), 'glass', push=-0.012))
        big = prism(grow2d(pr_outline, 0.035), a, b, axis)
        parts.append(skin_part(skin, big, 'rubber', push=0.003, minus=dup(pr)))
        boolean(body, pr)
    for w in side_windows:
        cut(w, 'x', -1.4, 1.4)
    if front_rect:
        cut(*front_rect)
    if rear_rect:
        cut(*rear_rect)
    for e in extra:
        cut(*e)
    return parts

def gaps(skin, slabs):
    """щели панелей — тёмные полоски по поверхности кузова"""
    out = []
    for (sx_, sy_, sz_, loc, rot) in slabs:
        c = box(sx_, sy_, sz_, loc, r=0, material='plastic', rot=rot)
        out.append(skin_part(skin, c, 'rubber', push=0.0015))
    return out

def build_raid(pv=False):
    reset()
    HW, BOT, BELT, ROOF, TW = 0.965, -0.12, 0.665, 1.265, 0.865
    st = [
        sec(2.31, 0.86, 0.02, 0.46, 0.46, 0, False),
        sec(2.27, 0.93, -0.06, 0.53, 0.53, 0, False),
        sec(2.18, HW, BOT, 0.575, 0.575, 0, False),
        sec(1.6, HW, BOT, 0.625, 0.63, 0, False),
        sec(1.02, HW, BOT, BELT, 0.66, 0, False),
        sec(0.96, HW, BOT, BELT, 0.665, 0, False),
        sec(0.36, HW, BOT, BELT, ROOF - 0.01, TW),
        sec(0.30, HW, BOT, BELT, ROOF, TW),
        sec(-0.6, HW, BOT, BELT, ROOF, TW),
        sec(-1.95, HW, BOT, BELT, ROOF, TW),
        sec(-2.16, HW, BOT, BELT - 0.01, ROOF - 0.03, TW - 0.01),
        sec(-2.255, 0.94, -0.08, BELT - 0.03, ROOF - 0.07, TW - 0.04),
        sec(-2.29, 0.86, 0.0, 0.6, 1.12, 0.78),
    ]
    body = loft(st, 'Body', 'paint', creases={5: 0.85, 7: 0.6, 2: 0.4}, ring_creases={5: (5, 9, 0.9), 6: (5, 9, 0.6), 7: (5, 9, 0.9), 10: (5, 9, 0.5)})
    subsurf(body, 2)
    skin = dup(body)
    P_ = []
    # арки + подкрылки + расширители
    for zc in (1.42, -1.48):
        for sx in (1, -1):
            boolean(body, cyl(0.64, 0.62, (sx * 0.98, -0.3, zc), 'x', 64))
            flare_out = cyl(0.76, 0.7, (sx * 0.98, -0.3, zc), 'x', 64)
            fl = skin_part(skin, flare_out, 'plastic', push=0.0, minus=cyl(0.635, 0.8, (sx * 0.98, -0.3, zc), 'x', 64))
            solidify(fl, 0.035, 1); inflate(fl, 0.012); P_.append(smooth(fl, 40))
            liner = cyl(0.645, 0.36, (sx * 0.8, -0.3, zc), 'x', 48, 'rubber', caps=False)
            boolean(liner, box(1.2, 0.8, 1.6, (sx * 0.8, -0.62, zc), r=0))
            flat(liner); P_.append(liner)
            for b in range(7):
                a = math.radians(20 + b * 23)
                P_.append(cyl(0.012, 0.02, (sx * 1.03, -0.3 + math.sin(a) * 0.71, zc + math.cos(a) * 0.71 * (1 if b < 4 else 1)), 'x', 6, 'chrome'))
    # полость салона
    cav = loft([(z, [(0, -0.04), (0.88, -0.04), (0.9, 0.6), (0.82, 1.18), (0, 1.2)]) for z in (0.9, 0.5, -1.0, -2.15)], 'cav', 'plastic')
    boolean(body, cav)
    # окна, стёкла и уплотнители
    P_ += windows_and_glass(body, skin,
        [[(0.84, 0.72), (-0.5, 0.72), (-0.5, 1.16), (0.33, 1.16)], [(-0.6, 0.72), (-1.42, 0.72), (-1.42, 1.16), (-0.6, 1.16)], [(-1.52, 0.72), (-2.06, 0.72), (-2.02, 1.12), (-1.52, 1.16)]],
        ([(-0.79, 0.72), (0.79, 0.72), (0.79, 1.19), (-0.79, 1.19)], 'z', 0.15, 1.3),
        ([(-0.75, 0.74), (0.75, 0.74), (0.72, 1.12), (-0.72, 1.12)], 'z', -2.7, -1.9))
    # щели дверей, капота, задней двери, лючок бака
    g = 0.007
    slabs = []
    for sx in (1, -1):
        X = sx * 1.0
        slabs += [
            (0.14, 0.78, g, (X, 0.29, 0.76), (0, 0, 0)),
            (0.14, 0.78, g, (X, 0.29, -0.55), (0, 0, 0)),
            (0.14, 0.42, g, (X, 0.13, -0.86), (0, 0, 0)),
            (0.14, 0.34, g, (X, 0.5, -1.44), (0, 0, 0)),
            (0.14, g, 0.6, (X, 0.335, -1.15), (0, 0, 0)),
            (0.14, g, 1.64, (X, -0.06, -0.05), (0, 0, 0)),
            (0.3, 0.2, g, (sx * 0.83, 0.62, 1.55), (0, 0, 0)),
        ]
        slabs.append((g, 0.2, 1.2, (sx * 0.83, 0.63, 1.58), (0, 0, 0)))
        slabs.append((g, 1.2, 0.2, (sx * 0.86, 0.56, -2.28), (0, 0, 0)))
    slabs.append((1.66, 0.2, g, (0, 0.55, 2.14), (0, 0, 0)))
    slabs.append((1.7, g, 0.2, (0, -0.02, -2.28), (0, 0, 0)))
    P_ += gaps(skin, slabs)
    P_.append(skin_part(skin, cyl(0.075, 0.1, (-1.0, 0.42, -1.75), 'x', 32), 'rubber', push=0.0015, minus=cyl(0.069, 0.2, (-1.0, 0.42, -1.75), 'x', 32)))
    # гнёзда фар
    for sx in (1, -1):
        boolean(body, cyl(0.125, 0.2, (sx * 0.68, 0.38, 2.3), 'z', 48))
    bpy.data.objects.remove(skin)
    P_.append(body)
    # --- перед
    for sx in (1, -1):
        P_ += headlamp(sx * 0.68, 0.38, 2.28, 0.11)
        P_ += rect_lamp(0.14, 0.05, (sx * 0.86, 0.2, 2.25), 'amber', segs=1)
        P_ += tow_hook((sx * 0.62, 0.0, 2.45))
        P_ += light_pod((sx * 0.56, -0.02, 2.47), 0.055)
    # решётка
    P_.append(box(1.02, 0.3, 0.06, (0, 0.33, 2.3), r=0.02, seg=2, material='plastic'))
    for i in range(5):
        P_.append(box(0.96, 0.022, 0.035, (0, 0.21 + i * 0.06, 2.335), r=0.008, seg=2, material='chrome' if i == 2 else 'plastic'))
    P_.append(box(0.94, 0.26, 0.01, (0, 0.33, 2.325), r=0, material='grille'))
    P_.append(cyl(0.05, 0.015, (0, 0.33, 2.36), 'z', 32, 'chrome', bevel=0.004))
    # силовой бампер с лебёдкой
    P_.append(box(2.02, 0.26, 0.26, (0, 0.0, 2.32), r=0.05, seg=4, material='metalDark'))
    for sx in (1, -1):
        P_.append(box(0.24, 0.2, 0.3, (sx * 0.92, 0.0, 2.25), r=0.05, seg=3, material='metalDark', rot=(0, sx * 0.5, 0)))
    P_.append(box(1.3, 0.1, 0.5, (0, -0.17, 2.15), r=0.03, seg=3, material='metalDark', rot=(-0.25, 0, 0)))
    P_.append(cyl(0.07, 0.42, (0, 0.03, 2.45), 'x', 32, 'metalDark', bevel=0.01))
    P_.append(cyl(0.055, 0.36, (0, 0.03, 2.45), 'x', 32, 'orange'))
    for sx in (1, -1):
        P_.append(box(0.04, 0.17, 0.17, (sx * 0.22, 0.03, 2.45), r=0.01, material='metalDark'))
    P_.append(box(0.18, 0.08, 0.04, (0, 0.03, 2.53), r=0.015, material='chrome'))
    P_.append(torus(0.03, 0.01, (0, -0.04, 2.55), 'x', 16, 6, 'chrome'))
    for sx in (1, -1):
        P_.append(tube([(sx * 0.42, 0.12, 2.42), (sx * 0.42, 0.45, 2.38), (sx * 0.3, 0.55, 2.35)], 0.028, 'metalDark'))
    P_.append(tube([(-0.3, 0.55, 2.35), (0.3, 0.55, 2.35)], 0.028, 'metalDark'))
    # капот: вентиляция
    for sx in (1, -1):
        P_.append(box(0.32, 0.03, 0.4, (sx * 0.45, 0.645, 1.4), r=0.01, material='plastic', rot=(-0.05, 0, 0)))
        for i in range(6):
            P_.append(box(0.3, 0.02, 0.012, (sx * 0.45, 0.665, 1.24 + i * 0.065), r=0.003, seg=1, material='plastic', rot=(-0.4, 0, 0)))
    # --- бока
    for sx in (1, -1):
        P_ += mirror(sx * 0.93, 0.72, 0.9, sx)
        for z in (0.25, -0.95):
            P_.append(box(0.04, 0.04, 0.18, (sx * 0.98, 0.5, z), r=0.015, material='plastic'))
            P_.append(box(0.015, 0.012, 0.12, (sx * 1.0, 0.505, z), r=0.004, material='chrome'))
        P_.append(tube([(sx * 1.03, -0.12, 0.72), (sx * 1.05, -0.12, -0.82)], 0.045, 'metalDark'))
        for z in (0.5, -0.1, -0.6):
            P_.append(box(0.1, 0.04, 0.05, (sx * 0.98, -0.12, z), r=0.01, material='metalDark'))
        P_.append(box(0.27, 0.32, 0.02, (sx * 0.84, -0.27, -2.13), r=0.01, material='rubber'))
    # шноркель
    P_.append(tube([(-1.0, 0.3, 1.3), (-1.03, 0.55, 1.22), (-1.0, 0.68, 1.12), (-0.92, 1.05, 0.62), (-0.88, 1.26, 0.38)], 0.052, 'plastic', smooth_curve=True))
    P_.append(box(0.16, 0.16, 0.22, (-0.88, 1.3, 0.4), r=0.05, seg=3, material='plastic'))
    # --- зад
    for sx in (1, -1):
        P_ += rect_lamp(0.07, 0.4, (sx * 0.92, 0.36, -2.27), 'tail', segs=3, axis='x', depth=0.05)
        P_.append(box(0.06, 0.08, 0.04, (sx * 0.92, 0.1, -2.28), r=0.01, material='reverse'))
    P_.append(box(2.02, 0.22, 0.22, (0, 0.0, -2.33), r=0.05, seg=4, material='metalDark'))
    P_.append(box(0.1, 0.1, 0.3, (0, -0.07, -2.45), r=0.015, material='metalDark'))
    P_.append(cyl(0.035, 0.08, (0, 0.0, -2.58), 'y', 16, 'chrome'))
    P_.append(sph := cyl(0.03, 0.06, (0, 0.06, -2.58), 'y', 16, 'chrome', r2=0.0))
    P_.append(tube([(0.6, -0.14, -2.0), (0.6, -0.14, -2.47)], 0.04, 'metalDark'))
    P_.append(cyl(0.032, 0.04, (0.6, -0.14, -2.49), 'z', 20, 'chrome', caps=False))
    P_.append(box(0.36, 0.12, 0.012, (0, 0.18, -2.295), r=0.004, material='camper'))
    P_.append(box(0.08, 0.025, 0.02, (0, 1.2, -2.14), r=0.006, material='tail'))
    P_.append(box(0.04, 0.04, 0.2, (0.85, 0.75, -2.3), r=0.01, material='plastic'))
    # запаска на кронштейне
    sp = wheel(0.43, 0.34, 0.6, 'beadlock', 6, 'at')
    transform(sp, (0, 0, 0), (0, -math.pi / 2, 0)); transform(sp, (0, 0.47, -2.52))
    P_.append(sp)
    P_.append(box(0.5, 0.06, 0.06, (0, 0.47, -2.33), r=0.015, material='metalDark'))
    # --- крыша: багажник, сэнд-траки, канистры, люстра
    ry = ROOF + 0.15
    for sx in (1, -1):
        P_.append(tube([(sx * 0.8, ry, 0.2), (sx * 0.8, ry, -1.92)], 0.022, 'metalDark'))
        for zz in (0.12, -0.85, -1.85):
            P_.append(box(0.06, 0.15, 0.06, (sx * 0.8, ROOF + 0.07, zz), r=0.012, material='metalDark'))
    for i in range(6):
        P_.append(tube([(-0.8, ry, 0.15 - i * 0.41), (0.8, ry, 0.15 - i * 0.41)], 0.016, 'metalDark'))
    for sx in (1, -1):
        P_ += sand_ladder((sx * 0.4, ry + 0.04, -1.25))
    P_ += jerrycan((-0.15, ry + 0.25, -0.25), material='paint')
    P_ += jerrycan((0.1, ry + 0.25, -0.25), material='metalDark')
    P_.append(box(0.1, 0.04, 0.9, (0.55, ry + 0.04, -0.3), r=0.01, material='orange'))
    P_ += lightbar(1.36, 0.34, 1.42, 10)
    P_.append(tube([(0.75, 0.62, 0.92), (0.75, 1.95, 0.75)], 0.005, 'plastic'))
    # --- салон
    P_.append(box(1.76, 0.2, 0.46, (0, 0.67, 0.74), r=0.07, seg=4, material='interior'))
    P_.append(box(1.76, 0.5, 0.05, (0, 0.4, 0.95), r=0.01, material='interior'))
    P_.append(box(0.52, 0.16, 0.12, (0.43, 0.8, 0.58), r=0.05, seg=3, material='interior'))
    for gx in (0.33, 0.53):
        P_.append(cyl(0.055, 0.01, (gx, 0.8, 0.515), 'z', 32, 'gauge', rot=(0.3, 0, 0)))
        P_.append(torus(0.056, 0.006, (gx, 0.8, 0.52), 'z', 32, 6, 'chrome', rot=(0.3, 0, 0)))
    P_.append(box(0.28, 0.17, 0.02, (0, 0.74, 0.55), r=0.01, material='screen', rot=(0.25, 0, 0)))
    P_.append(box(0.3, 0.34, 1.1, (0, 0.32, 0.05), r=0.05, seg=3, material='interior'))
    P_.append(cyl(0.012, 0.15, (0, 0.55, 0.2), 'y', 12, 'chrome', rot=(0.3, 0, 0)))
    P_.append(cyl(0.03, 0.04, (0, 0.63, 0.24), 'y', 16, 'interior', bevel=0.01))
    for sx in (1, -1):
        P_ += seat(sx * 0.43, 0.26, -0.05)
        P_.append(box(0.05, 0.55, 3.9, (sx * 0.88, 0.36, -0.55), r=0.01, material='interior'))
        P_.append(box(0.08, 0.05, 0.5, (sx * 0.85, 0.5, 0.1), r=0.02, material='interior'))
    P_.append(box(1.5, 0.5, 0.14, (0, 0.52, -1.25), r=0.06, seg=3, material='seat', rot=(0.12, 0, 0)))
    P_.append(box(1.5, 0.14, 0.5, (0, 0.22, -0.98), r=0.05, seg=3, material='seat'))
    P_.append(box(1.7, 0.03, 2.3, (0, ROOF - 0.03, -0.85), r=0.01, material='interior'))
    P_.append(box(1.76, 0.04, 3.9, (0, -0.04, -0.6), r=0.01, material='interior'))
    for px in (0.3, 0.45, 0.55):
        P_.append(box(0.06, 0.08, 0.02, (px, 0.12, 0.82), r=0.008, material='metalDark', rot=(0.5, 0, 0)))
    # днище: рама, мосты, защита
    for sx in (1, -1):
        P_.append(box(0.1, 0.14, 4.0, (sx * 0.5, -0.2, 0.0), r=0.01, material='metalDark'))
    for zc in (1.42, -1.48):
        P_.append(cyl(0.05, 1.6, (0, -0.34, zc), 'x', 16, 'metalDark'))
        P_.append(cyl(0.13, 0.18, (0.15, -0.34, zc), 'x', 24, 'metalDark', bevel=0.02))
    P_.append(box(1.2, 0.04, 1.4, (0, -0.24, 1.2), r=0.01, material='metalDark'))
    # наклейки
    for sx in (1, -1):
        P_.append(plane_uv(1.6, 0.5, (sx * 0.972, 0.2, -0.05), (0, sx * math.pi / 2, 0), 'decal', flip_u=False))
        P_.append(disc_uv(0.17, (sx * 0.975, 0.38, 0.35), (0, sx * math.pi / 2, 0), 'number'))
    wh = wheel(0.43, 0.34, 0.6, 'beadlock', 6, 'at')
    br = brake(0.43, 0.34, 0.6)
    sw = steering_wheel(0.18)
    if pv:
        pv = place_wheels_preview(wh, br, [(0.86, 1.42), (-0.86, 1.42), (0.86, -1.48), (-0.86, -1.48)], -0.42)
        swc = dup(sw); transform(swc, (0, 0, 0), (-0.45, 0, 0)); transform(swc, (0.43, 0.82, 0.55))
        preview('/tmp/claude-0/raid_1.png', yaw=-0.75, samples=20)
        preview('/tmp/claude-0/raid_2.png', yaw=2.5, samples=20)
        preview('/tmp/claude-0/raid_3.png', yaw=-0.25, dist=3.6, target=(0.5, 0.3, 1.8), samples=20)
        for o in pv + [swc]:
            bpy.data.objects.remove(o)
    return finish('raid', P_, wh, br, sw)


def render_previews(name, wh, br, sw, wheels, wy, sw_pose, look=(0, 0.6, 0), dist=7.5):
    pv = place_wheels_preview(wh, br, wheels, wy)
    swc = dup(sw); transform(swc, (0, 0, 0), (sw_pose[1], 0, 0)); transform(swc, sw_pose[0])
    preview(f'/tmp/claude-0/{name}_1.png', target=look, dist=dist, yaw=-0.75, samples=20)
    preview(f'/tmp/claude-0/{name}_2.png', target=look, dist=dist, yaw=2.5, samples=20)
    for o in pv + [swc]:
        bpy.data.objects.remove(o)

# ============================ СКОРПИОН (багги) ============================
def build_buggy(pv=False):
    reset()
    P_ = []
    # нос
    def nsec(z, hw, bot, top):
        return (z, [(0, bot), (hw - 0.08, bot), (hw, bot + 0.06), (hw, top - 0.08), (hw - 0.07, top), (hw * 0.4, top + 0.02), (0, top + 0.025)])
    nose = loft([nsec(2.2, 0.38, -0.02, 0.12), nsec(2.14, 0.5, -0.06, 0.2), nsec(1.7, 0.6, -0.1, 0.34), nsec(1.1, 0.66, -0.12, 0.46), nsec(0.78, 0.66, -0.12, 0.5)],
                'nose', 'paint', creases={4: 0.6, 2: 0.3})
    subsurf(nose, 2)
    nskin = dup(nose)
    for sx in (1, -1):
        boolean(nose, cyl(0.1, 0.3, (sx * 0.36, 0.3, 1.95), 'z', 40))
    for sx in (1, -1):
        P_ += headlamp(sx * 0.36, 0.3, 1.97, 0.085)
    P_ += gaps(nskin, [(1.4, 0.3, 0.007, (0, 0.4, 1.35), (0, 0, 0))])
    bpy.data.objects.remove(nskin)
    P_.append(nose)
    # боковые понтоны
    for sx in (1, -1):
        pod = loft([(z, [(0, -0.14), (0.12, -0.14), (0.16, 0.0), (0.16, 0.18), (0.12, 0.22), (0, 0.23)]) for z in (0.75, 0.6, -0.9, -1.0)], 'pod', 'paint', creases={3: 0.5})
        subsurf(pod, 2); transform(pod, (sx * 0.66, 0, -0.2)); P_.append(pod)
        P_.append(plane_uv(1.4, 0.34, (sx * 0.825, 0.05, -0.2), (0, sx * math.pi / 2, 0), 'decal'))
        P_.append(disc_uv(0.12, (sx * 0.83, 0.07, 0.45), (0, sx * math.pi / 2, 0), 'number'))
    # задняя палуба
    deck = loft([(z, [(0, -0.1), (0.55, -0.1), (0.64, 0.0), (0.64, top - 0.1), (0.55, top), (0.25, top + 0.02), (0, top + 0.02)]) for (z, top) in ((-0.75, 0.42), (-0.85, 0.48), (-1.6, 0.5), (-2.05, 0.4), (-2.18, 0.25))], 'deck', 'paint', creases={4: 0.5})
    subsurf(deck, 2)
    boolean(deck, box(0.9, 0.6, 0.9, (0, 0.7, -1.35), r=0.05))
    P_.append(deck)
    # днище
    P_.append(box(1.36, 0.05, 3.3, (0, -0.15, -0.15), r=0.02, material='metalDark'))
    # мотор: блок, клапанные крышки, фильтр, коллекторы
    P_.append(box(0.62, 0.3, 0.6, (0, 0.55, -1.35), r=0.05, seg=3, material='metalDark'))
    for sx in (1, -1):
        P_.append(box(0.16, 0.1, 0.55, (sx * 0.2, 0.75, -1.35), r=0.03, seg=3, material='caliper'))
        for i in range(4):
            P_.append(tube([(sx * 0.3, 0.62, -1.15 - i * 0.13), (sx * 0.42, 0.55, -1.2 - i * 0.12), (sx * 0.34, 0.5, -1.75), (sx * 0.25, 0.62, -2.05)], 0.018, 'chrome', smooth_curve=True))
        P_.append(cyl(0.06, 0.32, (sx * 0.25, 0.68, -2.12), 'z', 24, 'chrome', bevel=0.01))
        P_.append(cyl(0.045, 0.06, (sx * 0.25, 0.68, -2.3), 'z', 24, 'metalDark', caps=False))
    P_.append(cyl(0.12, 0.16, (0, 0.88, -1.15), 'y', 32, 'metalDark'))
    for i in range(24):
        a = 2 * math.pi * i / 24
        P_.append(box(0.012, 0.13, 0.025, (math.cos(a) * 0.115, 0.88, -1.15 + math.sin(a) * 0.115), r=0, material='orange', rot=(0, -a, 0)))
    P_.append(cyl(0.13, 0.02, (0, 0.97, -1.15), 'y', 32, 'chrome'))
    # каркас
    def T(pts, r=0.03, m='paint', sm=False):
        P_.append(tube(pts, r, m, smooth_curve=sm))
    for sx in (1, -1):
        T([(sx * 0.62, 0.42, 0.8), (sx * 0.56, 1.0, 0.5), (sx * 0.52, 1.25, 0.3)], 0.034, sm=True)
        T([(sx * 0.66, -0.1, -0.62), (sx * 0.6, 1.0, -0.62), (sx * 0.56, 1.3, -0.62)], 0.036, sm=True)
        T([(sx * 0.52, 1.25, 0.3), (sx * 0.56, 1.3, -0.62)], 0.032)
        T([(sx * 0.56, 1.3, -0.62), (sx * 0.5, 0.45, -2.05)], 0.028, 'metalDark')
        T([(sx * 0.52, 1.25, 0.3), (sx * 0.5, 0.35, 1.95)], 0.026, 'metalDark')
        T([(sx * 0.66, 0.22, 0.7), (sx * 0.68, 0.24, -0.62)], 0.026, 'metalDark')
        T([(sx * 0.66, 0.1, 0.7), (sx * 0.68, 0.55, 0.05), (sx * 0.68, 0.24, -0.62)], 0.022, 'metalDark')
        for p in [(sx * 0.52, 1.25, 0.3), (sx * 0.56, 1.3, -0.62), (sx * 0.66, -0.1, -0.62)]:
            P_.append(cyl(0.045, 0.06, p, 'y', 16, 'metalDark', bevel=0.01))
        # подвеска: рычаги и амортизаторы
        for (zc, front) in ((1.4, True), (-1.42, False)):
            T([(sx * 0.55, -0.05, zc - 0.2), (sx * 0.84, -0.34, zc)], 0.028, 'metalDark')
            T([(sx * 0.55, -0.05, zc + 0.2), (sx * 0.84, -0.34, zc)], 0.028, 'metalDark')
            T([(sx * 0.5, 0.35, zc + (0.15 if front else -0.1)), (sx * 0.8, -0.18, zc)], 0.04, 'chrome')
            sp = []
            for i in range(60):
                t = i / 59; a = t * 2 * math.pi * 7
                p0 = Vector((sx * 0.5, 0.35, zc + (0.15 if front else -0.1))); p1 = Vector((sx * 0.8, -0.18, zc))
                c = p0.lerp(p1, 0.15 + t * 0.55)
                d = (p1 - p0).normalized(); u = d.cross(Vector((0, 0, 1))).normalized(); v = d.cross(u)
                q = c + u * math.cos(a) * 0.065 + v * math.sin(a) * 0.065
                sp.append((q.x, q.y, q.z))
            P_.append(tube(sp, 0.011, 'orange'))
        # щитки
        for zc in (1.4, -1.42):
            P_.append(arc_shell(0.55, 0.38, math.radians(25), math.radians(165), (sx * 0.92, -0.34, zc)))
            P_.append(tube([(sx * 0.66, 0.05, zc), (sx * 0.8, 0.2, zc)], 0.012, 'metalDark'))
        # сиденья, ремни
        P_ += seat(sx * 0.33, 0.02, -0.15, w=0.46, tilt=0.22, sport=True)
        for dx in (-0.1, 0.1):
            P_.append(box(0.05, 0.75, 0.01, (sx * 0.33 + dx, 0.45, -0.38), r=0, material='orange', rot=(0.25, 0, 0)))
        P_ += rect_lamp(0.1, 0.07, (sx * 0.5, 0.3, -2.2), 'tail', segs=2, depth=0.04, rot=(0, math.pi, 0))
        P_.append(box(0.05, 0.05, 0.03, (sx * 0.36, 0.3, -2.2), r=0.01, material='reverse'))
    T([(-0.56, 1.3, -0.62), (0.56, 1.3, -0.62)], 0.032)
    T([(-0.52, 1.25, 0.3), (0.52, 1.25, 0.3)], 0.03)
    T([(-0.62, 0.0, -0.62), (0.56, 1.3, -0.62)], 0.026, 'metalDark')
    T([(-0.5, 0.35, 1.95), (0.5, 0.35, 1.95)], 0.032, 'metalDark')
    T([(-0.45, -0.1, 2.15), (-0.5, 0.2, 2.2), (0.5, 0.2, 2.2), (0.45, -0.1, 2.15)], 0.03, 'metalDark')
    P_ += lightbar(1.37, 0.28, 1.0, 6)
    for sx in (1, -1):
        P_ += light_pod((sx * 0.3, 1.42, 0.2), 0.06)
    # панель, приборы
    P_.append(box(1.0, 0.2, 0.3, (0, 0.42, 0.68), r=0.05, seg=3, material='interior', rot=(0.3, 0, 0)))
    for gx in (0.24, 0.4):
        P_.append(cyl(0.045, 0.01, (gx, 0.5, 0.55), 'z', 24, 'gauge', rot=(0.5, 0, 0)))
    P_.append(cyl(0.02, 0.35, (0.33, 0.45, 0.7), 'z', 12, 'metalDark', rot=(-0.6, 0, 0)))
    # флаг
    T([(-0.56, 1.3, -0.62), (-0.62, 2.9, -0.82)], 0.007, 'plastic')
    P_.append(plane_uv(0.36, 0.22, (-0.62, 2.8, -1.0), (0, math.pi / 2, 0), 'orangeFlag'))
    # запаска
    sp = wheel(0.4, 0.3, 0.6, 'buggy', 8, 'sand')
    transform(sp, (0, 0, 0), (0, math.pi / 2, 0.3)); transform(sp, (0, 0.64, -0.86)); P_.append(sp)
    wh = wheel(0.42, 0.32, 0.6, 'buggy', 8, 'sand')
    br = brake(0.42, 0.32, 0.6)
    sw = steering_wheel(0.16)
    if pv:
        render_previews('buggy', wh, br, sw, [(0.92, 1.4), (-0.92, 1.4), (0.92, -1.42), (-0.92, -1.42)], -0.55, ((0.33, 0.62, 0.42), -0.6))
    return finish('buggy', P_, wh, br, sw)

# ============================ МАМОНТ (грузовик) ============================
def build_truck(pv=False):
    reset()
    P_ = []
    cz0, cz1 = 1.15, 3.18
    def csec(z, hw, bot, top, front=False):
        return (z, [(0, bot), (hw - 0.1, bot), (hw, bot + 0.08), (hw, 1.15), (hw - 0.01, top - 0.18), (hw - 0.1, top), (hw * 0.5, top + 0.02), (0, top + 0.025)])
    cab = loft([csec(cz1 + 0.02, 1.04, 0.42, 1.92), csec(cz1, 1.1, 0.37, 2.0), csec(cz1 - 0.08, 1.13, 0.35, 2.06), csec(cz0 + 0.06, 1.13, 0.35, 2.06), csec(cz0, 1.1, 0.38, 2.0)],
               'cab', 'paint', creases={5: 0.7, 2: 0.4}, ring_creases={1: 0.6})
    subsurf(cab, 2)
    cskin = dup(cab)
    boolean(cab, box(2.0, 1.5, 1.8, (0, 1.25, 2.15), r=0.02))  # полость кабины
    def cut(outline, axis, a, b):
        pr = prism(outline, a, b, axis)
        P_.append(skin_part(cskin, dup(pr), 'glass', push=-0.012))
        P_.append(skin_part(cskin, prism(grow2d(outline, 0.04), a, b, axis), 'rubber', push=0.003, minus=dup(pr)))
        boolean(cab, pr)
    cut([(-1.0, 1.22), (1.0, 1.22), (0.98, 1.9), (-0.98, 1.9)], 'z', cz1 - 0.5, cz1 + 0.3)
    cut([(cz1 - 0.2, 1.22), (cz0 + 0.95, 1.22), (cz0 + 0.95, 1.88), (cz1 - 0.35, 1.88)], 'x', -1.4, 1.4)
    slabs = []
    for sx in (1, -1):
        slabs += [(0.14, 1.6, 0.008, (sx * 1.13, 1.15, cz0 + 0.86), (0, 0, 0)), (0.14, 1.6, 0.008, (sx * 1.13, 1.15, cz1 - 0.1), (0, 0, 0)), (0.14, 0.008, 0.95, (sx * 1.13, 0.42, (cz0 + cz1) / 2 + 0.38), (0, 0, 0))]
    P_ += gaps(cskin, slabs)
    for sx in (1, -1):
        boolean(cab, cyl(0.14, 0.3, (sx * 0.84, 0.75, cz1 + 0.05), 'z', 40))
    bpy.data.objects.remove(cskin)
    P_.append(cab)
    for sx in (1, -1):
        P_ += headlamp(sx * 0.84, 0.75, cz1 + 0.04, 0.125)
        P_ += rect_lamp(0.16, 0.08, (sx * 0.84, 0.52, cz1 + 0.02), 'amber')
        P_ += mirror(sx * 1.1, 1.55, cz1 - 0.2, sx, arm=0.3, h=0.36, w=0.2)
        P_.append(box(0.36, 0.05, 0.26, (sx * 1.05, 0.25, cz0 + 0.55), r=0.01, material='metalDark'))
        P_.append(box(0.36, 0.05, 0.26, (sx * 1.05, -0.05, cz0 + 0.55), r=0.01, material='metalDark'))
        P_.append(tube([(sx * 1.16, 0.6, cz0 + 0.3), (sx * 1.16, 1.6, cz0 + 0.3)], 0.018, 'chrome'))
        P_ += light_pod((sx * 0.62, 0.12, cz1 + 0.42), 0.07)
        P_ += tow_hook((sx * 0.7, -0.05, cz1 + 0.36))
    # решётка
    P_.append(box(1.4, 0.5, 0.05, (0, 0.85, cz1 + 0.04), r=0.02, material='plastic'))
    for i in range(6):
        P_.append(box(1.32, 0.03, 0.04, (0, 0.65 + i * 0.08, cz1 + 0.07), r=0.008, material='chrome'))
    P_.append(box(2.42, 0.38, 0.34, (0, 0.12, cz1 + 0.22), r=0.06, seg=4, material='metalDark'))
    P_.append(cyl(0.08, 0.5, (0, 0.15, cz1 + 0.42), 'x', 32, 'metalDark', bevel=0.01))
    P_.append(cyl(0.065, 0.44, (0, 0.15, cz1 + 0.42), 'x', 32, 'orange'))
    P_.append(box(0.2, 0.06, 0.2, (0, 1.95, cz1 - 0.05), r=0.02, material='plastic'))
    P_.append(box(2.1, 0.04, 0.25, (0, 2.06, cz1 + 0.05), r=0.015, material='plastic', rot=(-0.2, 0, 0)))
    P_ += lightbar(2.16, cz1 - 0.3, 1.8, 12)
    P_.append(tube([(-1.16, 0.6, cz0 + 0.25), (-1.17, 2.3, cz0 + 0.25)], 0.075, 'plastic'))
    P_.append(box(0.2, 0.2, 0.3, (-1.17, 2.38, cz0 + 0.35), r=0.06, seg=3, material='plastic'))
    P_.append(tube([(1.18, 0.6, cz0 + 0.05), (1.18, 2.45, cz0 + 0.05)], 0.055, 'chrome'))
    P_.append(cyl(0.06, 0.08, (1.18, 2.48, cz0 + 0.05), 'y', 20, 'metalDark', caps=False))
    # салон кабины
    P_.append(box(2.0, 0.28, 0.45, (0, 1.12, cz1 - 0.38), r=0.06, seg=3, material='interior'))
    for gx in (0.35, 0.6):
        P_.append(cyl(0.06, 0.01, (gx, 1.32, cz1 - 0.55), 'z', 32, 'gauge', rot=(0.5, 0, 0)))
    for sx in (1, -1):
        P_ += seat(sx * 0.5, 0.92, cz0 + 0.85, tilt=0.15)
    P_.append(box(2.1, 1.6, 0.05, (0, 1.2, cz0 + 0.06), r=0.01, material='interior'))
    # рама и баки
    for sx in (1, -1):
        P_.append(box(0.16, 0.26, 6.3, (sx * 0.52, -0.15, 0), r=0.02, material='metalDark'))
        P_.append(cyl(0.22, 0.9, (sx * 0.85, 0.05, -0.05), 'z', 32, 'chrome', bevel=0.02))
    for zc in (1.95, -1.75):
        P_.append(cyl(0.07, 1.8, (0, -0.44, zc), 'x', 16, 'metalDark'))
        P_.append(cyl(0.17, 0.24, (0.15, -0.44, zc), 'x', 24, 'metalDark', bevel=0.02))
    # жилой модуль
    bz0, bz1, by0, by1, bw = -3.2, 0.95, 0.45, 2.45, 2.3
    box_body = box(bw, by1 - by0, bz1 - bz0, (0, (by0 + by1) / 2, (bz0 + bz1) / 2), r=0.14, seg=4, material='camper')
    bskin = dup(box_body)
    for sx in (1, -1):
        for (wz, ww) in ((-0.2, 0.9), (-2.2, 0.9)):
            outline = [(wz + ww / 2, 1.35), (wz - ww / 2, 1.35), (wz - ww / 2, 1.95), (wz + ww / 2, 1.95)]
            pr = prism(outline, sx * 1.0, sx * 1.3, 'x')
            P_.append(skin_part(bskin, dup(pr), 'glass', push=-0.008))
            P_.append(skin_part(bskin, prism(grow2d(outline, 0.05), sx * 1.0, sx * 1.3, 'x'), 'rubber', push=0.004, minus=dup(pr)))
            boolean(box_body, pr)
        P_.append(box(0.03, 0.18, 4.0, (sx * (bw / 2 + 0.005), by0 + 0.3, (bz0 + bz1) / 2), r=0.008, material='paint'))
        P_.append(box(0.05, 0.08, 0.04, (sx * 1.16, 0.9, -3.1), r=0.01, material='amber'))
        P_.append(box(0.05, 0.08, 0.04, (sx * 1.16, 0.9, 0.85), r=0.01, material='amber'))
        for zc in (1.95, -1.75):
            P_.append(box(0.5, 0.06, 1.45, (sx * 1.07, 0.32 if zc > 0 else 0.5, zc), r=0.02, material='plastic'))
            P_.append(box(0.48, 0.45, 0.03, (sx * 1.07, 0.1 if zc > 0 else 0.27, zc - 0.73), r=0.01, material='rubber'))
    P_ += gaps(bskin, [(0.74, 1.64, 0.01, (0.4, 1.25, bz0), (0, 0, 0))])
    bpy.data.objects.remove(bskin)
    P_.append(box_body)
    P_.append(box(0.04, 0.04, 0.12, (0.72, 1.2, bz0 - 0.03), r=0.01, material='chrome'))
    for i in range(7):
        P_.append(box(0.36, 0.025, 0.04, (-0.65, 0.6 + i * 0.28, bz0 - 0.06), r=0.005, material='metalDark'))
    for sx in (1, -1):
        P_.append(tube([(-0.65 + sx * 0.18, 0.5, bz0 - 0.06), (-0.65 + sx * 0.18, by1 + 0.3, bz0 - 0.06)], 0.018, 'metalDark'))
        P_ += rect_lamp(0.12, 0.3, (sx * 1.0, 0.55, bz0 - 0.03), 'tail', rot=(0, math.pi, 0))
        P_.append(box(0.12, 0.08, 0.05, (sx * 0.82, 0.48, bz0 - 0.03), r=0.01, material='reverse'))
    P_.append(box(2.3, 0.25, 0.22, (0, 0.18, bz0 - 0.1), r=0.05, seg=3, material='metalDark'))
    # крыша модуля: люк, солнечные панели, маркиза
    P_.append(box(0.8, 0.12, 0.8, (0.4, by1 + 0.06, -0.6), r=0.04, seg=3, material='camper'))
    for i in range(3):
        P_.append(box(0.95, 0.04, 0.7, (-0.5, by1 + 0.05, -1.2 - i * 0.75), r=0.01, material='metalDark'))
        P_.append(box(0.9, 0.01, 0.65, (-0.5, by1 + 0.075, -1.2 - i * 0.75), r=0, material='screen'))
    P_.append(cyl(0.08, 3.6, (1.18, by1 - 0.1, -1.1), 'z', 24, 'metalDark', bevel=0.01))
    # запаска
    sp = wheel(0.56, 0.42, 0.55, 'steel', 8, 'mt')
    transform(sp, (0, 0, 0), (0, -math.pi / 2, 0)); transform(sp, (0.55, 1.5, bz0 - 0.3)); P_.append(sp)
    for sx in (1, -1):
        P_.append(plane_uv(3.4, 0.85, (sx * (bw / 2 + 0.012), 0.95, -1.2), (0, sx * math.pi / 2, 0), 'decal'))
        P_.append(disc_uv(0.2, (sx * (bw / 2 + 0.015), 1.0, 0.45), (0, sx * math.pi / 2, 0), 'number'))
    wh = wheel(0.56, 0.42, 0.55, 'steel', 8, 'mt')
    br = brake(0.56, 0.42, 0.55)
    sw = steering_wheel(0.22)
    if pv:
        render_previews('truck', wh, br, sw, [(1.0, 1.95), (-1.0, 1.95), (1.0, -1.75), (-1.0, -1.75)], -0.44, ((0.5, 1.38, 2.63), -0.9), look=(0, 1.1, 0), dist=10.5)
    return finish('truck', P_, wh, br, sw)

# ============================ МИРАЖ GT ============================
def build_gt(pv=False):
    reset()
    P_ = []
    def g(z, hw, bot, belt, top, tw, cabin=True):
        if cabin:
            up = [(tw, top - 0.1), (tw - 0.08, top), (tw * 0.5, top + 0.02), (0, top + 0.025)]
        else:
            up = [(hw * 0.8, top + 0.02), (hw * 0.55, top + 0.04), (hw * 0.28, top + 0.055), (0, top + 0.06)]
        return (z, [(0, bot), (hw - 0.12, bot), (hw - 0.01, bot + 0.08), (hw + 0.01, bot + 0.26), (hw, belt - 0.08), (hw - 0.06, belt)] + up)
    st = [
        g(2.33, 0.82, -0.12, 0.05, 0.08, 0, False),
        g(2.28, 0.9, -0.18, 0.14, 0.15, 0, False),
        g(2.1, 0.94, -0.2, 0.25, 0.25, 0, False),
        g(1.45, 0.96, -0.2, 0.36, 0.34, 0, False),
        g(0.82, 0.92, -0.2, 0.43, 0.42, 0, False),
        g(0.76, 0.92, -0.2, 0.44, 0.43, 0, False),
        g(-0.02, 0.92, -0.2, 0.45, 0.96, 0.66),
        g(-0.1, 0.92, -0.2, 0.45, 0.98, 0.66),
        g(-0.7, 0.93, -0.2, 0.46, 0.96, 0.64),
        g(-1.35, 0.97, -0.2, 0.46, 0.72, 0.6),
        g(-1.85, 0.95, -0.2, 0.44, 0.5, 0.0, False),
        g(-2.18, 0.92, -0.18, 0.4, 0.43, 0, False),
        g(-2.27, 0.86, -0.1, 0.34, 0.35, 0, False),
        g(-2.3, 0.78, -0.04, 0.28, 0.28, 0, False),
    ]
    body = loft(st, 'Body', 'paint', creases={5: 0.8, 2: 0.4, 7: 0.4}, ring_creases={4: (5, 9, 0.8), 7: (5, 9, 0.6)})
    subsurf(body, 2)
    skin = dup(body)
    for zc in (1.36, -1.36):
        for sx in (1, -1):
            boolean(body, cyl(0.56, 0.6, (sx * 0.95, -0.32, zc), 'x', 64))
            liner = cyl(0.565, 0.34, (sx * 0.78, -0.32, zc), 'x', 48, 'rubber', caps=False)
            boolean(liner, box(1.2, 0.8, 1.4, (sx * 0.78, -0.65, zc), r=0)); P_.append(flat(liner))
    cav = loft([(z, [(0, -0.12), (0.84, -0.12), (0.86, 0.4), (0.6, 0.92), (0, 0.94)]) for z in (0.7, 0.4, -0.9, -1.5)], 'cav', 'plastic')
    boolean(body, cav)
    P_ += windows_and_glass(body, skin,
        [[(0.7, 0.48), (-0.5, 0.48), (-0.45, 0.88), (0.0, 0.9)], [(-0.62, 0.48), (-1.45, 0.48), (-0.8, 0.86)]],
        ([(-0.72, 0.47), (0.72, 0.47), (0.6, 0.95), (-0.6, 0.95)], 'z', -0.1, 1.0),
        ([(-0.58, 0.55), (0.58, 0.55), (0.52, 0.9), (-0.52, 0.9)], 'z', -1.9, -0.9))
    slabs = []
    for sx in (1, -1):
        X = sx * 0.97
        slabs += [(0.14, 0.62, 0.007, (X, 0.15, 0.72), (0, 0, 0)), (0.14, 0.62, 0.007, (X, 0.15, -0.55), (0, 0, 0)), (0.14, 0.007, 1.27, (X, -0.16, 0.08), (0, 0, 0)),
                  (0.25, 0.2, 0.007, (sx * 0.72, 0.38, 1.0), (0, 0, 0)), (0.007, 0.25, 1.2, (sx * 0.7, 0.35, 1.6), (0, 0, 0))]
    slabs.append((1.4, 0.2, 0.007, (0, 0.18, 2.2), (0, 0, 0)))
    slabs.append((1.4, 0.007, 0.4, (0, 0.44, -2.0), (0, 0, 0)))
    P_ += gaps(skin, slabs)
    bpy.data.objects.remove(skin)
    P_.append(body)
    # воздухозаборник капота и крыши
    P_.append(box(0.7, 0.07, 0.5, (0, 0.38, 1.25), r=0.03, seg=3, material='plastic', rot=(-0.14, 0, 0)))
    P_.append(box(0.6, 0.02, 0.06, (0, 0.4, 1.0), r=0.01, material='grille', rot=(-0.14, 0, 0)))
    P_.append(box(0.34, 0.12, 0.42, (0, 1.06, -0.08), r=0.05, seg=3, material='plastic'))
    # фары, люстра рейдовая на капоте
    for sx in (1, -1):
        P_ += rect_lamp(0.42, 0.06, (sx * 0.6, 0.19, 2.2), 'drl', rot=(0, sx * -0.3, 0))
        P_.append(box(0.32, 0.08, 0.05, (sx * 0.6, 0.12, 2.22), r=0.015, material='headEmit', rot=(0, sx * -0.3, 0)))
        P_ += light_pod((sx * 0.38, -0.02, 2.36), 0.075)
        P_ += light_pod((sx * 0.14, 0.47, 1.7), 0.07, rot=(-0.1, 0, 0))
        P_ += mirror(sx * 0.86, 0.5, 0.65, sx, arm=0.1, h=0.11, w=0.2)
        P_.append(box(0.1, 0.1, 1.5, (sx * 0.98, -0.15, 0.0), r=0.03, material='plastic'))
        P_.append(box(0.3, 0.25, 0.02, (sx * 0.8, -0.32, -1.95), r=0.01, material='rubber'))
        P_.append(box(0.06, 0.32, 0.22, (sx * 0.6, 0.6, -2.0), r=0.02, material='metalDark', rot=(0.2, 0, 0)))
        P_.append(box(0.08, 0.03, 0.03, (sx * 0.86, 0.26, 2.12), r=0.008, material='amber'))
        P_.append(box(0.07, 0.05, 0.03, (sx * 0.3, 0.05, -2.29), r=0.01, material='reverse'))
        P_.append(box(0.03, 0.1, 0.18, (sx * 0.95, 0.05, 2.0), r=0.01, material='plastic', rot=(0, 0, sx * 0.4)))
        P_.append(box(0.03, 0.04, 0.12, (sx * 0.93, 0.32, 0.25), r=0.01, material='plastic'))
    P_ += light_pod((0.0, 0.48, 1.72), 0.07, rot=(-0.1, 0, 0))
    P_.append(box(1.6, 0.06, 0.04, (0, 0.3, -2.27), r=0.015, material='tail'))
    P_.append(box(1.72, 0.05, 0.42, (0, 0.82, -2.05), r=0.02, seg=3, material='paint', rot=(0.1, 0, 0)))
    for sx in (1, -1):
        P_.append(box(0.03, 0.2, 0.46, (sx * 0.86, 0.8, -2.05), r=0.01, material='paint'))
    P_.append(box(1.9, 0.05, 0.32, (0, -0.2, 2.3), r=0.02, material='plastic'))
    P_.append(box(1.0, 0.16, 0.05, (0, 0.0, 2.31), r=0.02, material='plastic'))
    for i in range(6):
        P_.append(box(0.94, 0.012, 0.03, (0, -0.06 + i * 0.025, 2.33), r=0, material='grille'))
    for i in range(5):
        P_.append(box(0.025, 0.14, 0.32, (-0.5 + i * 0.25, -0.15, -2.15), r=0.005, material='plastic'))
    for x in (0.35, 0.5):
        P_.append(cyl(0.05, 0.18, (x, -0.08, -2.22), 'z', 24, 'chrome', caps=False))
    for sx in (1, -1):
        P_.append(box(0.05, 0.02, 0.14, (sx * 0.5, -0.12, 2.38), r=0.005, material='caliper'))
        P_.append(plane_uv(1.4, 0.42, (sx * 0.935, 0.12, -0.05), (0, sx * math.pi / 2, 0), 'decal'))
        P_.append(disc_uv(0.15, (sx * 0.94, 0.15, 0.3), (0, sx * math.pi / 2, 0), 'number'))
    # салон
    P_.append(box(1.6, 0.16, 0.42, (0, 0.48, 0.58), r=0.06, seg=3, material='interior'))
    for gx in (0.3, 0.46):
        P_.append(cyl(0.045, 0.01, (gx, 0.56, 0.4), 'z', 24, 'gauge', rot=(0.4, 0, 0)))
    for sx in (1, -1):
        P_ += seat(sx * 0.38, 0.06, -0.4, w=0.46, tilt=0.22, sport=True)
        P_.append(box(0.05, 0.42, 3.1, (sx * 0.84, 0.2, -0.3), r=0.01, material='interior'))
        P_.append(tube([(sx * 0.6, -0.1, -1.0), (sx * 0.6, 0.88, -0.75), (sx * 0.62, 0.9, 0.0), (sx * 0.84, 0.42, 0.62)], 0.022, 'metalDark'))
    P_.append(tube([(-0.6, 0.88, -0.75), (0.6, 0.88, -0.75)], 0.022, 'metalDark'))
    P_.append(box(0.26, 0.24, 0.9, (0, 0.05, 0.0), r=0.04, material='interior'))
    wh = wheel(0.38, 0.3, 0.66, 'gt', 5, 'road')
    br = brake(0.38, 0.3, 0.66)
    sw = steering_wheel(0.17)
    if pv:
        render_previews('gt', wh, br, sw, [(0.86, 1.36), (-0.86, 1.36), (0.86, -1.36), (-0.86, -1.36)], -0.32, ((0.38, 0.58, 0.42), -0.5), look=(0, 0.35, 0))
    return finish('gt', P_, wh, br, sw)

BUILD = {'raid': build_raid, 'buggy': build_buggy, 'truck': build_truck, 'gt': build_gt}



# ============================ САЙГАК ТРОФИ (пикап) ============================
def build_trophy(pv=False):
    reset()
    P_ = []
    def s(z, hw, bot, belt, top, tw, cabin=True):
        if cabin:
            up = [(tw, top - 0.1), (tw - 0.07, top), (tw * 0.5, top + 0.015), (0, top + 0.02)]
        else:
            up = [(hw * 0.84, top + 0.015), (hw * 0.6, top + 0.03), (hw * 0.3, top + 0.04), (0, top + 0.045)]
        return (z, [(0, bot), (hw - 0.14, bot), (hw - 0.02, bot + 0.07), (hw, bot + 0.3), (hw + 0.005, belt - 0.12), (hw - 0.03, belt)] + up)
    st = [
        s(2.88, 0.86, 0.12, 0.5, 0.5, 0, False), s(2.82, 0.94, 0.05, 0.6, 0.6, 0, False), s(2.6, 1.0, 0.0, 0.7, 0.7, 0, False),
        s(1.75, 1.02, 0.0, 0.8, 0.8, 0, False), s(1.05, 1.0, 0.0, 0.86, 0.86, 0, False), s(1.0, 1.0, 0.0, 0.87, 0.87, 0, False),
        s(0.38, 1.0, 0.0, 0.87, 1.45, 0.86), s(0.32, 1.0, 0.0, 0.87, 1.47, 0.86), s(-0.55, 1.0, 0.0, 0.87, 1.47, 0.86),
        s(-0.68, 1.0, 0.0, 0.87, 1.43, 0.84), s(-0.72, 0.99, 0.02, 0.86, 1.36, 0.8),
    ]
    body = loft(st, 'Body', 'paint', creases={5: 0.8, 7: 0.5, 2: 0.3}, ring_creases={5: (5, 9, 0.9), 7: (5, 9, 0.9), 9: (5, 9, 0.7)})
    subsurf(body, 2)
    skin = dup(body)
    for zc in (1.6,):
        for sx in (1, -1):
            boolean(body, cyl(0.68, 0.6, (sx * 1.0, -0.15, zc), 'x', 64))
    cav = loft([(z, [(0, 0.05), (0.92, 0.05), (0.94, 0.8), (0.82, 1.4), (0, 1.42)]) for z in (0.9, 0.5, -0.4, -0.62)], 'cav', 'plastic')
    boolean(body, cav)
    P_ += windows_and_glass(body, skin,
        [[(0.85, 0.92), (-0.62, 0.92), (-0.62, 1.38), (0.4, 1.38)]],
        ([(-0.82, 0.92), (0.82, 0.92), (0.8, 1.41), (-0.8, 1.41)], 'z', 0.2, 1.3),
        ([(-0.72, 0.95), (0.72, 0.95), (0.7, 1.32), (-0.7, 1.32)], 'z', -1.2, -0.5))
    slabs = []
    for sx in (1, -1):
        slabs += [(0.14, 0.85, 0.007, (sx * 1.02, 0.45, 0.9), (0, 0, 0)), (0.14, 0.85, 0.007, (sx * 1.02, 0.45, -0.62), (0, 0, 0)), (0.14, 0.007, 1.5, (sx * 1.02, 0.06, 0.14), (0, 0, 0))]
    slabs.append((1.7, 0.2, 0.007, (0, 0.78, 2.6), (0, 0, 0)))
    P_ += gaps(skin, slabs)
    for sx in (1, -1):
        boolean(body, cyl(0.1, 0.25, (sx * 0.72, 0.52, 2.86), 'z', 40))
    bpy.data.objects.remove(skin)
    P_.append(body)
    # кузов-платформа: борта, пол, каркас, запаски
    P_.append(box(1.96, 0.06, 2.0, (0, 0.28, -1.8), r=0.02, material='metalDark'))
    for sx in (1, -1):
        P_.append(box(0.08, 0.55, 2.0, (sx * 0.96, 0.55, -1.8), r=0.03, seg=3, material='paint'))
        P_.append(box(0.34, 0.08, 1.4, (sx * 1.0, 0.18, -1.6), r=0.03, seg=3, material='plastic'))
        # огромные расширители
        P_.append(arc_shell(0.78, 0.4, math.radians(10), math.radians(170), (sx * 1.02, -0.15, 1.6), 'plastic', thick=0.03))
        P_.append(arc_shell(0.78, 0.4, math.radians(10), math.radians(170), (sx * 1.02, -0.15, -1.6), 'plastic', thick=0.03))
        P_.append(tube([(sx * 0.82, 1.44, -0.62), (sx * 0.8, 1.0, -2.6)], 0.035, 'metalDark'))
        P_.append(tube([(sx * 0.6, 0.3, -2.75), (sx * 0.8, 1.0, -2.6)], 0.035, 'metalDark'))
        P_ += headlamp(sx * 0.72, 0.52, 2.85, 0.095)
        P_ += rect_lamp(0.08, 0.5, (sx * 0.98, 0.55, -2.82), 'tail', segs=4, axis='x', depth=0.05)
        P_ += mirror(sx * 0.98, 0.96, 0.82, sx)
        # амортизаторы-«биподы» в кузове
        for dz in (-0.12, 0.12):
            P_.append(cyl(0.05, 0.75, (sx * 0.5, 0.65, -1.45 + dz), 'y', 16, 'chrome', rot=(0, 0, sx * 0.35)))
    P_.append(box(1.96, 0.55, 0.08, (0, 0.55, -2.8), r=0.03, seg=3, material='paint'))
    P_.append(tube([(-0.82, 1.44, -0.62), (0.82, 1.44, -0.62)], 0.035, 'metalDark'))
    P_.append(tube([(-0.8, 1.0, -2.6), (0.8, 1.0, -2.6)], 0.035, 'metalDark'))
    for i, z in enumerate((-1.25, -2.15)):
        sp = wheel(0.47, 0.36, 0.6, 'beadlock', 8, 'sand'); transform(sp, (0, 0, 0), (0, 0, math.pi / 2)); transform(sp, (0, 0.55, z)); P_.append(sp)
    # перед: решётка, бампер-труба, люстра
    P_.append(box(1.1, 0.3, 0.06, (0, 0.45, 2.84), r=0.02, material='plastic'))
    for i in range(4):
        P_.append(box(1.02, 0.025, 0.04, (0, 0.34 + i * 0.075, 2.87), r=0.008, material='chrome' if i == 1 else 'plastic'))
    P_.append(tube([(-0.85, 0.0, 2.92), (-0.6, 0.05, 3.05), (0.6, 0.05, 3.05), (0.85, 0.0, 2.92)], 0.045, 'metalDark', smooth_curve=True))
    P_.append(box(1.4, 0.06, 0.8, (0, -0.06, 2.45), r=0.02, material='metalDark', rot=(-0.2, 0, 0)))
    P_ += lightbar(1.58, 0.42, 1.6, 10)
    for sx in (1, -1):
        P_ += light_pod((sx * 0.3, 0.12, 3.06), 0.07)
    # салон
    P_.append(box(1.8, 0.2, 0.42, (0, 0.92, 0.72), r=0.06, seg=3, material='interior'))
    for sx in (1, -1):
        P_ += seat(sx * 0.45, 0.4, -0.1, sport=True)
    P_.append(box(1.9, 0.04, 1.5, (0, 0.04, 0.1), r=0.01, material='interior'))
    for sx in (1, -1):
        P_.append(plane_uv(1.4, 0.4, (sx * 1.012, 0.5, 0.15), (0, sx * math.pi / 2, 0), 'decal'))
        P_.append(disc_uv(0.16, (sx * 1.015, 0.55, 0.65), (0, sx * math.pi / 2, 0), 'number'))
    wh = wheel(0.47, 0.36, 0.6, 'beadlock', 8, 'sand')
    br = brake(0.47, 0.36, 0.6)
    sw = steering_wheel(0.18)
    if pv:
        render_previews('trophy', wh, br, sw, [(0.98, 1.6), (-0.98, 1.6), (0.98, -1.6), (-0.98, -1.6)], -0.4, ((0.45, 1.05, 0.55), -0.45), look=(0, 0.7, 0))
    return finish('trophy', P_, wh, br, sw)

# ============================ ИСКРА R5 (хэтчбек) ============================
def build_hatch(pv=False):
    reset()
    P_ = []
    def s(z, hw, bot, belt, top, tw, cabin=True):
        if cabin:
            up = [(tw, top - 0.09), (tw - 0.07, top), (tw * 0.5, top + 0.015), (0, top + 0.02)]
        else:
            up = [(hw * 0.82, top + 0.02), (hw * 0.58, top + 0.035), (hw * 0.3, top + 0.045), (0, top + 0.05)]
        return (z, [(0, bot), (hw - 0.12, bot), (hw - 0.01, bot + 0.07), (hw + 0.01, bot + 0.24), (hw, belt - 0.1), (hw - 0.05, belt)] + up)
    st = [
        s(1.98, 0.8, -0.1, 0.16, 0.18, 0, False), s(1.92, 0.86, -0.15, 0.24, 0.25, 0, False), s(1.7, 0.9, -0.17, 0.36, 0.35, 0, False),
        s(1.1, 0.9, -0.17, 0.45, 0.45, 0, False), s(0.68, 0.88, -0.17, 0.5, 0.5, 0, False), s(0.62, 0.88, -0.17, 0.5, 0.51, 0, False),
        s(-0.08, 0.88, -0.17, 0.52, 1.06, 0.7), s(-0.14, 0.88, -0.17, 0.52, 1.08, 0.7), s(-1.3, 0.88, -0.17, 0.54, 1.06, 0.69),
        s(-1.72, 0.87, -0.16, 0.54, 1.0, 0.66), s(-1.9, 0.85, -0.12, 0.52, 0.86, 0.62), s(-1.96, 0.8, -0.06, 0.48, 0.72, 0.58),
    ]
    body = loft(st, 'Body', 'paint', creases={5: 0.8, 2: 0.4, 7: 0.5}, ring_creases={4: (5, 9, 0.8), 7: (5, 9, 0.7), 10: (5, 9, 0.5)})
    subsurf(body, 2)
    skin = dup(body)
    for zc in (1.25, -1.25):
        for sx in (1, -1):
            boolean(body, cyl(0.5, 0.55, (sx * 0.9, -0.2, zc), 'x', 64))
            liner = cyl(0.505, 0.3, (sx * 0.74, -0.2, zc), 'x', 48, 'rubber', caps=False)
            boolean(liner, box(1.2, 0.8, 1.2, (sx * 0.74, -0.5, zc), r=0)); P_.append(flat(liner))
            fl = skin_part(skin, cyl(0.6, 0.6, (sx * 0.9, -0.2, zc), 'x', 64), 'paint', minus=cyl(0.5, 0.8, (sx * 0.9, -0.2, zc), 'x', 64))
            solidify(fl, 0.03, 1); inflate(fl, 0.02); P_.append(smooth(fl, 40))
    cav = loft([(z, [(0, -0.1), (0.8, -0.1), (0.82, 0.5), (0.64, 1.0), (0, 1.02)]) for z in (0.55, 0.3, -1.4, -1.8)], 'cav', 'plastic')
    boolean(body, cav)
    P_ += windows_and_glass(body, skin,
        [[(0.58, 0.56), (-0.45, 0.56), (-0.45, 0.98), (-0.02, 1.0)], [(-0.55, 0.57), (-1.25, 0.57), (-1.25, 0.98), (-0.55, 0.99)], [(-1.35, 0.58), (-1.72, 0.58), (-1.62, 0.92), (-1.35, 0.97)]],
        ([(-0.7, 0.55), (0.7, 0.55), (0.62, 1.03), (-0.62, 1.03)], 'z', -0.2, 0.9),
        ([(-0.6, 0.6), (0.6, 0.6), (0.56, 0.93), (-0.56, 0.93)], 'z', -2.3, -1.6))
    slabs = []
    for sx in (1, -1):
        slabs += [(0.14, 0.7, 0.007, (sx * 0.9, 0.2, 0.6), (0, 0, 0)), (0.14, 0.7, 0.007, (sx * 0.9, 0.2, -0.5), (0, 0, 0)), (0.14, 0.7, 0.007, (sx * 0.9, 0.22, -1.3), (0, 0, 0))]
    slabs.append((1.5, 0.007, 0.3, (0, 0.5, 0.62), (0, 0, 0)))
    slabs.append((1.4, 0.007, 0.3, (0, 0.58, -1.88), (0, 0, 0)))
    P_ += gaps(skin, slabs)
    bpy.data.objects.remove(skin)
    P_.append(body)
    for sx in (1, -1):
        P_ += rect_lamp(0.36, 0.1, (sx * 0.58, 0.22, 1.96), 'drl', rot=(0, sx * -0.25, 0))
        P_.append(box(0.24, 0.07, 0.04, (sx * 0.58, 0.16, 1.97), r=0.015, material='headEmit', rot=(0, sx * -0.25, 0)))
        P_ += rect_lamp(0.08, 0.22, (sx * 0.84, 0.7, -1.88), 'tail', segs=2, axis='x', depth=0.04)
        P_ += mirror(sx * 0.86, 0.58, 0.5, sx, arm=0.08, h=0.12, w=0.18)
        P_.append(box(0.08, 0.1, 1.6, (sx * 0.92, -0.15, 0.0), r=0.03, material='plastic'))
        P_.append(box(0.28, 0.22, 0.02, (sx * 0.76, -0.28, -1.82), r=0.01, material='rubber'))
        P_.append(box(0.28, 0.22, 0.02, (sx * 0.76, -0.28, 0.72), r=0.01, material='rubber'))
        P_.append(plane_uv(1.4, 0.4, (sx * 0.905, 0.15, -0.35), (0, sx * math.pi / 2, 0), 'decal'))
        P_.append(disc_uv(0.13, (sx * 0.91, 0.24, 0.15), (0, sx * math.pi / 2, 0), 'number'))
    P_.append(box(1.3, 0.04, 0.32, (0, 1.12, -1.78), r=0.015, material='paint', rot=(0.25, 0, 0)))
    P_.append(box(1.5, 0.22, 0.05, (0, -0.02, 1.98), r=0.02, material='plastic'))
    for i in range(5):
        P_.append(box(1.36, 0.012, 0.03, (0, -0.1 + i * 0.04, 2.0), r=0, material='grille'))
    P_.append(box(1.6, 0.04, 0.3, (0, -0.18, 1.92), r=0.015, material='plastic'))
    for sx in (-1, 0, 1):
        P_ += light_pod((sx * 0.28, 0.12, 2.04), 0.075)
    P_.append(box(0.36, 0.1, 0.34, (0, 1.12, -0.25), r=0.04, material='plastic'))
    P_.append(cyl(0.045, 0.14, (0.32, -0.08, -1.98), 'z', 20, 'chrome', caps=False))
    P_.append(box(1.6, 0.15, 0.4, (0, 0.5, 0.48), r=0.05, material='interior'))
    for sx in (1, -1):
        P_ += seat(sx * 0.36, 0.0, -0.4, w=0.44, tilt=0.22, sport=True)
        P_.append(tube([(sx * 0.58, -0.1, -1.0), (sx * 0.58, 0.95, -0.75), (sx * 0.6, 0.97, 0.0), (sx * 0.8, 0.5, 0.5)], 0.02, 'metalDark'))
    wh = wheel(0.36, 0.26, 0.64, 'gt', 5, 'at')
    br = brake(0.36, 0.26, 0.64)
    sw = steering_wheel(0.17)
    if pv:
        render_previews('hatch', wh, br, sw, [(0.8, 1.25), (-0.8, 1.25), (0.8, -1.25), (-0.8, -1.25)], -0.33, ((0.36, 0.6, 0.4), -0.5), look=(0, 0.4, 0), dist=6.5)
    return finish('hatch', P_, wh, br, sw)

# ============================ ГОЛИАФ (монстр-трак) ============================
def build_monster(pv=False):
    reset()
    P_ = []
    # кузов пикапа на высоте
    Y = 0.75
    def s(z, hw, bot, belt, top, tw, cabin=True):
        if cabin:
            up = [(tw, top - 0.1), (tw - 0.07, top), (tw * 0.5, top + 0.015), (0, top + 0.02)]
        else:
            up = [(hw * 0.84, top + 0.015), (hw * 0.6, top + 0.03), (hw * 0.3, top + 0.04), (0, top + 0.045)]
        return (z, [(0, bot + Y), (hw - 0.14, bot + Y), (hw - 0.02, bot + Y + 0.07), (hw, bot + Y + 0.3), (hw + 0.005, belt + Y - 0.12), (hw - 0.03, belt + Y)] + [(a, b + Y) for (a, b) in up])
    st = [
        s(2.6, 0.84, 0.12, 0.5, 0.5, 0, False), s(2.54, 0.92, 0.05, 0.6, 0.6, 0, False), s(2.3, 1.0, 0.0, 0.7, 0.7, 0, False),
        s(1.0, 1.02, 0.0, 0.82, 0.82, 0, False), s(0.95, 1.02, 0.0, 0.83, 0.83, 0, False),
        s(0.3, 1.0, 0.0, 0.84, 1.42, 0.86), s(0.24, 1.0, 0.0, 0.84, 1.44, 0.86), s(-0.6, 1.0, 0.0, 0.84, 1.44, 0.86),
        s(-0.72, 0.99, 0.0, 0.84, 1.38, 0.82), s(-0.76, 0.98, 0.02, 0.83, 1.3, 0.78),
    ]
    body = loft(st, 'Body', 'paint', creases={5: 0.8, 7: 0.5}, ring_creases={4: (5, 9, 0.9), 6: (5, 9, 0.9)})
    subsurf(body, 2)
    skin = dup(body)
    cav = loft([(z, [(0, Y + 0.05), (0.92, Y + 0.05), (0.94, Y + 0.8), (0.82, Y + 1.38), (0, Y + 1.4)]) for z in (0.85, 0.5, -0.4, -0.66)], 'cav', 'plastic')
    boolean(body, cav)
    P_ += windows_and_glass(body, skin,
        [[(0.8, Y + 0.9), (-0.66, Y + 0.9), (-0.66, Y + 1.36), (0.34, Y + 1.36)]],
        ([(-0.82, Y + 0.9), (0.82, Y + 0.9), (0.8, Y + 1.38), (-0.8, Y + 1.38)], 'z', 0.1, 1.2),
        ([(-0.72, Y + 0.92), (0.72, Y + 0.92), (0.7, Y + 1.3), (-0.7, Y + 1.3)], 'z', -1.3, -0.5))
    P_ += gaps(skin, [(0.14, 0.8, 0.007, (sx * 1.02, Y + 0.42, z), (0, 0, 0)) for sx in (1, -1) for z in (0.85, -0.66)])
    for sx in (1, -1):
        boolean(body, cyl(0.1, 0.25, (sx * 0.7, Y + 0.5, 2.58), 'z', 40))
    bpy.data.objects.remove(skin)
    P_.append(body)
    # кузов-платформа
    P_.append(box(1.96, 0.06, 1.9, (0, Y + 0.28, -1.75), r=0.02, material='metalDark'))
    for sx in (1, -1):
        P_.append(box(0.08, 0.55, 1.9, (sx * 0.96, Y + 0.55, -1.75), r=0.03, seg=3, material='paint'))
        P_ += headlamp(sx * 0.7, Y + 0.5, 2.57, 0.095)
        P_ += rect_lamp(0.08, 0.4, (sx * 0.98, Y + 0.55, -2.72), 'tail', segs=3, axis='x', depth=0.05)
        P_ += mirror(sx * 0.98, Y + 0.95, 0.75, sx)
        # рама, рычаги, амортизаторы
        P_.append(box(0.14, 0.2, 4.6, (sx * 0.55, 0.55, 0), r=0.02, material='caliper'))
        for zc in (1.55, -1.55):
            P_.append(tube([(sx * 0.55, 0.5, zc - 0.45), (sx * 0.95, 0.0, zc)], 0.045, 'chrome'))
            P_.append(tube([(sx * 0.55, 0.5, zc + 0.45), (sx * 0.95, 0.0, zc)], 0.045, 'chrome'))
            for dz in (-0.18, 0.0, 0.18):
                P_.append(cyl(0.06, 0.95, (sx * 0.78, 0.55, zc + dz), 'y', 16, 'orange', rot=(0, 0, sx * 0.4)))
                P_.append(cyl(0.035, 0.5, (sx * 0.86, 0.3, zc + dz), 'y', 12, 'chrome', rot=(0, 0, sx * 0.4)))
    P_.append(box(1.96, 0.55, 0.08, (0, Y + 0.55, -2.7), r=0.03, seg=3, material='paint'))
    for zc in (1.55, -1.55):
        P_.append(cyl(0.11, 2.2, (0, 0.0, zc), 'x', 20, 'metalDark'))
        P_.append(cyl(0.25, 0.3, (0.2, 0.0, zc), 'x', 24, 'metalDark', bevel=0.03))
    P_.append(box(1.1, 0.3, 0.06, (0, Y + 0.45, 2.58), r=0.02, material='plastic'))
    for i in range(4):
        P_.append(box(1.02, 0.025, 0.04, (0, Y + 0.34 + i * 0.075, 2.61), r=0.008, material='chrome'))
    P_.append(box(2.0, 0.22, 0.25, (0, Y + 0.05, 2.62), r=0.05, material='metalDark'))
    P_ += lightbar(Y + 1.58, 0.36, 1.6, 10)
    P_.append(cyl(0.09, 0.8, (0.55, Y + 1.4, -0.45), 'y', 20, 'chrome'))
    P_.append(cyl(0.09, 0.8, (-0.55, Y + 1.4, -0.45), 'y', 20, 'chrome'))
    P_.append(box(0.7, 0.32, 0.6, (0, Y + 0.95, 1.6), r=0.06, seg=3, material='chrome'))
    for i in range(6):
        P_.append(box(0.62, 0.02, 0.5, (0, Y + 1.12 + i * 0.02, 1.6), r=0, material='metalDark'))
    P_.append(box(1.8, 0.2, 0.42, (0, Y + 0.92, 0.66), r=0.06, seg=3, material='interior'))
    for sx in (1, -1):
        P_ += seat(sx * 0.45, Y + 0.4, -0.15, sport=True)
        P_.append(plane_uv(1.3, 0.4, (sx * 1.012, Y + 0.5, 0.1), (0, sx * math.pi / 2, 0), 'decal'))
        P_.append(disc_uv(0.16, (sx * 1.015, Y + 0.55, 0.6), (0, sx * math.pi / 2, 0), 'number'))
    wh = wheel(0.86, 0.68, 0.45, 'beadlock', 8, 'mt')
    br = brake(0.86, 0.68, 0.45)
    sw = steering_wheel(0.18)
    if pv:
        render_previews('monster', wh, br, sw, [(1.25, 1.55), (-1.25, 1.55), (1.25, -1.55), (-1.25, -1.55)], -0.8, ((0.4, 1.8, 0.5), -0.45), look=(0, 1.0, 0), dist=10)
    return finish('monster', P_, wh, br, sw)

# ============================ ТАЙГА 6×6 ============================
def build_hauler(pv=False):
    reset()
    P_ = []
    cz0, cz1 = 1.9, 3.75
    def c(z, hw, bot, top):
        return (z, [(0, bot), (hw - 0.1, bot), (hw, bot + 0.08), (hw, 1.6), (hw - 0.01, top - 0.2), (hw - 0.12, top), (hw * 0.5, top + 0.03), (0, top + 0.035)])
    cab = loft([c(cz1 + 0.02, 1.1, 0.8, 2.3), c(cz1, 1.16, 0.72, 2.42), c(cz1 - 0.1, 1.2, 0.7, 2.5), c(cz0 + 0.08, 1.2, 0.7, 2.5), c(cz0, 1.16, 0.74, 2.42)],
               'cab', 'paint', creases={5: 0.7, 2: 0.4}, ring_creases={1: 0.6})
    subsurf(cab, 2)
    cskin = dup(cab)
    boolean(cab, box(2.1, 1.5, 1.6, (0, 1.65, 2.85), r=0.02))
    def cut(outline, axis, a, b):
        pr = prism(outline, a, b, axis)
        P_.append(skin_part(cskin, dup(pr), 'glass', push=-0.012))
        P_.append(skin_part(cskin, prism(grow2d(outline, 0.04), a, b, axis), 'rubber', push=0.003, minus=dup(pr)))
        boolean(cab, pr)
    cut([(-1.02, 1.65), (1.02, 1.65), (1.0, 2.32), (-1.0, 2.32)], 'z', cz1 - 0.5, cz1 + 0.3)
    cut([(cz1 - 0.2, 1.65), (cz0 + 0.8, 1.65), (cz0 + 0.8, 2.3), (cz1 - 0.3, 2.3)], 'x', -1.5, 1.5)
    P_ += gaps(cskin, [(0.14, 1.6, 0.008, (sx * 1.2, 1.5, z), (0, 0, 0)) for sx in (1, -1) for z in (cz0 + 0.7, cz1 - 0.08)])
    for sx in (1, -1):
        boolean(cab, cyl(0.15, 0.3, (sx * 0.85, 1.15, cz1 + 0.05), 'z', 40))
    bpy.data.objects.remove(cskin)
    P_.append(cab)
    for sx in (1, -1):
        P_ += headlamp(sx * 0.85, 1.15, cz1 + 0.04, 0.13)
        P_ += rect_lamp(0.16, 0.08, (sx * 0.85, 0.92, cz1 + 0.02), 'amber')
        P_ += mirror(sx * 1.16, 2.0, cz1 - 0.15, sx, arm=0.32, h=0.4, w=0.22)
        P_.append(box(0.4, 0.05, 0.3, (sx * 1.1, 0.55, cz0 + 0.45), r=0.01, material='metalDark'))
        P_.append(box(0.4, 0.05, 0.3, (sx * 1.1, 0.2, cz0 + 0.45), r=0.01, material='metalDark'))
        P_.append(box(0.16, 0.32, 7.6, (sx * 0.55, 0.15, 0.2), r=0.02, material='metalDark'))
        P_.append(cyl(0.28, 1.0, (sx * 0.9, 0.35, 1.0), 'z', 32, 'metalDark', bevel=0.02))
        for zc in (2.55, -0.9, -2.4):
            P_.append(box(0.56, 0.06, 1.4, (sx * 1.1, 0.72, zc), r=0.02, material='plastic'))
        P_ += rect_lamp(0.12, 0.3, (sx * 1.05, 0.55, -3.82), 'tail', rot=(0, math.pi, 0))
    P_.append(box(1.5, 0.6, 0.05, (0, 1.2, cz1 + 0.06), r=0.02, material='plastic'))
    for i in range(6):
        P_.append(box(1.42, 0.03, 0.04, (0, 0.98 + i * 0.09, cz1 + 0.09), r=0.008, material='chrome'))
    P_.append(box(2.5, 0.4, 0.36, (0, 0.5, cz1 + 0.22), r=0.06, material='metalDark'))
    P_.append(cyl(0.09, 0.55, (0, 0.52, cz1 + 0.44), 'x', 32, 'metalDark', bevel=0.01))
    P_.append(cyl(0.075, 0.48, (0, 0.52, cz1 + 0.44), 'x', 32, 'orange'))
    P_ += lightbar(2.6, cz1 - 0.3, 1.9, 12)
    P_.append(tube([(-1.22, 0.9, cz0 + 0.2), (-1.22, 2.95, cz0 + 0.2)], 0.07, 'chrome'))
    P_.append(tube([(1.22, 0.9, cz0 + 0.2), (1.22, 2.7, cz0 + 0.2)], 0.08, 'plastic'))
    # платформа с брёвнами и стойками
    P_.append(box(2.4, 0.18, 5.4, (0, 0.78, -1.05), r=0.03, material='metalDark'))
    for z in (-0.2, -1.4, -2.6, -3.6):
        for sx in (1, -1):
            P_.append(box(0.12, 1.5, 0.12, (sx * 1.12, 1.6, z), r=0.02, material='orange'))
    for row, (yy, n) in enumerate(((1.15, 5), (1.55, 4), (1.93, 3))):
        for k in range(n):
            x = (k - (n - 1) / 2) * 0.42
            P_.append(cyl(0.2, 4.8, (x, yy, -1.6), 'z', 16, 'grille' if False else 'seat', bevel=0.02))
    P_.append(box(2.3, 0.25, 0.22, (0, 0.5, -3.85), r=0.04, material='metalDark'))
    # кран-манипулятор за кабиной
    P_.append(cyl(0.22, 0.6, (0.0, 1.2, 1.4), 'y', 24, 'orange'))
    P_.append(box(0.3, 0.3, 2.4, (0.0, 1.9, 0.6), r=0.05, material='orange', rot=(-0.5, 0, 0)))
    P_.append(box(0.24, 0.24, 1.6, (0.0, 2.3, -0.7), r=0.04, material='orange', rot=(0.35, 0, 0)))
    P_.append(box(1.9, 0.3, 0.42, (0, 1.42, cz1 - 0.38), r=0.06, material='interior'))
    for sx in (1, -1):
        P_ += seat(sx * 0.52, 1.22, cz0 + 0.95, tilt=0.15)
        P_.append(plane_uv(1.7, 0.55, (sx * 1.212, 1.35, cz0 + 0.95), (0, sx * math.pi / 2, 0), 'decal'))
    wh = wheel(0.62, 0.5, 0.52, 'steel', 8, 'mt')
    br = brake(0.62, 0.5, 0.52)
    sw = steering_wheel(0.23)
    if pv:
        render_previews('hauler', wh, br, sw, [(1.08, 2.55), (-1.08, 2.55), (1.08, -0.9), (-1.08, -0.9), (1.08, -2.4), (-1.08, -2.4)], -0.45, ((0.55, 1.75, 3.2), -0.9), look=(0, 1.2, 0), dist=13)
    return finish('hauler', P_, wh, br, sw)

BUILD.update({'trophy': build_trophy, 'hatch': build_hatch, 'monster': build_monster, 'hauler': build_hauler})


# ============================ СУПЕРКАРЫ ============================
def _sc_section(z, hw, bot, belt, top, tw, cabin=True):
    if cabin:
        up = [(tw, top - 0.09), (tw - 0.1, top - 0.005), (tw * 0.5, top + 0.015), (0, top + 0.02)]
    else:
        up = [(hw * 0.82, top + 0.015), (hw * 0.6, top + 0.035), (hw * 0.3, top + 0.05), (0, top + 0.055)]
    return (z, [(0, bot), (hw - 0.14, bot), (hw - 0.02, bot + 0.07), (hw + 0.012, bot + 0.22), (hw, belt - 0.07), (hw - 0.07, belt)] + up)

def _supercar(name, st, wheels, R, W, cav_z, side_win, front_win, rear_win, extras, steer_pose, spokes=10, pv=False, look=(0, 0.3, 0)):
    reset()
    P_ = []
    body = loft(st, 'Body', 'paint', creases={5: 0.8, 2: 0.4, 7: 0.4}, ring_creases={4: (5, 9, 0.8)})
    subsurf(body, 2)
    skin = dup(body)
    for (wx, wz) in wheels:
        sx = 1 if wx > 0 else -1
        boolean(body, cyl(R + 0.17, 0.62, (sx * (abs(wx) + 0.09), -0.3, wz), 'x', 64))
        P_.append(arc_shell(R + 0.16, 0.34, -0.15, math.pi + 0.15, (sx * (abs(wx) - 0.08), -0.3, wz), 'rubber', 32, 0.015))
    top = max(sec[1][-1][1] for sec in st)
    cav = loft([(z, [(0, -0.12), (0.8, -0.12), (0.82, 0.34), (0.55, top - 0.13), (0, top - 0.12)]) for z in cav_z], 'cav', 'plastic')
    boolean(body, cav)
    sides = []
    for w in side_win:
        sides += [(w, 'x', 0.6, 1.4), (w, 'x', -1.4, -0.6)]
    P_ += windows_and_glass(body, skin, [], front_win, rear_win, sides)
    bpy.data.objects.remove(skin)
    P_.append(body)
    P_ += extras()
    wh = wheel(R, W, 0.78, 'gt', spokes, 'road')
    br = brake(R, W, 0.78)
    sw = steering_wheel(0.16)
    if pv:
        render_previews(name, wh, br, sw, wheels, -0.3, steer_pose, look=look)
    return finish(name, P_, wh, br, sw)

def _common_details(P_, nose_z, tail_z, hw, lamp_y, tail_y, exhaust):
    for sx in (1, -1):
        P_ += rect_lamp(0.38, 0.045, (sx * (hw - 0.3), lamp_y, nose_z - 0.06), 'drl', rot=(0, sx * -0.45, 0))
        P_.append(box(0.3, 0.05, 0.04, (sx * (hw - 0.3), lamp_y - 0.06, nose_z - 0.05), r=0.012, material='headEmit', rot=(0, sx * -0.45, 0)))
        P_ += mirror(sx * (hw - 0.08), 0.48, 0.45, sx, arm=0.12, h=0.09, w=0.18)
        P_.append(box(0.07, 0.05, 0.03, (sx * (hw - 0.35), tail_y - 0.1, tail_z + 0.01), r=0.01, material='reverse'))
        P_.append(box(0.05, 0.02, 0.14, (sx * 0.5, -0.12, nose_z + 0.04), r=0.005, material='caliper'))
        P_.append(plane_uv(1.2, 0.36, (sx * (hw - 0.02), 0.05, -0.2), (0, sx * math.pi / 2, 0), 'decal'))
        P_.append(disc_uv(0.13, (sx * (hw - 0.015), 0.1, 0.35), (0, sx * math.pi / 2, 0), 'number'))
    P_.append(box(2 * hw - 0.3, 0.04, 0.03, (0, tail_y, tail_z), r=0.012, material='tail'))
    P_.append(box(2 * hw - 0.1, 0.04, 0.34, (0, -0.24, nose_z - 0.05), r=0.015, material='plastic'))
    for i in range(7):
        P_.append(box(0.025, 0.16, 0.36, (-0.6 + i * 0.2, -0.16, tail_z + 0.12), r=0.005, material='plastic'))
    for (x, r) in exhaust:
        P_.append(cyl(r, 0.16, (x, 0.02, tail_z - 0.02), 'z', 24, 'chrome', caps=False))
    # салон
    P_.append(box(1.5, 0.14, 0.38, (0, 0.38, 0.45), r=0.05, seg=3, material='interior'))
    for gx in (0.28, 0.42):
        P_.append(cyl(0.04, 0.01, (gx, 0.46, 0.3), 'z', 24, 'gauge', rot=(0.4, 0, 0)))
    for sx in (1, -1):
        P_ += seat(sx * 0.36, -0.14, -0.3, w=0.44, tilt=0.3, sport=True)
    P_.append(box(0.24, 0.2, 0.9, (0, -0.02, -0.05), r=0.04, material='interior'))

def build_super(pv=False):
    S = _sc_section
    st = [S(2.34, 0.76, -0.18, -0.04, -0.02, 0, False), S(2.27, 0.9, -0.22, 0.06, 0.08, 0, False), S(2.0, 0.98, -0.24, 0.18, 0.18, 0, False),
          S(1.4, 1.0, -0.24, 0.27, 0.27, 0, False), S(0.9, 0.98, -0.24, 0.31, 0.33, 0, False), S(0.62, 0.97, -0.24, 0.34, 0.37, 0, False),
          S(0.1, 0.97, -0.24, 0.37, 0.84, 0.58), S(-0.35, 0.99, -0.24, 0.39, 0.86, 0.56), S(-0.85, 1.01, -0.24, 0.41, 0.7, 0.48),
          S(-1.35, 1.03, -0.24, 0.42, 0.52, 0, False), S(-1.9, 1.01, -0.23, 0.41, 0.46, 0, False), S(-2.22, 0.97, -0.2, 0.39, 0.42, 0, False),
          S(-2.34, 0.9, -0.1, 0.35, 0.36, 0, False), S(-2.38, 0.8, -0.02, 0.29, 0.29, 0, False)]
    def extras():
        P_ = []
        _common_details(P_, 2.32, -2.37, 0.98, 0.1, 0.33, [(-0.12, 0.05), (0.12, 0.05)])
        for sx in (1, -1):
            P_.append(box(0.05, 0.26, 0.55, (sx * 1.02, 0.14, -0.72), r=0.02, material='grille'))
            P_.append(box(0.03, 0.2, 0.2, (sx * 0.62, 0.46, -1.95), r=0.01, material='metalDark'))
        for i in range(6):
            P_.append(box(0.9, 0.012, 0.035, (0, 0.5, -1.25 - i * 0.12), r=0, material='grille', rot=(0.1, 0, 0)))
        P_.append(box(1.75, 0.035, 0.26, (0, 0.6, -2.18), r=0.012, seg=3, material='paint', rot=(0.12, 0, 0)))
        P_.append(box(2.0, 0.03, 0.42, (0, -0.24, 2.3), r=0.01, material='plastic'))
        return P_
    return _supercar('super', st, [(0.9, 1.42), (-0.9, 1.42), (0.92, -1.34), (-0.92, -1.34)], 0.36, 0.3, (0.55, 0.3, -0.5, -0.66),
        [[(0.5, 0.42), (-0.7, 0.44), (-0.5, 0.71), (-0.0, 0.73)]],
        ([(-0.74, 0.4), (0.74, 0.4), (0.54, 0.77), (-0.54, 0.77)], 'z', 0.14, 1.0),
        None,
        extras, ((0.36, 0.48, 0.3), -0.55), 10, pv)

def build_hyper(pv=False):
    S = _sc_section
    st = [S(2.45, 0.8, -0.2, -0.06, -0.04, 0, False), S(2.38, 0.95, -0.24, 0.04, 0.06, 0, False), S(2.1, 1.02, -0.26, 0.17, 0.17, 0, False),
          S(1.55, 1.04, -0.26, 0.26, 0.24, 0, False), S(1.0, 0.98, -0.26, 0.29, 0.3, 0, False), S(0.65, 0.96, -0.26, 0.32, 0.34, 0, False),
          S(0.15, 0.96, -0.26, 0.35, 0.8, 0.5), S(-0.35, 0.98, -0.26, 0.37, 0.82, 0.48), S(-0.85, 1.03, -0.26, 0.39, 0.66, 0.4),
          S(-1.4, 1.06, -0.26, 0.4, 0.5, 0, False), S(-1.95, 1.05, -0.25, 0.4, 0.45, 0, False), S(-2.3, 1.0, -0.22, 0.38, 0.41, 0, False),
          S(-2.45, 0.92, -0.12, 0.34, 0.35, 0, False), S(-2.5, 0.82, -0.04, 0.28, 0.28, 0, False)]
    def extras():
        P_ = []
        _common_details(P_, 2.43, -2.49, 1.02, 0.08, 0.3, [(-0.18, 0.06), (0, 0.07), (0.18, 0.06)])
        P_.append(box(0.025, 0.36, 1.5, (0, 0.62, -1.55), r=0.01, material='paint'))
        for sx in (1, -1):
            P_.append(box(0.06, 0.3, 0.65, (sx * 1.06, 0.12, -0.75), r=0.02, material='grille'))
            P_.append(box(0.04, 0.46, 0.12, (sx * 0.55, 0.62, -2.25), r=0.01, material='metalDark', rot=(-0.3, 0, 0)))
        P_.append(box(2.0, 0.05, 0.44, (0, 0.92, -2.3), r=0.015, seg=3, material='paint', rot=(0.16, 0, 0)))
        for sx in (1, -1):
            P_.append(box(0.03, 0.22, 0.5, (sx * 1.0, 0.9, -2.3), r=0.01, material='paint'))
        for i in range(8):
            P_.append(box(0.02, 0.24, 0.5, (-0.7 + i * 0.2, -0.12, -2.25), r=0.004, material='plastic'))
        P_.append(box(2.05, 0.03, 0.5, (0, -0.26, 2.38), r=0.01, material='plastic'))
        for sx in (1, -1):
            P_.append(box(0.03, 0.12, 0.4, (sx * 0.98, -0.2, 2.3), r=0.01, material='plastic'))
        return P_
    return _supercar('hyper', st, [(0.94, 1.5), (-0.94, 1.5), (0.96, -1.42), (-0.96, -1.42)], 0.37, 0.33, (0.6, 0.35, -0.45, -0.6),
        [[(0.55, 0.4), (-0.65, 0.42), (-0.45, 0.68), (-0.0, 0.71)]],
        ([(-0.74, 0.38), (0.74, 0.38), (0.48, 0.73), (-0.48, 0.73)], 'z', 0.19, 1.1),
        None,
        extras, ((0.36, 0.44, 0.35), -0.55), 12, pv)

def build_gtv12(pv=False):
    S = _sc_section
    st = [S(2.42, 0.78, -0.16, 0.02, 0.04, 0, False), S(2.35, 0.9, -0.2, 0.14, 0.16, 0, False), S(2.05, 0.96, -0.22, 0.27, 0.3, 0, False),
          S(1.45, 0.98, -0.22, 0.35, 0.4, 0, False), S(0.8, 0.96, -0.22, 0.39, 0.45, 0, False), S(0.3, 0.95, -0.22, 0.42, 0.48, 0, False),
          S(-0.05, 0.95, -0.22, 0.44, 0.96, 0.64), S(-0.55, 0.96, -0.22, 0.45, 0.97, 0.62), S(-1.15, 0.98, -0.22, 0.46, 0.78, 0.56),
          S(-1.65, 0.99, -0.22, 0.46, 0.58, 0, False), S(-2.1, 0.97, -0.21, 0.45, 0.52, 0, False), S(-2.36, 0.92, -0.16, 0.43, 0.5, 0, False),
          S(-2.44, 0.84, -0.06, 0.38, 0.44, 0, False)]
    def extras():
        P_ = []
        _common_details(P_, 2.4, -2.43, 0.95, 0.2, 0.4, [(-0.55, 0.05), (-0.42, 0.05), (0.42, 0.05), (0.55, 0.05)])
        for i in range(2):
            for sx in (1, -1):
                P_.append(box(0.18, 0.012, 0.5, (sx * 0.32, 0.47 + i * 0.0, 1.2 - i * 0.6), r=0.006, material='grille', rot=(-0.06, 0, 0)))
        for sx in (1, -1):
            P_.append(box(0.04, 0.12, 0.4, (sx * 0.99, 0.2, 1.0), r=0.01, material='grille'))
        P_.append(box(0.9, 0.22, 0.05, (0, 0.06, 2.42), r=0.03, material='grille'))
        P_.append(box(1.6, 0.02, 0.12, (0, 0.53, -2.38), r=0.006, material='paint', rot=(-0.2, 0, 0)))
        return P_
    return _supercar('gtv12', st, [(0.88, 1.55), (-0.88, 1.55), (0.9, -1.32), (-0.9, -1.32)], 0.37, 0.3, (0.25, -0.05, -0.9, -1.1),
        [[(0.2, 0.5), (-1.2, 0.5), (-0.75, 0.84), (-0.15, 0.86)]],
        ([(-0.74, 0.48), (0.74, 0.48), (0.58, 0.88), (-0.58, 0.88)], 'z', -0.01, 0.8),
        ([(-0.5, 0.6), (0.5, 0.6), (0.45, 0.7), (-0.45, 0.7)], 'z', -1.95, -1.3),
        extras, ((0.38, 0.6, 0.15), -0.5), 6, pv, look=(0, 0.35, 0))

BUILD.update({'super': build_super, 'hyper': build_hyper, 'gtv12': build_gtv12})

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    pv = '--preview' in argv
    names = [a for a in argv if not a.startswith('--')] or list(BUILD)
    for n in names:
        BUILD[n](pv)
