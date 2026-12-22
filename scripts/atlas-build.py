#!/usr/bin/env python3
"""Atlas bíblico (v2): quién gobernaba cada región, época por época, con fronteras que siguen las costas.

Cómo funciona:
  1. La región se divide en "zonas" (Judá, Galilea, Moab, Egipto, Asiria, Grecia...). Cada zona es un polígono
     generoso (puede meterse en el mar o pisar a la vecina): la primera de la lista gana donde se pisan.
  2. Cada época dice qué zonas tenía cada reino.
  3. Se pinta todo en una grilla de 0,04°, se recorta con la tierra (global-land-mask) y se sacan los contornos.
     Así las fronteras siguen la costa y los reinos vecinos comparten el mismo borde, sin huecos ni rayas sobre el agua.
Escribe src/data/atlas.json. Para mirar cómo quedan: python3 scripts/atlas-build.py --ver (dibuja /tmp/atlas-*.png).
Las fronteras y las fechas son aproximadas (cronología conservadora: David hacia 1010 a. C., la división en 931).
"""
import json, os, sys
import numpy as np
import cv2
from global_land_mask import globe

# ---------- La grilla ----------
LO0, LO1, LA0, LA1, RES = -12.0, 78.0, 12.0, 56.0, 0.04
W, H = int((LO1 - LO0) / RES), int((LA1 - LA0) / RES)
def px(lo, la): return [(lo - LO0) / RES, (LA1 - la) / RES]
def ll(x, y): return [round(LA1 - y * RES, 3), round(LO0 + x * RES, 3)]

_lons = np.linspace(LO0 + RES / 2, LO1 - RES / 2, W)
_lats = np.linspace(LA1 - RES / 2, LA0 + RES / 2, H)
LAND = globe.is_land(*np.meshgrid(_lats, _lons, indexing='ij'))

