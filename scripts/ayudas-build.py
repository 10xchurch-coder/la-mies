#!/usr/bin/env python3
"""Arma los datos de "Ayudas de estudio" (mapas, viajes, línea de tiempo, árbol genealógico).

Fuentes (se bajan aparte, no van en el repo):
  - Theographic Bible Metadata (Robert Rouse, CC BY-SA 4.0): github.com/robertrouse/theographic-bible-metadata
    personas, lugares, eventos con fechas, familia; y los viajes de Pablo (geo/pauls_journeys_all.geojson).
  - Las coordenadas de los lugares vienen de OpenBible.info Bible Geocoding (CC BY 4.0).

Uso: python3 scripts/ayudas-build.py /ruta/a/theographic-bible-metadata
Escribe public/ayudas/{lugares,personas,eventos,viajes-pablo}.json y scripts/ia/fuentes/ayudas.json
(los nombres en inglés con un versículo de ejemplo, para traducirlos a la ortografía de la Reina-Valera).
"""
import json, os, sys, re

SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/datos/theo'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public/ayudas')
os.makedirs(OUT, exist_ok=True)

def load(n): return json.load(open(os.path.join(SRC, 'json', n + '.json')))

books = {b['fields']['osisName']: b['fields']['bookOrder'] - 1 for b in load('books')}  # 0 = Génesis, como en la app
verses = {}
for v in load('verses'):
    f = v['fields']
    b = books[f['book'][0]] if isinstance(f['book'], list) and f['book'][0] in books else None
    m = re.match(r'(\w+)\.(\d+)\.(\d+)', f['osisRef'])
    if m: verses[v['id']] = (books[m.group(1)], int(m.group(2)), int(m.group(3)))
del b

def refs(ids, limit=None):
    out = sorted({verses[i] for i in ids or [] if i in verses})
    return out[:limit] if limit else out

def pack(r): return f'{r[0]}.{r[1]}.{r[2]}'

# ---- lugares
places = [p for p in load('places')]
pidx = {}
lugares = []
for p in places:
    f = p['fields']
    lat, lon = f.get('latitude'), f.get('longitude')
    if not lat or not lon: continue
    try: lat, lon = round(float(lat), 4), round(float(lon), 4)
    except ValueError: continue
    rr = refs(f.get('verses'))
    if not rr: continue
    pidx[p['id']] = len(lugares)
    lugares.append({'en': f.get('kjvName') or f['displayTitle'], 'la': lat, 'lo': lon,
                    't': (f.get('featureType') or '').lower(), 'n': len(rr), 'b': sorted({x[0] for x in rr}), 'r': [pack(x) for x in rr[:60]]})

# ---- personas
people = load('people')
hidx = {p['id']: i for i, p in enumerate(people)}
personas = []
for p in people:
    f = p['fields']
    rr = refs(f.get('verses'))
    def ids(k): return [hidx[x] for x in f.get(k, []) if x in hidx]
    row = {'en': f['name'], 'g': (f.get('gender') or '')[:1], 'n': len(rr), 'r': [pack(x) for x in rr[:8]]}
    for k, short in (('father', 'pa'), ('mother', 'ma'), ('children', 'hi'), ('partners', 'es'), ('siblings', 'he')):
        v = ids(k)
        if v: row[short] = v
    if f.get('birthYear'): row['na'] = int(f['birthYear'])
    if f.get('deathYear'): row['mu'] = int(f['deathYear'])
    personas.append(row)

# ---- eventos
events = load('events')
eidx = {e['id']: i for i, e in enumerate(events)}
def year(s):
    try: return int(str(s).split('-')[0]) if not str(s).startswith('-') else -int(str(s)[1:].split('-')[0])
    except ValueError: return None
eventos = []
for e in events:
    f = e['fields']
    rr = refs(f.get('verses'))
    eventos.append({'en': f['title'], 'y': year(f.get('startDate')), 'd': f.get('duration') or '', 'k': f.get('sortKey'),
                    'l': [pidx[x] for x in f.get('locations', []) if x in pidx],
                    'p': [hidx[x] for x in f.get('participants', []) if x in hidx][:12],
                    'r': [pack(x) for x in rr[:1] + rr[-1:]] if rr else [],
                    'pt': [eidx[x] for x in f.get('partOf', []) if x in eidx]})
order = sorted(range(len(eventos)), key=lambda i: (eventos[i]['k'] if eventos[i]['k'] is not None else 1e9))
for e in eventos: e.pop('k')

# ---- viajes de Pablo (rutas reales por mar y tierra)
g = json.load(open(os.path.join(SRC, 'geo/pauls_journeys_all.geojson')))
names = {'first': 1, 'second': 2, 'third': 3, 'rome': 4}
rutas = {1: [], 2: [], 3: [], 4: []}
paradas = {1: [], 2: [], 3: [], 4: []}
for ft in g['features']:
    pr, geo = ft['properties'], ft['geometry']
    if geo['type'] == 'LineString' and pr.get('route_id') in rutas:
        rutas[pr['route_id']].append([[round(c[1], 4), round(c[0], 4)] for c in geo['coordinates']])
    elif geo['type'] == 'Point':
        for k, n in names.items():
            if pr.get(k):
                m = re.match(r'(\w+)\.(\d+)\.(\d+)', pr[k].split(',')[0].strip())
                r = pack((books[m.group(1)], int(m.group(2)), int(m.group(3)))) if m and m.group(1) in books else ''
                paradas[n].append({'en': pr['Place Name'], 'la': round(geo['coordinates'][1], 4), 'lo': round(geo['coordinates'][0], 4), 'r': r})
for n in paradas: paradas[n].sort(key=lambda s: tuple(int(x) for x in s['r'].split('.')) if s['r'] else (99, 0, 0))

def dump(name, obj):
    json.dump(obj, open(os.path.join(OUT, name), 'w'), ensure_ascii=False, separators=(',', ':'))
dump('lugares.json', lugares)
dump('personas.json', personas)
dump('eventos.json', {'e': eventos, 'orden': order})
dump('viajes-pablo.json', {'rutas': rutas, 'paradas': paradas})

# ---- para traducir los nombres (con un versículo donde aparece)
src = {}
for i, l in enumerate(lugares): src[f'l{i}'] = {'en': l['en'], 'ref': l['r'][0]}
for i, p in enumerate(personas):
    if p['r']: src[f'p{i}'] = {'en': p['en'], 'ref': p['r'][0]}
for i, e in enumerate(eventos): src[f'e{i}'] = {'en': e['en'], 'ref': e['r'][0] if e['r'] else ''}
for n, ps in paradas.items():
    for j, s in enumerate(ps): src[f'v{n}-{j}'] = {'en': s['en'], 'ref': s['r']}
json.dump(src, open(os.path.join(ROOT, 'scripts/ia/fuentes/ayudas.json'), 'w'), ensure_ascii=False, indent=0)
print(len(lugares), 'lugares', len(personas), 'personas', len(eventos), 'eventos', sum(map(len, paradas.values())), 'paradas', len(src), 'nombres')
for n in os.listdir(OUT): print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, 'KB')
