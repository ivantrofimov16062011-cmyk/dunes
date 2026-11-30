# Скачивает бесплатные PBR-текстуры (CC0) с Poly Haven и упаковывает их для игры:
#   <id>_a.jpg — цвет, <id>_n.jpg — нормали (OpenGL), <id>_m.jpg — R шероховатость, G затенение (AO), B высота.
# Запуск: python3 tools/textures/build.py
import io, json, os, sys, urllib.request
from PIL import Image

LAYERS = {
    'desert': ['sand_01', 'dry_ground_rocks', 'rock_face_03'],
    'taiga': ['forest_ground_04', 'mud_forest', 'brown_mud_02', 'rock_boulder_dry', 'snow_01'],
    'jungle': ['leafy_grass', 'mud_forest', 'coast_sand_01', 'aerial_rocks_02', 'forest_ground_04'],
    'moscow': ['asphalt_02', 'pavement_03', 'leafy_grass', 'square_cobblestone'],
}
RES = '1k'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'tex')
CACHE = os.environ.get('PH_CACHE', '/tmp/ph_cache')
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)

UA = {'User-Agent': 'barkhan-texture-build/1.0'}
open_url = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA))

def get(url):
    p = os.path.join(CACHE, url.rsplit('/', 1)[1])
    if not os.path.exists(p):
        with open_url(url) as r, open(p, 'wb') as f: f.write(r.read())
    return Image.open(p)

def files(tid):
    with open_url(f'https://api.polyhaven.com/files/{tid}') as r: return json.load(r)

ids = sorted({t for v in LAYERS.values() for t in v})
for tid in ids:
    if all(os.path.exists(os.path.join(OUT, f'{tid}_{k}.jpg')) for k in 'anm'): continue
    f = files(tid)
    url = lambda key: f[key][RES]['jpg']['url']
    a = get(url('Diffuse')).convert('RGB')
    n = get(url('nor_gl')).convert('RGB')
    arm = get(url('arm')).convert('RGB')
    disp = get(url('Displacement')).convert('L')
    S = a.size
    ao, rough, _ = arm.resize(S).split()
    m = Image.merge('RGB', (rough, ao, disp.resize(S)))
    a.save(os.path.join(OUT, f'{tid}_a.jpg'), quality=86, optimize=True)
    n.resize(S).save(os.path.join(OUT, f'{tid}_n.jpg'), quality=92, optimize=True)
    m.save(os.path.join(OUT, f'{tid}_m.jpg'), quality=90, optimize=True)
    print('ok', tid)
with open(os.path.join(OUT, 'layers.json'), 'w') as fh: json.dump(LAYERS, fh, indent=1)