# ---------- Zonas (longitud, latitud). La primera de la lista gana donde se pisan. ----------
Z = {
  # Tierra de Israel y vecinos
  'FILISTEA': [(34.2, 31.2), (34.75, 32.08), (34.95, 32.0), (34.85, 31.5), (34.6, 31.15)],
  'SHARON': [(34.75, 32.08), (34.95, 32.9), (35.12, 32.82), (35.0, 32.05)],
  'BENJAMIN': [(34.95, 31.95), (35.0, 32.02), (35.56, 31.98), (35.52, 31.75), (35.28, 31.82)],
  'JUDA': [(34.85, 31.5), (34.95, 31.95), (35.28, 31.82), (35.52, 31.75), (35.42, 31.05), (34.75, 31.15)],
  'NEGEV': [(34.25, 31.2), (34.75, 31.15), (35.42, 31.05), (35.25, 30.35), (34.95, 29.55), (34.3, 30.2)],
  'EFRAIN': [(34.95, 32.0), (35.05, 32.56), (35.58, 32.56), (35.58, 31.95)],
  'GALILEA': [(35.05, 32.56), (35.12, 32.82), (35.1, 33.1), (35.5, 33.15), (35.7, 33.3), (35.65, 32.7), (35.58, 32.56)],
  'GILEAD': [(35.56, 32.72), (36.05, 32.72), (36.25, 32.0), (35.95, 31.72), (35.55, 31.72)],
  'BASAN': [(35.65, 32.72), (35.7, 33.3), (35.85, 33.35), (36.7, 33.05), (36.6, 32.55), (36.05, 32.72)],
  'AMON': [(35.95, 31.72), (36.25, 32.0), (36.6, 32.3), (36.7, 31.65), (36.1, 31.55)],
  'MOAB': [(35.42, 31.75), (35.95, 31.72), (36.1, 31.55), (36.15, 31.0), (35.42, 31.05)],
  'EDOM': [(35.42, 31.05), (36.15, 31.0), (36.1, 30.0), (35.3, 29.55), (35.25, 30.35)],
  'FENICIA': [(35.1, 33.1), (35.45, 33.12), (35.75, 33.5), (36.1, 34.0), (36.35, 34.7), (35.95, 34.85), (35.6, 34.3), (35.3, 33.7)],
  'ARAM': [(35.7, 33.3), (36.0, 33.9), (36.3, 34.2), (37.3, 34.1), (37.6, 33.2), (36.7, 33.05), (35.85, 33.35)],
  'SOBA': [(36.25, 34.7), (36.3, 34.2), (37.3, 34.1), (38.6, 35.0), (38.7, 35.8), (37.5, 36.0), (36.4, 35.8), (35.9, 35.3), (35.95, 34.8)],
  'SIRIA_N': [(35.7, 35.3), (36.4, 35.8), (37.5, 36.0), (38.7, 35.8), (38.5, 37.0), (36.6, 37.2), (36.0, 36.6), (35.7, 35.9)],
  'SINAI': [(32.3, 31.2), (34.25, 31.25), (34.3, 30.2), (34.95, 29.5), (34.3, 27.6), (32.5, 29.9)],
  'NABATEA': [(36.1, 31.55), (36.7, 31.65), (37.5, 30.5), (37.0, 28.5), (35.0, 28.0), (35.3, 29.55), (36.1, 30.0), (36.15, 31.0)],
  # Egipto y África
  'EGIPTO': [(29.6, 31.3), (31.0, 31.7), (32.4, 31.4), (32.6, 30.0), (32.1, 29.0), (31.7, 27.4), (32.9, 25.8), (33.2, 24.0),
             (32.6, 23.8), (32.3, 26.0), (30.8, 27.6), (30.5, 29.0), (30.2, 29.6), (30.3, 30.0), (29.6, 30.8)],
  'NUBIA': [(31.5, 24.0), (33.3, 24.0), (33.0, 21.5), (32.7, 18.6), (31.4, 18.2), (30.0, 19.5), (30.6, 21.8)],
  'CIRENAICA': [(19.8, 30.3), (19.9, 32.6), (25.2, 32.0), (25.1, 29.5)],
  'AFRICA': [(8.0, 33.0), (8.4, 37.0), (10.2, 37.5), (11.2, 36.9), (10.5, 35.0), (11.2, 33.2), (15.5, 31.2), (19.8, 30.3), (15.0, 30.0), (10.0, 31.0)],
  'MAURETANIA': [(-6.5, 35.9), (-2.0, 35.3), (3.0, 36.9), (8.4, 37.0), (8.0, 33.0), (0.0, 33.5), (-6.5, 33.5)],
  # Mesopotamia e Irán
  'MESOP_SUR': [(43.3, 33.7), (44.5, 34.0), (45.6, 33.3), (47.2, 31.8), (48.4, 30.8), (48.0, 29.8), (46.3, 29.8), (44.5, 31.0), (43.0, 32.6)],
  'ASIRIA': [(41.2, 35.8), (42.0, 37.3), (44.0, 37.4), (45.2, 36.4), (44.6, 35.0), (44.5, 34.0), (43.3, 33.7), (42.0, 34.6)],
  'MESOP_N': [(38.5, 37.0), (38.7, 35.8), (40.5, 34.6), (42.0, 34.6), (41.2, 35.8), (42.0, 37.3), (40.5, 37.7), (38.9, 37.5)],
  'DESIERTO': [(38.7, 35.8), (38.6, 35.0), (37.6, 33.2), (39.5, 32.0), (42.0, 32.4), (43.0, 32.6), (43.3, 33.7), (42.0, 34.6), (40.5, 34.6)],
  'ELAM': [(45.6, 33.3), (47.0, 34.0), (49.5, 32.5), (50.2, 30.3), (48.4, 30.8), (47.2, 31.8)],
  'MEDIA': [(44.0, 37.4), (45.0, 38.8), (48.0, 39.5), (49.0, 38.2), (50.5, 37.0), (53.5, 36.8), (54.5, 35.0), (51.5, 33.0),
            (49.5, 32.5), (47.0, 34.0), (45.6, 33.3), (44.6, 35.0), (45.2, 36.4)],
  'PERSIDE': [(49.5, 32.5), (51.5, 33.0), (54.5, 32.0), (56.5, 29.5), (57.2, 26.5), (54.0, 26.5), (51.5, 27.8), (50.2, 30.3)],
  'IRAN_E': [(53.5, 36.8), (54.0, 38.2), (58.0, 38.6), (62.0, 37.5), (63.0, 34.0), (62.0, 30.0), (61.6, 25.0), (57.2, 25.6),
             (57.2, 26.5), (56.5, 29.5), (54.5, 32.0), (54.5, 35.0)],
  'BACTRIA': [(54.0, 38.2), (53.0, 40.5), (55.0, 42.5), (59.0, 43.0), (62.0, 42.2), (66.0, 42.2), (69.5, 41.2), (71.0, 40.2),
              (72.2, 38.5), (71.5, 37.0), (67.0, 36.5), (62.0, 37.5), (58.0, 38.6)],
  'INDO': [(62.0, 37.5), (67.0, 36.5), (71.5, 37.0), (73.2, 35.5), (74.2, 34.0), (75.2, 32.0), (72.0, 28.5), (70.0, 25.0),
           (67.0, 24.3), (63.0, 25.1), (61.6, 25.0), (62.0, 30.0), (63.0, 34.0)],
  'URARTU': [(38.6, 38.2), (40.5, 40.8), (43.0, 41.5), (46.5, 40.8), (48.0, 39.5), (45.0, 38.8), (44.0, 37.4), (42.0, 37.3),
             (40.5, 37.7), (38.9, 37.5)],
  'CAUCASO': [(41.5, 41.5), (41.6, 43.2), (44.0, 43.2), (47.8, 41.8), (49.6, 40.4), (48.0, 39.5), (46.5, 40.8), (43.0, 41.5)],
  # Asia Menor
  'CILICIA': [(32.5, 36.1), (34.9, 36.8), (36.2, 36.9), (36.6, 37.2), (37.0, 37.7), (34.5, 37.4), (33.0, 37.2)],
  'CAPADOCIA': [(33.0, 37.2), (34.5, 37.4), (37.0, 37.7), (38.9, 37.5), (38.6, 38.2), (39.5, 40.0), (37.0, 40.0), (34.0, 39.3), (32.5, 38.5)],
  'PONTO': [(34.0, 42.1), (37.0, 41.4), (40.5, 41.2), (41.5, 41.5), (39.5, 40.0), (37.0, 40.0), (34.0, 39.3), (33.0, 40.5)],
  'GALACIA': [(29.5, 38.0), (32.5, 38.5), (34.0, 39.3), (33.0, 40.5), (34.0, 42.1), (31.5, 41.4), (31.5, 40.3), (29.5, 40.3)],
  'BITINIA': [(27.5, 40.4), (29.0, 41.4), (31.5, 41.4), (31.5, 40.3), (29.5, 40.3)],
  'ASIA': [(25.8, 40.2), (27.5, 40.4), (29.5, 40.3), (29.5, 38.0), (30.0, 37.0), (28.5, 36.5), (27.2, 36.9), (26.2, 38.3), (26.0, 39.5)],
  'LICIA': [(28.5, 36.5), (30.0, 37.0), (29.5, 38.0), (32.5, 38.5), (33.0, 37.2), (32.5, 36.1), (30.5, 36.1)],
  'CHIPRE': [(32.1, 34.5), (32.1, 35.3), (34.7, 35.8), (34.7, 35.2), (33.5, 34.5)],
  # Europa
  'GRECIA': [(19.9, 39.5), (22.8, 40.2), (24.3, 38.6), (24.6, 37.4), (23.2, 36.2), (21.4, 36.5), (20.8, 38.3)],
  'MACEDONIA': [(20.4, 41.3), (19.9, 39.5), (22.8, 40.2), (24.4, 40.9), (23.5, 41.6), (21.5, 42.1)],
  'TRACIA': [(24.4, 40.9), (26.2, 40.5), (29.1, 41.1), (28.1, 42.0), (28.7, 43.8), (26.0, 42.6), (23.5, 41.6)],
  'MESIA': [(20.5, 44.8), (28.8, 45.3), (28.7, 43.8), (26.0, 42.6), (23.5, 41.6), (21.5, 42.1), (20.0, 43.0)],
  'ILIRIA': [(13.5, 45.8), (16.5, 46.4), (19.2, 45.3), (20.5, 44.8), (20.0, 43.0), (21.5, 42.1), (20.4, 41.3), (19.4, 40.0), (18.4, 42.4), (15.3, 44.1)],
  'PANONIA': [(12.0, 48.3), (16.5, 48.4), (18.9, 47.9), (19.2, 45.3), (16.5, 46.4), (13.5, 45.8), (12.0, 46.8)],
  'ITALIA': [(6.8, 44.0), (7.0, 46.0), (10.5, 46.6), (13.6, 46.6), (13.5, 45.8), (12.4, 44.3), (14.0, 42.6), (16.1, 41.9),
             (18.7, 40.1), (16.4, 37.8), (15.5, 37.9), (15.6, 40.0), (14.0, 40.9), (12.0, 41.8), (10.0, 43.5), (8.0, 44.3)],
  'SICILIA': [(12.2, 38.3), (15.8, 38.4), (15.3, 36.5), (12.2, 37.5)],
  'CERDENA': [(8.0, 38.8), (9.8, 38.9), (9.9, 41.0), (9.6, 43.1), (8.4, 42.5), (8.0, 40.6)],
  'GALIA': [(-4.9, 48.5), (-1.8, 43.3), (3.2, 42.4), (6.8, 43.6), (7.0, 46.0), (7.7, 47.6), (8.3, 49.0), (6.4, 51.9), (2.5, 51.3), (-1.5, 49.8)],
  'HISPANIA': [(-9.6, 43.9), (-1.8, 43.3), (3.3, 42.4), (-0.3, 38.4), (-2.0, 36.5), (-6.3, 35.9), (-9.1, 36.9), (-9.7, 39.5)],
  'BRITANIA': [(-5.8, 49.9), (1.6, 51.0), (1.8, 52.9), (-1.6, 55.0), (-3.2, 55.1), (-5.2, 54.6), (-5.2, 51.6)],
}
ORDER = list(Z.keys())

