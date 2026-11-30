# Запекает дерево (glTF Poly Haven) в «импостор»: 8 видов сбоку → атлас цвета (с альфой) и нормалей.
# blender -b --python tools/blender/impostor.py -- in.gltf out_prefix [res]
import bpy, sys, math, os
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
RES = int(argv[2]) if len(argv) > 2 else 512
VIEWS = 8

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
# PICK=largest — оставить только самое большое растение (в некоторых моделях их несколько в ряд)
if os.environ.get('PICK') == 'largest' and len(meshes) > 1:
    def vol(o):
        d = o.dimensions; return d.x * d.y * d.z
    keep = max(meshes, key=vol)
    for o in meshes:
        if o is not keep: bpy.data.objects.remove(o, do_unlink=True)
    meshes = [keep]
mn = Vector((1e9, 1e9, 1e9)); mx = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
cx, cy = (mn.x + mx.x) / 2, (mn.y + mx.y) / 2
H = mx.z - mn.z
R = max(math.hypot(mx.x - cx, mx.y - cy), math.hypot(mn.x - cx, mn.y - cy))
S = max(2 * R, H) * 1.04

sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 32
sc.cycles.use_denoising = False
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = RES
sc.render.resolution_percentage = 100
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
sc.world.light_settings.distance = max(0.6, H * 0.08)
vl = sc.view_layers[0]
vl.use_pass_diffuse_color = True
vl.use_pass_normal = True
vl.use_pass_ambient_occlusion = True

cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = S
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
cam_d.clip_start = 0.1; cam_d.clip_end = 4 * S + 100

sc.use_nodes = True
nt = sc.node_tree; nt.nodes.clear()
rl = nt.nodes.new('CompositorNodeRLayers')
fo = nt.nodes.new('CompositorNodeOutputFile')
fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'
tmp = '/tmp/impostor_tmp/'
fo.base_path = tmp
fo.file_slots.clear()
for name in ['Alpha', 'DiffCol', 'Normal', 'AO']:
    fo.file_slots.new(name)
    nt.links.new(rl.outputs[name], fo.inputs[name])

col = np.zeros((RES * 2, RES * 4, 4), np.float32)
nrm = np.zeros((RES * 2, RES * 4, 4), np.float32)

def load(name, frame):
    p = f'{tmp}{name}{frame:04d}.exr'
    im = bpy.data.images.load(p)
    a = np.array(im.pixels[:], np.float32).reshape(RES, RES, 4)
    bpy.data.images.remove(im)
    return a

for v in range(VIEWS):
    ang = v / VIEWS * 2 * math.pi
    # игровой угол: вид из направления (sin a, cos a) в плоскости XZ игры = (X, -Y) в Blender
    dx, dy = math.sin(ang), -math.cos(ang)
    cam.location = (cx + dx * (2 * S), cy + dy * (2 * S), mn.z + H / 2 if H > 2 * R else mn.z + S / 2)
    cam.location.z = mn.z + S / 2 - (S - H) / 2 * 0 if H >= 2 * R else mn.z + S / 2
    look = Vector((cx, cy, cam.location.z)) - cam.location
    cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    sc.frame_set(v + 1)
    bpy.ops.render.render(write_still=False)
    A = load('Alpha', v + 1)[..., 0]
    D = load('DiffCol', v + 1)[..., :3]
    N = load('Normal', v + 1)[..., :3]
    O = load('AO', v + 1)[..., 0]
    # мировые нормали Blender → вид камеры (вправо, вверх, к камере)
    F = Vector((dx, dy, 0))            # от дерева к камере
    Rt = Vector((0, 0, 1)).cross(F)    # вправо на картинке
    nr = N[..., 0] * Rt.x + N[..., 1] * Rt.y + N[..., 2] * Rt.z
    nu = N[..., 2]
    nf = N[..., 0] * F.x + N[..., 1] * F.y
    gx, gy = v % 4, v // 4
    sl = (slice((1 - gy) * RES, (2 - gy) * RES), slice(gx * RES, (gx + 1) * RES))
    ao = np.clip(O, 0, 1) ** 0.8
    col[sl] = np.dstack([np.clip(D, 0, 1) * ao[..., None], A])
    nrm[sl] = np.dstack([nr * 0.5 + 0.5, nu * 0.5 + 0.5, np.clip(nf, 0, 1) * 0.5 + 0.5, A])

# заливка цвета под прозрачными пикселями (чтобы при мипмапах не было тёмной каймы)
def dilate(img, n=8):
    rgb, a = img[..., :3].copy(), img[..., 3] > 0.05
    for _ in range(n):
        acc = np.zeros_like(rgb); cnt = np.zeros(a.shape, np.float32)
        for sx, sy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            r = np.roll(np.roll(rgb, sx, 1), sy, 0); m = np.roll(np.roll(a, sx, 1), sy, 0)
            acc += r * m[..., None]; cnt += m
        grow = (~a) & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow][:, None]; a = a | grow
    img[..., :3] = rgb
    return img
col = dilate(col); nrm = dilate(nrm)

def save(arr, path, srgb):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True, float_buffer=False)
    a = arr.copy()
    if srgb: a[..., :3] = np.where(a[..., :3] <= 0.0031308, a[..., :3] * 12.92, 1.055 * np.power(np.clip(a[..., :3], 0, 1), 1 / 2.4) - 0.055)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels[:] = a.ravel()
    im.filepath_raw = path; im.file_format = 'PNG'; im.save()
save(col, out + '_c.png', True)
save(nrm, out + '_n.png', False)
with open(out + '.json', 'w') as f:
    f.write('{"size": %.3f, "height": %.3f, "views": %d}' % (S, H, VIEWS))
print('IMPOSTOR', out, 'size', S, 'height', H)
