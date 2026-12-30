#!/usr/bin/env python3
"""Arma la cola de lo que falta grabar (tandas de 8). Corre en el sandbox de Higgsfield:
   python3 cola.py pedidos.json hechos.json  -> escribe q0.json, q1.json, ... e imprime cuántas tandas."""
import json, sys
p = json.load(open(sys.argv[1])); h = json.load(open(sys.argv[2]))
reqs = [r for b in p['b'] for r in b['requests']]
falta = [r for r in reqs if p['ids'][r['index']] not in h]
for n in range(0, len(falta), 8):
    json.dump({'requests': falta[n:n + 8]}, open(f'q{n // 8}.json', 'w'), ensure_ascii=False)
print(len(falta), 'pedazos faltan,', (len(falta) + 7) // 8, 'tandas')
