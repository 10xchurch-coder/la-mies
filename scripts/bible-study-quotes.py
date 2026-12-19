#!/usr/bin/env python3
"""Revisa que lo que una nota pone entre comillas esté tal cual en el pasaje (Reina Valera Gómez). Lista lo que no coincide."""
import json, os, re, unicodedata
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(ROOT, 'src/data/bible/estudio.json'), encoding='utf-8'))
B = [json.load(open(os.path.join(ROOT, 'src/data/bible/rvg/%02d.json' % i), encoding='utf-8')) for i in range(66)]
norm = lambda s: re.sub(r'[^a-z0-9ñ ]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower().replace('ñ', '\x00')) if unicodedata.category(c) != 'Mn').replace('\x00', 'ñ')).split()
bad = 0
for p in d['pasajes']:
    text = ' '.join(norm(' '.join(B[p['b']][p['c'] - 1][v - 1] for v in range(p['v'], p.get('e', p['v']) + 1))))
    for q in re.findall(r'["“]([^"”]+)["”]', p['n']):
        for part in q.split('…'):
            w = ' '.join(norm(part))
            if len(w.split()) >= 2 and w not in text:
                bad += 1
                print('%s %d %d:%d  «%s»' % (p['t'], p['b'], p['c'], p['v'], part.strip()))
print('comillas que no coinciden:', bad)