# ---------- Colores: cada reino siempre del mismo color ----------
C = {'israel': '#2F8F5B', 'tributo': '#8FCBA6', 'juda': '#1F7A8C', 'canaan': '#7A8B3C', 'filistea': '#7D7D7D', 'fenicia': '#3A8FD6',
     'aram': '#A0522D', 'amon': '#9C6B3F', 'moab': '#B07A4F', 'edom': '#C2703D', 'egipto': '#C9A227', 'hititas': '#8B5A2B',
     'mitani': '#8E7CC3', 'babilonia': '#6A3FA0', 'asiria': '#B3261E', 'media': '#D16BA5', 'lidia': '#B8964E', 'persia': '#E07B1F',
     'grecia': '#2E63B8', 'macedonia': '#5C7FD1', 'seleucidas': '#3F51B5', 'partos': '#6D4C41', 'roma': '#9C1C3B', 'herodes': '#2F8F5B',
     'nabateos': '#C08457', 'armenia': '#7A5C99', 'ponto': '#4E8A8A', 'yehud': '#1F7A8C', 'judea': '#C2185B'}

# Grupos para no repetir
LEVANTE = ['FILISTEA', 'SHARON', 'BENJAMIN', 'JUDA', 'NEGEV', 'EFRAIN', 'GALILEA', 'GILEAD', 'BASAN', 'AMON', 'MOAB', 'EDOM', 'FENICIA', 'ARAM', 'SOBA']
MESOPOT = ['MESOP_SUR', 'ASIRIA', 'MESOP_N', 'DESIERTO']
IRAN = ['ELAM', 'MEDIA', 'PERSIDE', 'IRAN_E', 'BACTRIA', 'INDO']
ANATOLIA = ['CILICIA', 'CAPADOCIA', 'PONTO', 'GALACIA', 'BITINIA', 'ASIA', 'LICIA']
ROMA_OESTE = ['ITALIA', 'SICILIA', 'CERDENA', 'HISPANIA', 'GALIA', 'AFRICA', 'GRECIA', 'MACEDONIA', 'ILIRIA', 'ASIA']
ISRAEL_TRIBUS = ['JUDA', 'BENJAMIN', 'EFRAIN', 'GALILEA', 'GILEAD', 'BASAN', 'NEGEV']

def R(key, name, zonas, about='', color=None):
    return {'key': key, 'name': name, 'color': color or C[key], 'about': about, 'zonas': zonas}

