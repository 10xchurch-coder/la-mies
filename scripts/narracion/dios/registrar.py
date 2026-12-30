#!/usr/bin/env python3
"""Anota en dios/hechos.json los pedazos nuevos ya grabados. Uso: registrar.py RESULTADO_DE_jobs_wait.txt ..."""
import json, os, re, sys
AQUI = os.path.dirname(os.path.abspath(__file__))
ids = json.load(open(os.path.join(AQUI, 'pedidos.json')))['ids']
path = os.path.join(AQUI, 'hechos.json')
hechos = json.load(open(path)) if os.path.exists(path) else {}
for f in sys.argv[1:]:
    for line in open(f):
        m = re.match(r'\s*(\d+),([0-9a-f-]{36}),completed,.*?,(hf_[^,"]+)\.mp3\s*$', line.strip())
        if m: hechos[ids[int(m.group(1))]] = m.group(3)
json.dump(hechos, open(path, 'w'), indent=0, sort_keys=True)
print(len(hechos), 'de', len(ids), 'listos')
