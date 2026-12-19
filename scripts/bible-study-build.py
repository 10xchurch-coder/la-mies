#!/usr/bin/env python3
"""Arma la Biblia de estudio por colores (src/data/bible/estudio.json) desde content/biblia-estudio/.

Cada archivo NN-tema.txt tiene un pasaje por renglón:   Cita | marcas | nota
  marcas: * = esencial (va en "Lo esencial", en el orden del archivo) · ? = pasaje que suelen preguntar
Revisa cada cita contra el texto de la Reina Valera Gómez: si el libro, el capítulo o el versículo no existen, falla.
Con --ver imprime cada pasaje con su texto, para leerlo y revisar que hable del tema.
"""
import json, os, re, sys, unicodedata
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'biblia-estudio')
BOOKS = re.findall(r"\['([^']+)', (\d+)\]", open(os.path.join(ROOT, 'src/lib/biblePlan.ts'), encoding='utf-8').read().split('export const BOOKS')[1].split('];')[0])
plain = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn').lower().strip()
BY = {plain(n): i for i, (n, _) in enumerate(BOOKS)}
BY['salmo'] = BY['salmos']
_cache = {}
def book(i):
    if i not in _cache:
        _cache[i] = json.load(open(os.path.join(ROOT, 'src/data/bible/rvg/%02d.json' % i), encoding='utf-8'))
    return _cache[i]

def parse_ref(ref):
    m = re.match(r'^(.+?)\s+(\d+)(?::(\d+))?(?:-(\d+))?$', ref.strip())
    if not m: raise SystemExit('No entiendo la cita: ' + ref)
    b = BY.get(plain(m.group(1)))
    if b is None: raise SystemExit('Libro desconocido: ' + ref)
    if m.group(3) is None:  # libro de un solo capítulo: "Judas 24"
        if int(BOOKS[b][1]) != 1: raise SystemExit('Falta el versículo: ' + ref)
        c, v1 = 1, int(m.group(2)); v2 = int(m.group(4) or v1)
    else:
        c, v1 = int(m.group(2)), int(m.group(3)); v2 = int(m.group(4) or v1)
    t = book(b)
    if c < 1 or c > len(t): raise SystemExit('Capítulo que no existe: ' + ref)
    if v1 < 1 or v2 < v1 or v2 > len(t[c - 1]): raise SystemExit('Versículo que no existe: ' + ref)
    return b, c, v1, v2

def main():
    show = '--ver' in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith('--')]
    topics = json.load(open(os.path.join(SRC, 'temas.json'), encoding='utf-8'))
    ids = [t['id'] for t in topics]
    passages, seen = [], set()
    for f in sorted(os.listdir(SRC)):
        if not f.endswith('.txt'): continue
        tid = f.split('-', 1)[1][:-4]
        if tid not in ids: raise SystemExit('Tema sin definir en temas.json: ' + tid)
        for n, line in enumerate(open(os.path.join(SRC, f), encoding='utf-8'), 1):
            line = line.strip()
            if not line or line.startswith('#'): continue
            parts = [p.strip() for p in line.split('|', 2)]
            if len(parts) != 3 or not parts[2]: raise SystemExit('%s:%d renglón incompleto' % (f, n))
            if set(parts[1]) - set('*?'): raise SystemExit('%s:%d marca desconocida' % (f, n))
            b, c, v1, v2 = parse_ref(parts[0])
            key = (tid, b, c, v1, v2)
            if key in seen: raise SystemExit('%s:%d pasaje repetido: %s' % (f, n, parts[0]))
            for (t2, b2, c2, a2, z2) in seen:
                if t2 == tid and b2 == b and c2 == c and not (v2 < a2 or v1 > z2): raise SystemExit('%s:%d se pisa con otro pasaje del mismo tema: %s' % (f, n, parts[0]))
            seen.add(key)
            p = {'t': tid, 'b': b, 'c': c, 'v': v1, 'n': parts[2]}
            if v2 != v1: p['e'] = v2
            if '*' in parts[1]: p['k'] = 1
            if '?' in parts[1]: p['q'] = 1
            passages.append(p)
            if show and (not only or tid in only):
                txt = ' '.join('%d %s' % (v, book(b)[c - 1][v - 1]) for v in range(v1, v2 + 1))
                print('[%s%s] %s\n    %s\n    > %s' % (tid, ' ' + parts[1] if parts[1] else '', parts[0], txt[:420], parts[2]))
    for t in topics:
        if not any(p['t'] == t['id'] for p in passages): raise SystemExit('Tema sin pasajes: ' + t['id'])
    out = os.path.join(ROOT, 'src/data/bible/estudio.json')
    json.dump({'temas': topics, 'pasajes': passages}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    if not show:
        print('%d temas, %d pasajes, %d versículos' % (len(topics), len(passages), sum(p.get('e', p['v']) - p['v'] + 1 for p in passages)))
        for t in topics: print('  %-10s %3d' % (t['id'], sum(1 for p in passages if p['t'] == t['id'])))
if __name__ == '__main__': main()