# caps: capítulos de la Biblia de cada época ("libro.desde-hasta", libro desde 0 = Génesis), para mostrar sus hechos.
EPOCAS = [
  {'key': 'comienzos', 'year': -2400, 'name': 'La creación y el diluvio', 'caps': ['0.1-11'],
   'about': 'Génesis 1–11: la creación, el Edén, el diluvio y la torre de Babel. La Biblia no da mapas de este tiempo: los lugares marcados son de tradición.',
   'refs': ['0.1.1'], 'view': [35.5, 43.0, 14, 18], 'reinos': [],
   'puntos': ['eden', 'eden2', 'arca', 'babel']},
  {'key': 'patriarcas', 'year': -2000, 'name': 'Abraham', 'caps': ['0.12-36'],
   'about': 'Abraham sale de Ur de los caldeos y Dios le promete la tierra de Canaán. Canaán era de ciudades chicas, cada una con su rey.',
   'refs': ['0.12.1'], 'view': [32.0, 40.0, 12, 16],
   'reinos': [R('canaan', 'Canaán (ciudades-estado)', ['FILISTEA', 'SHARON', 'JUDA', 'BENJAMIN', 'EFRAIN', 'GALILEA', 'NEGEV'], 'La tierra prometida a Abraham.'),
              R('egipto', 'Egipto', ['EGIPTO'], 'El reino a orillas del Nilo.'),
              R('babilonia', 'Sumer y Babilonia', ['MESOP_SUR'], 'Las ciudades entre el Tigris y el Éufrates. Allí estaba Ur.')]},
  {'key': 'jose', 'year': -1750, 'name': 'José en Egipto', 'caps': ['0.37-50', '1.1-1'],
   'about': 'José llega a ser el segundo del faraón y Jacob baja con su familia a Egipto, a la tierra de Gosén.',
   'refs': ['0.41.41'], 'view': [31.5, 37.0, 10, 14],
   'reinos': [R('egipto', 'Egipto', ['EGIPTO', 'SINAI'], 'Gosén estaba en el delta del Nilo.'),
              R('canaan', 'Canaán', ['FILISTEA', 'SHARON', 'JUDA', 'BENJAMIN', 'EFRAIN', 'GALILEA', 'NEGEV']),
              R('babilonia', 'Babilonia (Hammurabi)', ['MESOP_SUR', 'DESIERTO'])]},
  {'key': 'exodo', 'year': -1446, 'name': 'El éxodo', 'caps': ['1.2-40', '2.1-27', '3.1-36', '4.1-34'],
   'about': 'Egipto es el imperio más fuerte y domina Canaán. Dios saca a Israel de la esclavitud y lo lleva por el desierto 40 años.',
   'refs': ['1.12.41'], 'view': [32.0, 35.0, 14, 18],
   'reinos': [R('egipto', 'Egipto (Imperio Nuevo)', ['EGIPTO', 'NUBIA', 'SINAI'] + LEVANTE[:10] + ['FENICIA', 'ARAM'], 'Desde Nubia hasta el norte de Canaán.'),
              R('hititas', 'Los hititas', ['CAPADOCIA', 'GALACIA', 'CILICIA', 'PONTO', 'SIRIA_N'], 'Un imperio fuerte en Asia Menor.'),
              R('mitani', 'Mitani', ['MESOP_N', 'ASIRIA'], 'Un reino de la alta Mesopotamia.'),
              R('babilonia', 'Babilonia', ['MESOP_SUR'])]},
  {'key': 'conquista', 'year': -1400, 'name': 'Josué y la conquista', 'caps': ['5.1-24'],
   'about': 'Israel cruza el Jordán y conquista Canaán con Josué. La tierra se reparte entre las doce tribus.',
   'refs': ['5.21.43'], 'view': [32.0, 35.6, 5.5, 6.5],
   'reinos': [R('israel', 'Las doce tribus de Israel', ISRAEL_TRIBUS, 'Cada tribu con su parte de la tierra (Josué 13–21).'),
              R('filistea', 'Los filisteos', ['FILISTEA']), R('fenicia', 'Fenicia', ['FENICIA']),
              R('moab', 'Moab', ['MOAB']), R('amon', 'Amón', ['AMON']), R('edom', 'Edom', ['EDOM']), R('aram', 'Aram', ['ARAM', 'SOBA'])]},
  {'key': 'jueces', 'year': -1150, 'name': 'Los jueces', 'caps': ['6.1-21', '7.1-4', '8.1-8'],
   'about': '"Cada uno hacía lo que bien le parecía" (Jueces 21:25). Los pueblos vecinos oprimen a Israel y Dios levanta jueces.',
   'refs': ['6.2.16'], 'view': [32.0, 35.6, 5.5, 6.5],
   'reinos': [R('israel', 'Las tribus de Israel', ISRAEL_TRIBUS), R('filistea', 'Los filisteos', ['FILISTEA', 'SHARON'], 'Cinco ciudades: Gaza, Ascalón, Asdod, Ecrón y Gat.'),
              R('fenicia', 'Fenicia', ['FENICIA']), R('moab', 'Moab', ['MOAB'], 'De allí era Rut.'), R('amon', 'Amón', ['AMON']),
              R('edom', 'Edom', ['EDOM']), R('aram', 'Aram', ['ARAM', 'SOBA'])]},
  {'key': 'saul', 'year': -1030, 'name': 'El rey Saúl', 'caps': ['8.9-31', '12.10-10'],
   'about': 'Israel pide un rey y Dios le da a Saúl, de Benjamín. Reina sobre las tribus, pero los filisteos siguen fuertes.',
   'refs': ['8.10.1'], 'view': [32.0, 35.6, 5.5, 6.5],
   'reinos': [R('israel', 'Israel bajo Saúl', ['BENJAMIN', 'JUDA', 'EFRAIN', 'GALILEA', 'GILEAD'], 'Capital: Gabaa de Saúl.'),
              R('filistea', 'Los filisteos', ['FILISTEA', 'SHARON', 'NEGEV'], 'Mataron a Saúl en el monte Gilboa (1 Samuel 31).'),
              R('amon', 'Amón', ['AMON']), R('moab', 'Moab', ['MOAB']), R('edom', 'Edom', ['EDOM']), R('fenicia', 'Fenicia', ['FENICIA']),
              R('aram', 'Aram de Soba', ['ARAM', 'SOBA', 'BASAN'])]},
  {'key': 'david', 'year': -990, 'name': 'El rey David', 'caps': ['9.1-24', '12.11-29', '10.1-2'],
   'about': 'David reina en Hebrón y después en Jerusalén. Vence a los filisteos, Moab, Amón, Edom y Aram, que le pagan tributo (2 Samuel 8).',
   'refs': ['9.8.14'], 'view': [32.5, 36.0, 7, 8],
   'reinos': [R('israel', 'Israel (David)', ISRAEL_TRIBUS + ['SHARON'], 'Capital: Jerusalén, la ciudad de David.'),
              R('tributo', 'Pueblos que pagaban tributo a David', ['AMON', 'MOAB', 'EDOM', 'ARAM', 'SOBA'], '"Y Jehová dio la victoria a David por dondequiera que fue" (2 Samuel 8:6).'),
              R('filistea', 'Los filisteos', ['FILISTEA']), R('fenicia', 'Fenicia (amiga)', ['FENICIA'], 'Hiram, rey de Tiro, le mandó cedros.')]},
  {'key': 'salomon', 'year': -950, 'name': 'El rey Salomón', 'caps': ['10.3-11', '13.1-9'],
   'about': 'Israel en su punto más grande y en paz. Salomón construye el templo de Jerusalén.',
   'refs': ['10.4.21'], 'view': [32.5, 36.0, 7, 8],
   'reinos': [R('israel', 'Israel (Salomón)', ISRAEL_TRIBUS + ['SHARON'], '"Judá e Israel eran muchos… comiendo, bebiendo y alegrándose" (1 Reyes 4:20).'),
              R('tributo', 'Reinos bajo Salomón', ['AMON', 'MOAB', 'EDOM', 'ARAM', 'SOBA'], 'Desde el río Éufrates hasta la tierra de los filisteos (1 Reyes 4:21).'),
              R('filistea', 'Los filisteos', ['FILISTEA']), R('fenicia', 'Fenicia (aliada)', ['FENICIA']),
              R('egipto', 'Egipto', ['EGIPTO', 'SINAI'], 'Salomón se casó con la hija del faraón.')]},
  {'key': 'division', 'year': -925, 'name': 'El reino se divide', 'caps': ['10.12-15', '13.10-16'],
   'about': 'Muere Salomón y el reino se parte: Israel al norte (Jeroboam) y Judá al sur (Roboam, de la familia de David).',
   'refs': ['10.12.19'], 'view': [32.3, 35.8, 6, 7],
   'reinos': [R('israel', 'Israel (norte)', ['EFRAIN', 'GALILEA', 'GILEAD', 'BASAN', 'SHARON', 'MOAB'], 'Diez tribus. Capital: Siquem, después Samaria.'),
              R('juda', 'Judá (sur)', ['JUDA', 'BENJAMIN', 'NEGEV', 'EDOM'], 'Capital: Jerusalén.'),
              R('aram', 'Aram (Damasco)', ['ARAM', 'SOBA']), R('amon', 'Amón', ['AMON']),
              R('filistea', 'Los filisteos', ['FILISTEA']), R('fenicia', 'Fenicia', ['FENICIA'])]},
  {'key': 'acab', 'year': -860, 'name': 'Acab y Josafat', 'caps': ['10.16-22', '11.1-8', '13.17-21'],
   'about': 'En Israel reinan Omri y Acab, con Jezabel; Elías profetiza. En Judá reina Josafat, que busca a Dios. Moab paga tributo a Israel.',
   'refs': ['10.16.30'], 'view': [32.8, 36.5, 7, 8],
   'reinos': [R('israel', 'Israel (Acab)', ['EFRAIN', 'GALILEA', 'GILEAD', 'SHARON', 'MOAB'], 'Capital: Samaria. Mesa, rey de Moab, le pagaba tributo (2 Reyes 3:4).'),
              R('juda', 'Judá (Josafat)', ['JUDA', 'BENJAMIN', 'NEGEV', 'EDOM']),
              R('aram', 'Aram (Ben-adad)', ['ARAM', 'SOBA', 'BASAN']), R('amon', 'Amón', ['AMON']),
              R('filistea', 'Los filisteos', ['FILISTEA']), R('fenicia', 'Fenicia', ['FENICIA'], 'Jezabel era hija del rey de Sidón.'),
              R('asiria', 'Asiria', ['ASIRIA', 'MESOP_N'], 'Empieza a crecer.')]},
  {'key': 'jehu', 'year': -830, 'name': 'Jehú y Hazael', 'caps': ['11.9-13', '13.22-24'],
   'about': 'Hazael, rey de Siria, le quita a Israel toda la tierra al este del Jordán (2 Reyes 10:32-33). Moab y Edom se independizan.',
   'refs': ['11.10.32'], 'view': [32.8, 36.5, 7, 8],
   'reinos': [R('israel', 'Israel (Jehú)', ['EFRAIN', 'GALILEA', 'SHARON']), R('juda', 'Judá', ['JUDA', 'BENJAMIN', 'NEGEV']),
              R('aram', 'Aram (Hazael)', ['ARAM', 'SOBA', 'BASAN', 'GILEAD'], 'El reino de Damasco en su momento más fuerte.'),
              R('moab', 'Moab', ['MOAB']), R('edom', 'Edom', ['EDOM']), R('amon', 'Amón', ['AMON']),
              R('filistea', 'Los filisteos', ['FILISTEA']), R('fenicia', 'Fenicia', ['FENICIA']), R('asiria', 'Asiria', ['ASIRIA', 'MESOP_N'])]},
  {'key': 'jeroboam2', 'year': -760, 'name': 'Jeroboam II y Uzías', 'caps': ['11.14-15', '13.25-27', '29.1-9', '27.1-14', '31.1-4'],
   'about': 'Israel recupera su tierra hasta Damasco y Hamat (2 Reyes 14:25-28) y Judá crece con Uzías. Mucha riqueza, pero Amós y Oseas llaman al arrepentimiento.',
   'refs': ['11.14.25'], 'view': [33.0, 37.0, 8, 9],
   'reinos': [R('israel', 'Israel (Jeroboam II)', ['EFRAIN', 'GALILEA', 'SHARON', 'GILEAD', 'BASAN', 'ARAM', 'SOBA', 'MOAB']),
              R('juda', 'Judá (Uzías)', ['JUDA', 'BENJAMIN', 'NEGEV', 'EDOM', 'AMON'], 'Los amonitas le pagaban tributo (2 Crónicas 26:8).'),
              R('filistea', 'Los filisteos', ['FILISTEA']), R('fenicia', 'Fenicia', ['FENICIA']),
              R('asiria', 'Asiria', ['ASIRIA', 'MESOP_N', 'SIRIA_N'])]},
  {'key': 'tiglat', 'year': -732, 'name': 'Asiria toma Galilea', 'caps': ['11.15-16', '13.28-28', '22.7-10'],
   'about': 'Tiglat-pileser de Asiria conquista Damasco, Galilea y Galaad y se lleva cautivos (2 Reyes 15:29). Acaz de Judá se hace su vasallo.',
   'refs': ['11.15.29'], 'view': [33.5, 39.0, 12, 14],
   'reinos': [R('asiria', 'Asiria (Tiglat-pileser)', ['ASIRIA', 'MESOP_N', 'MESOP_SUR', 'DESIERTO', 'SIRIA_N', 'SOBA', 'ARAM', 'BASAN', 'GILEAD', 'GALILEA'], 'Capital: Nínive.'),
              R('israel', 'Israel (lo que queda)', ['EFRAIN', 'SHARON'], 'Solo Samaria y sus montes.'),
              R('juda', 'Judá (Acaz)', ['JUDA', 'BENJAMIN', 'NEGEV']), R('filistea', 'Los filisteos', ['FILISTEA']),
              R('fenicia', 'Fenicia', ['FENICIA']), R('moab', 'Moab', ['MOAB']), R('amon', 'Amón', ['AMON']), R('edom', 'Edom', ['EDOM'])]},
  {'key': 'samaria', 'year': -701, 'name': 'Cae Samaria; Ezequías', 'caps': ['11.17-20', '13.29-32', '22.36-39'],
   'about': 'Samaria cae en el 722 y el reino del norte termina. Senaquerib ataca Judá, pero Dios libra a Ezequías y a Jerusalén (2 Reyes 19).',
   'refs': ['11.17.6'], 'view': [33.5, 39.0, 12, 14],
   'reinos': [R('asiria', 'Asiria (Senaquerib)', ['ASIRIA', 'MESOP_N', 'MESOP_SUR', 'DESIERTO', 'SIRIA_N', 'SOBA', 'ARAM', 'BASAN', 'GILEAD', 'GALILEA', 'EFRAIN', 'SHARON', 'CILICIA', 'FENICIA', 'FILISTEA']),
              R('juda', 'Judá (Ezequías)', ['JUDA', 'BENJAMIN', 'NEGEV'], 'El único reino de Israel que quedó en pie.'),
              R('moab', 'Moab', ['MOAB']), R('amon', 'Amón', ['AMON']), R('edom', 'Edom', ['EDOM']), R('egipto', 'Egipto', ['EGIPTO', 'NUBIA', 'SINAI'])]},
  {'key': 'asiria', 'year': -670, 'name': 'Asiria en su punto más grande', 'caps': ['11.21-21', '13.33-33', '33.1-3'],
   'about': 'Asiria llega a conquistar hasta Egipto. Manasés reina en Judá, vasallo de Asiria. Nahúm anuncia la caída de Nínive.',
   'refs': ['33.1.1'], 'view': [32.5, 39.5, 16, 20],
   'reinos': [R('asiria', 'Asiria (Esarhadón)', ['ASIRIA', 'MESOP_N', 'MESOP_SUR', 'DESIERTO', 'SIRIA_N', 'SOBA', 'ARAM', 'BASAN', 'GILEAD', 'GALILEA', 'EFRAIN', 'SHARON', 'CILICIA', 'FENICIA', 'FILISTEA', 'EGIPTO', 'SINAI', 'MOAB', 'AMON', 'EDOM'], 'El imperio más grande hasta entonces.'),
              R('juda', 'Judá (Manasés)', ['JUDA', 'BENJAMIN', 'NEGEV']), R('media', 'Media', ['MEDIA']), R('urartu', 'Urartu (Ararat)', ['URARTU'], color='#7A5C99'),
              R('elam', 'Elam', ['ELAM'], color='#5B8C5A'), R('lidia', 'Lidia', ['ASIA', 'GALACIA', 'BITINIA', 'LICIA'])]},
  {'key': 'josias', 'year': -620, 'name': 'El rey Josías', 'caps': ['11.22-23', '13.34-35', '35.1-3', '34.1-3'],
   'about': 'Asiria se derrumba. Josías encuentra el libro de la ley, limpia el templo y extiende Judá hacia el norte, hasta Betel y Samaria (2 Reyes 23).',
   'refs': ['11.22.8'], 'view': [32.5, 39.0, 14, 18],
   'reinos': [R('juda', 'Judá (Josías)', ['JUDA', 'BENJAMIN', 'NEGEV', 'EFRAIN']), R('asiria', 'Asiria (cayendo)', ['ASIRIA', 'MESOP_N', 'SIRIA_N', 'SOBA', 'ARAM', 'GALILEA', 'BASAN', 'GILEAD']),
              R('babilonia', 'Babilonia (Nabopolasar)', ['MESOP_SUR', 'DESIERTO'], 'Se independiza de Asiria en el 626.'),
              R('egipto', 'Egipto (Necao)', ['EGIPTO', 'SINAI', 'FILISTEA', 'SHARON'], 'El faraón Necao mató a Josías en Meguido (2 Reyes 23:29).'),
              R('media', 'Media', ['MEDIA', 'URARTU']), R('fenicia', 'Fenicia', ['FENICIA']), R('moab', 'Moab', ['MOAB']), R('amon', 'Amón', ['AMON']), R('edom', 'Edom', ['EDOM'])]},
  {'key': 'babilonia', 'year': -580, 'name': 'Babilonia y el exilio', 'caps': ['11.24-25', '13.36-36', '24.1-5', '25.1-48', '26.1-6', '23.39-52'],
   'about': 'Nabucodonosor destruye Jerusalén y el templo (586 a. C.) y lleva cautivo a Judá: Daniel, Ezequiel. Jeremías llora sobre la ciudad.',
   'refs': ['11.25.9'], 'view': [33.5, 41.0, 16, 22],
   'reinos': [R('babilonia', 'Babilonia (Nabucodonosor)', MESOPOT + ['ELAM', 'SIRIA_N', 'SOBA', 'ARAM', 'BASAN', 'GILEAD', 'GALILEA', 'EFRAIN', 'SHARON', 'JUDA', 'BENJAMIN', 'FILISTEA', 'FENICIA', 'AMON', 'MOAB', 'EDOM', 'NEGEV'], 'Capital: Babilonia, junto al Éufrates.'),
              R('media', 'Media', ['MEDIA', 'URARTU', 'CAPADOCIA']), R('lidia', 'Lidia', ['ASIA', 'GALACIA', 'BITINIA', 'LICIA'], 'Un reino rico en Asia Menor.'),
              R('egipto', 'Egipto', ['EGIPTO', 'SINAI'])]},
  {'key': 'persia', 'year': -500, 'name': 'El imperio persa', 'caps': ['14.1-10', '15.1-13', '16.1-10', '36.1-2', '37.1-14', '38.1-4', '26.9-12'],
   'about': 'Ciro deja volver a los judíos (539 a. C.). Zorobabel, Esdras y Nehemías reconstruyen el templo y los muros. Ester es reina en Susa.',
   'refs': ['13.36.23'], 'view': [33.0, 47.0, 24, 34],
   'reinos': [R('yehud', 'Judá (provincia persa)', ['JUDA', 'BENJAMIN'], 'Los que volvieron del exilio, bajo un gobernador como Nehemías.'),
              R('persia', 'Persia', ['EGIPTO', 'SINAI', 'CIRENAICA', 'NEGEV'] + LEVANTE + ['SIRIA_N', 'NABATEA'] + MESOPOT + IRAN + ['URARTU', 'CAUCASO'] + ANATOLIA + ['CHIPRE', 'TRACIA'], '"Desde la India hasta Etiopía, sobre ciento veintisiete provincias" (Ester 1:1).'),
              R('grecia', 'Las ciudades griegas', ['GRECIA', 'MACEDONIA'], 'Persia nunca pudo conquistarlas.')]},
  {'key': 'alejandro', 'year': -323, 'name': 'Alejandro Magno', 'caps': ['26.8-8'],
   'about': 'Alejandro conquista todo el imperio persa en diez años, como lo anunció Daniel (Daniel 8). Muere joven y sus generales se reparten el reino.',
   'refs': ['26.8.21'], 'view': [33.0, 45.0, 24, 36],
   'reinos': [R('grecia', 'El imperio de Alejandro', ['GRECIA', 'MACEDONIA', 'TRACIA', 'EGIPTO', 'SINAI', 'CIRENAICA'] + LEVANTE + ['NEGEV', 'SIRIA_N'] + MESOPOT + IRAN + ANATOLIA + ['CHIPRE'], 'El griego se habla desde Egipto hasta la India.')]},
  {'key': 'ptolomeos', 'year': -250, 'name': 'Ptolomeos y seléucidas', 'caps': ['26.11-11'],
   'about': 'El "rey del sur" (Egipto) y el "rey del norte" (Siria) se pelean por Judea (Daniel 11). En Alejandría se traduce el Antiguo Testamento al griego.',
   'refs': ['26.11.5'], 'view': [33.0, 40.0, 18, 26],
   'reinos': [R('egipto', 'Ptolomeos (Egipto)', ['EGIPTO', 'SINAI', 'CIRENAICA', 'CHIPRE', 'NEGEV'] + LEVANTE, 'El "rey del sur". Capital: Alejandría.'),
              R('seleucidas', 'Seléucidas (Siria)', ['SIRIA_N', 'CILICIA'] + MESOPOT + ['ELAM', 'MEDIA', 'PERSIDE', 'IRAN_E'], 'El "rey del norte". Capital: Antioquía.'),
              R('macedonia', 'Macedonia', ['MACEDONIA', 'GRECIA', 'TRACIA']), R('partos', 'Bactria y los partos', ['BACTRIA'])]},
  {'key': 'antioco', 'year': -167, 'name': 'Antíoco y los macabeos', 'caps': ['26.11-11'],
   'about': 'Siria le quita Judea a Egipto. Antíoco Epífanes profana el templo y los macabeos se levantan; en el 164 vuelven a dedicar el templo (Janucá).',
   'refs': ['42.10.22'], 'view': [34.0, 36.0, 24, 34],
   'reinos': [R('seleucidas', 'Seléucidas (Antíoco)', ['SIRIA_N', 'CILICIA', 'SOBA', 'ARAM', 'FENICIA', 'NEGEV'] + LEVANTE[:10] + MESOPOT + ['ELAM', 'MEDIA', 'PERSIDE']),
              R('egipto', 'Ptolomeos (Egipto)', ['EGIPTO', 'SINAI', 'CIRENAICA', 'CHIPRE']), R('partos', 'Los partos', ['IRAN_E', 'BACTRIA']),
              R('roma', 'Roma', ['ITALIA', 'SICILIA', 'CERDENA', 'HISPANIA', 'ILIRIA'], 'Crece en el oeste.')]},
  {'key': 'asmoneos', 'year': -80, 'name': 'El reino de los asmoneos', 'caps': [],
   'about': 'Los judíos vuelven a tener su propio reino por casi 80 años, con reyes y sumos sacerdotes de la familia de los macabeos.',
   'refs': ['26.11.32'], 'view': [35.0, 30.0, 24, 40],
   'reinos': [R('israel', 'Reino judío (asmoneos)', ['JUDA', 'BENJAMIN', 'EFRAIN', 'GALILEA', 'SHARON', 'FILISTEA', 'GILEAD', 'NEGEV'], 'Judea, Samaria, Galilea e Idumea.'),
              R('nabateos', 'Los nabateos', ['EDOM', 'MOAB', 'NABATEA', 'AMON'], 'Capital: Petra.'),
              R('seleucidas', 'Seléucidas', ['SIRIA_N', 'SOBA', 'ARAM', 'BASAN'], 'Ya muy chicos.'), R('egipto', 'Ptolomeos (Egipto)', ['EGIPTO', 'SINAI', 'CHIPRE']),
              R('partos', 'Los partos', MESOPOT + IRAN), R('armenia', 'Armenia', ['URARTU', 'CAUCASO']), R('ponto', 'El Ponto', ['PONTO', 'CAPADOCIA']),
              R('roma', 'Roma', ROMA_OESTE + ['CIRENAICA', 'MESIA'], 'Ya domina Grecia, Hispania y el oeste de Asia Menor.')]},
  {'key': 'herodes', 'year': -5, 'name': 'Herodes y el nacimiento de Jesús', 'caps': ['39.1-2', '41.1-2'],
   'about': '"Cuando vino el cumplimiento del tiempo, Dios envió a su Hijo" (Gálatas 4:4). Augusto gobierna Roma; Herodes el Grande es rey de los judíos bajo Roma.',
   'refs': ['41.2.1'], 'view': [38.0, 22.0, 26, 50],
   'reinos': [R('herodes', 'El reino de Herodes', ['JUDA', 'BENJAMIN', 'EFRAIN', 'GALILEA', 'SHARON', 'GILEAD', 'BASAN', 'NEGEV', 'FILISTEA'], 'Herodes reconstruyó el templo. Mandó matar a los niños de Belén (Mateo 2:16).'),
              R('roma', 'El imperio romano', ROMA_OESTE + ['MACEDONIA', 'TRACIA', 'BITINIA', 'GALACIA', 'LICIA', 'CILICIA', 'SIRIA_N', 'SOBA', 'ARAM', 'FENICIA', 'CHIPRE', 'EGIPTO', 'SINAI', 'CIRENAICA', 'MAURETANIA', 'PANONIA', 'MESIA']),
              R('nabateos', 'Los nabateos', ['EDOM', 'MOAB', 'NABATEA', 'AMON']), R('partos', 'Los partos', MESOPOT + IRAN, 'Quizás de allí vinieron los magos del oriente.'),
              R('armenia', 'Armenia', ['URARTU', 'CAUCASO']), R('ponto', 'Reinos aliados de Roma', ['PONTO', 'CAPADOCIA'])]},
  {'key': 'jesus', 'year': 30, 'name': 'El ministerio de Jesús', 'caps': ['39.3-28', '40.1-16', '41.3-24', '42.1-21'],
   'about': 'Tiberio es emperador. Poncio Pilato gobierna Judea; Herodes Antipas, Galilea y Perea; Felipe, el norte (Lucas 3:1).',
   'refs': ['41.3.1'], 'view': [32.3, 35.8, 4.5, 5],
   'reinos': [R('judea', 'Judea y Samaria (Poncio Pilato)', ['JUDA', 'BENJAMIN', 'EFRAIN', 'SHARON', 'FILISTEA', 'NEGEV'], 'Provincia romana con gobernador.', color='#9C1C3B'),
              R('herodes', 'Galilea (Herodes Antipas)', ['GALILEA'], 'Aquí vivió Jesús y ministró casi siempre.'),
              R('tributo', 'Perea (Herodes Antipas)', ['GILEAD'], 'Del otro lado del Jordán.'),
              R('filipo', 'Iturea y Traconite (Felipe)', ['BASAN'], color='#4E8A8A'),
              R('roma', 'Provincia de Siria (Roma)', ['FENICIA', 'ARAM', 'SOBA', 'SIRIA_N', 'CILICIA']),
              R('nabateos', 'Los nabateos', ['EDOM', 'MOAB', 'NABATEA', 'AMON'], 'Juan el Bautista fue preso en Maqueronte, cerca de aquí.')]},
  {'key': 'iglesia', 'year': 60, 'name': 'La iglesia y los viajes de Pablo', 'caps': ['43.1-28'],
   'about': 'El evangelio sale de Jerusalén "hasta lo último de la tierra" (Hechos 1:8). Pablo funda iglesias en Asia Menor y Grecia y llega preso a Roma.',
   'refs': ['43.1.8'], 'view': [40.0, 22.0, 26, 50], 'viajes': True,
   'reinos': [R('roma', 'El imperio romano (Nerón)', ROMA_OESTE + ['MACEDONIA', 'TRACIA', 'MESIA', 'PANONIA', 'BRITANIA', 'MAURETANIA', 'BITINIA', 'GALACIA', 'LICIA', 'CILICIA', 'CAPADOCIA', 'PONTO', 'SIRIA_N', 'SOBA', 'ARAM', 'FENICIA', 'CHIPRE', 'EGIPTO', 'SINAI', 'CIRENAICA'] + ['JUDA', 'BENJAMIN', 'EFRAIN', 'GALILEA', 'SHARON', 'GILEAD', 'BASAN', 'NEGEV', 'FILISTEA'], 'Las iglesias crecen en sus ciudades: Antioquía, Éfeso, Corinto, Roma.'),
              R('nabateos', 'Los nabateos', ['EDOM', 'MOAB', 'NABATEA', 'AMON']), R('partos', 'Los partos', MESOPOT + IRAN), R('armenia', 'Armenia', ['URARTU', 'CAUCASO'])]},
  {'key': 'templo70', 'year': 70, 'name': 'Roma destruye Jerusalén', 'caps': ['39.24-24', '41.21-21'],
   'about': 'Después de una rebelión judía, Tito destruye Jerusalén y el templo, como Jesús lo había dicho: "no quedará piedra sobre piedra" (Mateo 24:2).',
   'refs': ['39.24.2'], 'view': [33.0, 30.0, 22, 40],
   'reinos': [R('roma', 'El imperio romano (Vespasiano)', ROMA_OESTE + ['MACEDONIA', 'TRACIA', 'MESIA', 'PANONIA', 'BRITANIA', 'MAURETANIA', 'BITINIA', 'GALACIA', 'LICIA', 'CILICIA', 'CAPADOCIA', 'PONTO', 'SIRIA_N', 'SOBA', 'ARAM', 'FENICIA', 'CHIPRE', 'EGIPTO', 'SINAI', 'CIRENAICA'] + ['JUDA', 'BENJAMIN', 'EFRAIN', 'GALILEA', 'SHARON', 'GILEAD', 'BASAN', 'NEGEV', 'FILISTEA']),
              R('nabateos', 'Los nabateos', ['EDOM', 'MOAB', 'NABATEA', 'AMON']), R('partos', 'Los partos', MESOPOT + IRAN), R('armenia', 'Armenia', ['URARTU', 'CAUCASO'])]},
]
for k in ('urartu', 'elam', 'filipo'):
    C.setdefault(k, '#777777')

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'atlas.json')

def zona_raster():
    """Cada píxel de tierra con el número de su zona (la primera de la lista gana)."""
    r = np.full((H, W), -1, np.int16)
    for i in reversed(range(len(ORDER))):
        pts = np.array([px(lo, la) for lo, la in Z[ORDER[i]]], np.float32)
        cv2.fillPoly(r, [np.round(pts).astype(np.int32)], int(i))
    # Bordes redondeados (como los ríos y las montañas, no líneas de regla): cada zona se "difumina" y gana la más fuerte.
    best = np.full((H, W), -1.0, np.float32); out = np.full((H, W), -1, np.int16)
    for i in range(len(ORDER)):
        b = cv2.GaussianBlur((r == i).astype(np.float32), (0, 0), 3.2)
        # la primera de la lista sigue ganando donde se pisan (un poquito más de peso)
        b = b * (1 + 0.0005 * (len(ORDER) - i))
        win = b > best
        best[win] = b[win]; out[win] = i
    out[best < 0.05] = -1
    out[~LAND] = -1
    return out

def partes(mask):
    """Contornos del reino, suavizados y simplificados, como listas de [lat, lon]."""
    m = mask.astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        if cv2.contourArea(c) < 12:
            continue
        c = cv2.approxPolyDP(c, 0.9, True)
        if len(c) < 3:
            continue
        out.append([ll(float(p[0][0]), float(p[0][1])) for p in c])
    return out

def etiqueta(mask):
    """El punto más adentro del reino (lejos de los bordes) para poner el nombre."""
    d = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    y, x = np.unravel_index(int(np.argmax(d)), d.shape)
    return ll(float(x), float(y))

def main():
    zr = zona_raster()
    idx = {z: i for i, z in enumerate(ORDER)}
    out = []
    for e in EPOCAS:
        reinos = []
        for r in e['reinos']:
            ids = [idx[z] for z in r['zonas']]
            mask = np.isin(zr, ids)
            ps = partes(mask)
            if not ps:
                print('sin forma:', e['key'], r['name']); continue
            reinos.append({'key': r['key'], 'name': r['name'], 'color': r['color'], 'about': r['about'], 'parts': ps, 'label': etiqueta(mask)})
        item = {k: v for k, v in e.items() if k != 'reinos'}
        # años para la línea: desde este hasta el siguiente
        item['reinos'] = reinos
        out.append(item)
    for i, e in enumerate(out):
        e['desde'] = e['year']
        e['hasta'] = out[i + 1]['year'] if i + 1 < len(out) else 120
    json.dump(out, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('ok', OUT, os.path.getsize(OUT), 'épocas', len(out))
    if '--ver' in sys.argv:
        ver(out)

def ver(out):
    from PIL import Image, ImageDraw
    base = np.where(LAND[..., None], np.array([236, 228, 206]), np.array([170, 205, 230])).astype('uint8')
    for e in out:
        im = Image.fromarray(base).convert('RGBA'); ov = Image.new('RGBA', im.size); d = ImageDraw.Draw(ov)
        for r in e['reinos']:
            rgb = tuple(int(r['color'][i:i + 2], 16) for i in (1, 3, 5))
            for p in r['parts']:
                d.polygon([tuple(px(lo, la)) for la, lo in p], fill=rgb + (120,), outline=rgb + (255,))
            x, y = px(r['label'][1], r['label'][0]); d.text((x - 20, y - 6), r['name'][:26], fill=(0, 0, 0, 255))
        Image.alpha_composite(im, ov).convert('RGB').save(f"/tmp/atlas-{e['key']}.png")
    print('dibujos en /tmp/atlas-*.png')

if __name__ == '__main__':
    main()
