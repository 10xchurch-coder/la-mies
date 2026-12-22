#!/usr/bin/env python3
"""Atlas bíblico: los reinos e imperios de cada época, dibujados a mano (aproximados) sobre el mapa.

Escribe src/data/atlas.json. Las formas son simplificadas y aproximadas: sirven para ver quién gobernaba
la región en cada época, no para medir fronteras exactas. Los puntos van como (longitud, latitud).
Para revisar cómo quedan: python3 scripts/atlas-build.py --ver  (dibuja /tmp/atlas-*.png sobre tierra y mar).
"""
import json, os, sys

# ---------- Formas (longitud, latitud) ----------
NILO = [  # el valle del Nilo y el delta (Egipto propiamente dicho)
    (29.9, 31.2), (31.0, 31.6), (32.4, 31.3), (32.6, 30.0), (32.0, 29.0), (31.6, 27.4), (32.8, 25.8), (33.1, 24.0),
    (32.7, 23.9), (32.4, 26.0), (30.9, 27.6), (30.6, 29.0), (30.3, 29.5), (30.4, 30.0), (29.9, 30.8)]
EGIPTO_IMPERIO = [  # Imperio Nuevo: hasta Nubia y por la costa de Canaán hasta Cades
    (29.9, 31.2), (31.0, 31.6), (32.4, 31.3), (34.4, 31.5), (34.75, 32.05), (35.1, 33.0), (35.6, 34.1), (36.3, 34.9),
    (36.9, 34.3), (36.7, 33.0), (36.1, 31.5), (35.5, 30.0), (35.0, 29.5), (34.0, 27.8), (32.7, 29.8), (32.0, 29.0),
    (31.6, 27.4), (32.8, 25.8), (33.1, 24.0), (32.6, 22.0), (31.0, 21.0), (31.9, 18.4), (31.3, 18.4), (30.2, 19.4),
    (30.8, 21.8), (32.3, 24.0), (32.3, 26.0), (30.9, 27.6), (30.6, 29.0), (30.3, 29.5), (30.4, 30.0), (29.9, 30.8)]
EGIPTO_GRIEGO = [  # Ptolomeos: Egipto + Cirenaica + Canaán hasta el río Eléutero
    (20.0, 32.4), (22.5, 32.9), (25.1, 31.7), (29.9, 31.2), (31.0, 31.6), (32.4, 31.3), (34.4, 31.5), (34.9, 32.6),
    (35.2, 33.3), (35.9, 34.6), (36.5, 34.4), (36.6, 33.2), (36.4, 32.0), (36.0, 31.0), (35.0, 29.5), (34.0, 27.8),
    (32.7, 29.8), (32.0, 29.0), (31.6, 27.4), (32.8, 25.8), (33.1, 24.0), (32.4, 24.0), (31.0, 26.0), (29.0, 28.0),
    (25.0, 29.0), (20.0, 30.3)]
CHIPRE = [(32.3, 34.8), (33.0, 35.4), (34.6, 35.7), (34.0, 35.0), (33.0, 34.6)]
SUMER = [(43.6, 34.0), (45.4, 33.2), (47.0, 31.6), (47.7, 30.7), (46.6, 30.2), (45.2, 30.8), (44.0, 32.0), (43.4, 33.2)]
CANAAN = [(34.25, 31.3), (34.75, 32.05), (34.97, 32.83), (35.15, 33.1), (35.65, 33.3), (35.95, 32.8), (35.9, 31.9),
          (35.6, 31.1), (35.3, 30.8), (34.6, 30.9)]
TRIBUS = [(34.85, 32.1), (34.97, 32.83), (35.15, 33.1), (35.65, 33.3), (36.0, 32.9), (36.3, 32.0), (36.0, 31.3),
          (35.55, 31.15), (35.3, 30.8), (34.75, 31.15), (34.85, 31.6)]
ISRAEL_UNIDO = [(34.25, 31.3), (34.75, 32.05), (34.97, 32.83), (35.15, 33.1), (35.65, 33.3), (36.0, 33.8),
                (36.7, 33.7), (36.9, 32.6), (36.3, 31.0), (35.6, 30.0), (35.0, 29.55), (34.6, 30.4), (34.2, 31.1)]
ISRAEL_NORTE = [(34.88, 32.3), (34.97, 32.83), (35.15, 33.05), (35.65, 33.3), (35.95, 32.9), (36.25, 32.3),
                (35.95, 31.8), (35.55, 31.85), (35.25, 31.95), (34.92, 32.05)]
JUDA = [(35.55, 31.85), (35.25, 31.95), (34.92, 32.0), (34.85, 31.6), (34.65, 31.2), (34.6, 30.6), (35.15, 30.5),
        (35.4, 31.0), (35.4, 31.5)]
FILISTEA = [(34.25, 31.3), (34.75, 32.05), (34.92, 31.95), (34.8, 31.5), (34.55, 31.25)]
FENICIA = [(35.12, 33.08), (35.3, 33.05), (35.55, 33.6), (35.95, 34.6), (35.9, 34.75), (35.6, 34.25), (35.25, 33.6)]
ARAM = [(35.95, 32.9), (35.7, 33.4), (36.2, 34.1), (37.1, 34.0), (37.4, 33.2), (36.6, 32.6)]
MOAB = [(35.55, 31.75), (36.15, 31.65), (36.1, 31.05), (35.5, 31.05)]
EDOM = [(35.45, 31.0), (36.05, 30.9), (35.8, 29.9), (35.15, 30.2)]
HITITAS = [(29.0, 39.6), (30.5, 40.8), (33.5, 41.5), (36.5, 41.3), (38.5, 40.5), (39.5, 39.0), (39.0, 37.5),
           (38.6, 36.5), (37.5, 35.5), (36.5, 34.9), (35.8, 35.4), (36.0, 36.5), (34.5, 36.7), (32.5, 36.2),
           (30.5, 36.8), (29.5, 38.0)]
ASIRIA_NUCLEO = [(42.0, 37.2), (44.0, 37.3), (45.0, 36.3), (44.6, 35.0), (43.6, 34.2), (42.4, 34.6), (41.0, 35.6),
                 (40.0, 36.6), (41.0, 37.3)]
ASIRIA = [  # el imperio en su punto más grande (c. 670 a. C., con el norte de Egipto)
    (34.9, 36.8), (36.0, 36.6), (35.8, 35.6), (35.9, 34.7), (35.2, 33.3), (34.9, 32.6), (34.4, 31.5), (32.4, 31.3),
    (31.0, 31.6), (29.9, 31.2), (30.3, 30.0), (31.3, 29.6), (32.6, 30.0), (34.0, 30.4), (35.5, 30.0), (36.5, 31.0),
    (38.5, 32.5), (40.5, 33.0), (43.0, 31.6), (44.5, 30.9), (46.5, 30.3), (47.7, 30.6), (48.3, 31.5), (47.0, 32.8),
    (46.0, 34.0), (46.5, 35.5), (45.5, 36.8), (44.0, 37.5), (42.5, 37.9), (40.5, 38.3), (38.5, 38.2), (37.0, 37.7),
    (35.5, 37.3)]
BABILONIA = [(35.8, 36.2), (36.6, 36.8), (38.5, 37.2), (40.5, 37.0), (42.5, 37.0), (43.8, 35.5), (45.3, 34.0),
             (46.8, 32.5), (48.3, 31.0), (47.8, 30.0), (46.0, 29.8), (43.0, 31.0), (39.0, 33.0), (36.5, 30.5),
             (35.0, 29.5), (34.2, 31.2), (34.9, 32.6), (35.2, 33.3), (35.8, 34.7)]
MEDIA = [(43.0, 37.2), (44.5, 39.5), (47.0, 40.5), (49.0, 38.5), (50.5, 37.0), (53.5, 36.8), (55.0, 35.0),
         (52.0, 33.0), (48.5, 33.5), (46.0, 34.5), (44.0, 36.0)]
LIDIA = [(26.5, 39.5), (28.5, 40.8), (31.0, 41.0), (33.5, 40.5), (34.5, 39.0), (33.5, 37.5), (29.5, 36.5), (27.2, 37.0)]
PERSIA = [
    (25.2, 31.6), (29.9, 31.2), (32.4, 31.3), (34.4, 31.5), (35.2, 33.3), (35.9, 34.7), (35.8, 36.3), (34.9, 36.8),
    (31.0, 36.7), (29.0, 36.6), (27.2, 37.0), (26.3, 38.3), (26.2, 39.8), (27.0, 40.5), (26.0, 41.0), (26.0, 42.0),
    (28.0, 42.5), (29.0, 41.2), (31.0, 41.2), (35.0, 42.0), (38.0, 41.0), (41.5, 41.5), (41.6, 42.5), (44.0, 42.5),
    (47.5, 41.5), (49.0, 40.0), (49.0, 38.5), (50.5, 37.0), (53.5, 36.9), (54.0, 38.0), (53.0, 40.0), (55.0, 42.0),
    (59.0, 43.0), (62.0, 42.0), (66.0, 42.0), (69.5, 41.0), (71.0, 40.0), (72.0, 38.5), (71.5, 37.0), (73.0, 35.5),
    (74.0, 34.0), (75.0, 32.0), (72.0, 28.5), (70.0, 25.0), (67.0, 24.5), (63.0, 25.2), (60.0, 25.4), (57.0, 25.7),
    (56.3, 27.0), (54.0, 26.6), (51.5, 27.9), (50.0, 29.5), (48.5, 30.0), (47.6, 29.9), (44.0, 31.0), (40.0, 32.0),
    (37.5, 30.5), (35.0, 29.5), (34.0, 27.8), (33.5, 27.0), (34.5, 25.0), (35.0, 24.0), (33.0, 24.0), (32.4, 24.0),
    (31.0, 26.0), (29.0, 28.0), (25.0, 29.0)]
GRECIA = [(26.0, 41.0), (26.0, 42.3), (24.0, 42.5), (21.0, 41.8), (19.5, 40.3), (21.1, 38.3), (21.7, 36.8),
          (23.0, 36.5), (24.0, 38.2), (23.0, 40.4)]
SELEUCIDAS = [(35.9, 34.7), (35.8, 36.3), (34.9, 36.8), (32.0, 36.5), (31.0, 38.0), (33.5, 39.0), (36.0, 38.5),
              (38.5, 38.2), (42.5, 37.9), (45.0, 37.5), (47.5, 38.5), (50.5, 37.0), (53.5, 36.9), (57.0, 36.5),
              (61.0, 35.5), (61.0, 31.0), (58.0, 27.0), (56.3, 27.0), (54.0, 26.6), (51.5, 27.9), (48.5, 30.0),
              (47.0, 29.5), (44.0, 31.0), (40.0, 32.0), (37.5, 33.0), (36.6, 33.2), (36.5, 34.4)]
SELEUCIDAS_FIN = [(35.9, 34.7), (35.8, 36.3), (36.4, 36.9), (38.0, 36.9), (38.8, 35.8), (37.8, 34.3), (36.8, 33.5),
                  (36.5, 34.4)]
HASMONEOS = [(34.3, 31.3), (34.9, 32.6), (35.1, 33.0), (35.65, 33.25), (35.95, 32.8), (36.0, 32.0), (35.6, 31.2),
             (35.3, 30.8), (34.6, 31.0)]
PARTOS = [(44.0, 36.5), (46.0, 38.5), (50.0, 37.0), (54.0, 38.0), (58.0, 38.5), (62.0, 37.5), (63.0, 34.0),
          (61.0, 30.0), (58.0, 27.0), (54.0, 26.6), (51.5, 27.9), (48.5, 30.0), (47.0, 29.5), (44.0, 31.5),
          (42.5, 34.0), (40.5, 35.5), (42.0, 36.8)]
ROMA_EUROPA = [
    (-9.3, 43.6), (-8.0, 43.7), (-1.8, 43.4), (-1.2, 46.0), (-4.5, 48.5), (-1.5, 49.6), (1.5, 50.9), (4.0, 51.8),
    (6.0, 51.8), (7.0, 50.5), (8.0, 49.0), (7.6, 47.6), (9.5, 47.6), (12.0, 48.2), (16.0, 48.3), (18.8, 47.8),
    (19.0, 46.0), (20.5, 44.8), (22.5, 44.0), (25.0, 43.7), (28.0, 44.2), (28.7, 45.0), (28.5, 43.5), (27.9, 42.5),
    (29.0, 41.2), (26.5, 40.3), (26.0, 40.8), (23.0, 40.4), (24.0, 38.2), (23.0, 36.5), (21.7, 36.8), (21.1, 38.3),
    (19.5, 40.3), (19.4, 41.8), (18.5, 42.5), (15.0, 44.3), (13.7, 45.7), (12.3, 45.4), (12.4, 44.2), (13.6, 43.5),
    (16.0, 41.9), (18.4, 40.2), (16.5, 38.4), (15.6, 38.0), (15.6, 40.0), (14.2, 40.8), (12.3, 41.7), (10.5, 42.9),
    (9.0, 44.4), (7.5, 43.8), (6.0, 43.1), (4.8, 43.4), (3.1, 43.1), (3.2, 41.9), (1.0, 41.0), (0.2, 40.0),
    (-0.3, 39.0), (0.2, 38.7), (-0.7, 37.6), (-2.1, 36.7), (-4.4, 36.7), (-5.4, 36.0), (-6.2, 36.5), (-8.9, 37.0),
    (-9.5, 38.7), (-8.9, 41.0)]
SICILIA = [(12.4, 38.1), (15.6, 38.3), (15.1, 36.7), (12.4, 37.6)]
CERDENA = [(8.4, 39.0), (9.6, 39.1), (9.8, 41.0), (9.5, 43.0), (8.6, 42.4), (8.2, 40.6)]
ROMA_ORIENTE = [
    (26.2, 39.8), (26.3, 38.3), (27.2, 37.0), (29.0, 36.6), (31.0, 36.7), (32.5, 36.1), (34.9, 36.8), (36.0, 36.6),
    (35.8, 35.6), (35.9, 34.7), (35.2, 33.3), (34.9, 32.6), (34.4, 31.5), (32.4, 31.3), (31.0, 31.6), (29.9, 31.2),
    (25.2, 31.6), (25.0, 29.0), (29.0, 28.0), (31.0, 26.0), (32.4, 24.0), (33.1, 24.0), (34.5, 25.0), (33.8, 27.0),
    (32.6, 29.9), (34.0, 30.0), (35.0, 29.6), (36.0, 31.0), (36.8, 32.5), (38.0, 33.5), (38.6, 35.5), (38.0, 36.8),
    (38.5, 38.0), (39.5, 40.0), (40.5, 41.0), (37.0, 41.2), (33.0, 42.0), (30.0, 41.2), (29.0, 41.0), (27.5, 40.3)]
ROMA_AFRICA = [(8.5, 36.9), (10.0, 37.3), (11.1, 36.9), (10.6, 35.5), (11.1, 33.2), (13.2, 32.9), (15.5, 31.5),
               (18.5, 30.4), (20.0, 31.0), (20.0, 32.5), (22.0, 32.9), (25.2, 31.6), (25.0, 30.0), (20.0, 29.5),
               (15.0, 30.5), (10.0, 31.0), (8.0, 33.0), (8.0, 35.5)]
ROMA_ASIA = [(26.2, 39.8), (26.3, 38.3), (27.2, 37.0), (29.0, 36.6), (30.0, 37.5), (31.0, 38.8), (30.0, 40.2), (27.5, 40.3)]
ROMA_GRECIA = GRECIA
HERODES = HASMONEOS

# ---------- Colores (uno por reino, siempre el mismo) ----------
C = {'egipto': '#C9A227', 'sumer': '#8E6CBF', 'canaan': '#7A8B3C', 'hititas': '#8B5A2B', 'israel': '#2F8F5B',
     'juda': '#1F7A8C', 'filistea': '#7D7D7D', 'fenicia': '#3A8FD6', 'aram': '#A0522D', 'moab': '#B07A4F',
     'edom': '#C2703D', 'asiria': '#B3261E', 'babilonia': '#6A3FA0', 'media': '#D16BA5', 'lidia': '#B8964E',
     'persia': '#E07B1F', 'grecia': '#2E63B8', 'seleucidas': '#3F51B5', 'partos': '#6D4C41', 'roma': '#9C1C3B'}

def R(key, name, parts, about, label=None):
    return {'key': key, 'name': name, 'color': C[key], 'about': about,
            'parts': [[[round(la, 2), round(lo, 2)] for lo, la in p] for p in parts],
            **({'label': [label[1], label[0]]} if label else {})}

EPOCAS = [
    {'key': 'patriarcas', 'name': 'Los patriarcas', 'year': -1900, 'desde': -2300, 'hasta': -1600,
     'about': 'Abraham sale de Ur de los caldeos y Dios le promete la tierra de Canaán. Egipto y Babilonia ya eran reinos antiguos.',
     'refs': ['1.12.1'], 'view': [31.5, 40.0, 13, 16],
     'reinos': [R('sumer', 'Sumer y Babilonia', [SUMER], 'Las ciudades entre los ríos Tigris y Éufrates. Allí estaba Ur, de donde salió Abraham.', (45.6, 31.6)),
                R('egipto', 'Egipto', [NILO], 'El reino a orillas del Nilo. José llegó a ser el segundo del faraón.', (31.3, 27.5)),
                R('canaan', 'Canaán', [CANAAN], 'Ciudades pequeñas, cada una con su rey. La tierra que Dios prometió a Abraham.', (35.2, 31.7))]},
    {'key': 'exodo', 'name': 'Egipto y el éxodo', 'year': -1450, 'desde': -1600, 'hasta': -1451,
     'about': 'Egipto es el imperio más fuerte del mundo y domina Canaán. Dios saca a Israel de la esclavitud con mano fuerte.',
     'refs': ['2.12.40'], 'view': [31.0, 34.0, 13, 14],
     'reinos': [R('egipto', 'Egipto (Imperio Nuevo)', [EGIPTO_IMPERIO], 'En su época más grande: desde Nubia hasta el norte de Canaán.', (31.3, 27.5)),
                R('hititas', 'Los hititas', [HITITAS], 'Un imperio fuerte en Asia Menor, rival de Egipto.', (34.0, 39.3))]},
    {'key': 'jueces', 'name': 'La conquista y los jueces', 'year': -1200, 'desde': -1451, 'hasta': -1095,
     'about': 'Israel entra en Canaán con Josué. Después, cada uno hace lo que bien le parece y Dios levanta jueces.',
     'refs': ['7.21.25'], 'view': [32.0, 35.5, 7, 8],
     'reinos': [R('israel', 'Las tribus de Israel', [TRIBUS], 'Las doce tribus, sin rey, repartidas en la tierra.', (35.35, 32.3)),
                R('filistea', 'Los filisteos', [FILISTEA], 'Cinco ciudades en la costa: Gaza, Ascalón, Asdod, Ecrón y Gat.', (34.45, 31.6)),
                R('fenicia', 'Fenicia', [FENICIA], 'Tiro y Sidón: marineros y comerciantes.', (35.55, 33.9)),
                R('moab', 'Moab', [MOAB], 'Al este del mar Muerto. De allí era Rut.', (35.85, 31.4)),
                R('egipto', 'Egipto', [NILO], 'Ya más débil que antes.', (31.3, 27.5))]},
    {'key': 'reino', 'name': 'El reino unido', 'year': -970, 'desde': -1095, 'hasta': -975,
     'about': 'Saúl, David y Salomón. Israel llega a su tamaño más grande y se construye el templo en Jerusalén.',
     'refs': ['11.4.21'], 'view': [32.0, 35.5, 7, 8],
     'reinos': [R('israel', 'Israel (David y Salomón)', [ISRAEL_UNIDO], 'Un solo reino, con Jerusalén como capital.', (35.6, 31.9)),
                R('fenicia', 'Fenicia', [FENICIA], 'Hiram, rey de Tiro, mandó cedros para el templo.', (35.55, 33.9)),
                R('egipto', 'Egipto', [NILO], 'Salomón se casó con la hija del faraón.', (31.3, 27.5))]},
    {'key': 'dividido', 'name': 'El reino dividido', 'year': -850, 'desde': -975, 'hasta': -722,
     'about': 'Después de Salomón el reino se parte en dos: Israel al norte y Judá al sur. Los profetas llaman al pueblo a volver a Dios.',
     'refs': ['11.12.19'], 'view': [33.0, 38.0, 10, 12],
     'reinos': [R('israel', 'Israel (norte)', [ISRAEL_NORTE], 'Diez tribus. Capital: Samaria.', (35.3, 32.5)),
                R('juda', 'Judá (sur)', [JUDA], 'Los reyes de la familia de David. Capital: Jerusalén.', (35.0, 31.3)),
                R('aram', 'Aram (Siria)', [ARAM], 'Damasco. Muchas guerras con Israel.', (36.5, 33.5)),
                R('fenicia', 'Fenicia', [FENICIA], 'Jezabel era hija del rey de Sidón.', (35.55, 33.9)),
                R('filistea', 'Los filisteos', [FILISTEA], '', (34.45, 31.6)),
                R('moab', 'Moab', [MOAB], '', (35.85, 31.4)), R('edom', 'Edom', [EDOM], '', (35.6, 30.5)),
                R('asiria', 'Asiria', [ASIRIA_NUCLEO], 'Crece cada vez más. Nínive es su gran ciudad (Jonás).', (42.8, 36.0))]},
    {'key': 'asiria', 'name': 'El imperio asirio', 'year': -670, 'desde': -722, 'hasta': -612,
     'about': 'Asiria destruye Samaria (722 a. C.) y se lleva cautivo a Israel. Judá queda en pie: Dios libra a Ezequías.',
     'refs': ['12.17.6'], 'view': [32.5, 39.0, 13, 16],
     'reinos': [R('asiria', 'Asiria', [ASIRIA], 'El imperio más grande hasta entonces. Capital: Nínive.', (41.5, 35.0)),
                R('juda', 'Judá', [JUDA], 'Sigue con sus reyes, pagando tributo a Asiria.', (35.0, 31.3))]},
    {'key': 'babilonia', 'name': 'Babilonia y el exilio', 'year': -580, 'desde': -612, 'hasta': -539,
     'about': 'Nabucodonosor destruye Jerusalén y el templo (586 a. C.). Judá va cautivo a Babilonia: Daniel, Ezequiel.',
     'refs': ['12.25.9'], 'view': [34.0, 40.0, 14, 18],
     'reinos': [R('babilonia', 'Babilonia', [BABILONIA], 'Nabucodonosor. Capital: Babilonia, junto al Éufrates.', (40.5, 34.0)),
                R('media', 'Media', [MEDIA], 'Pronto se une con Persia.', (48.5, 36.0)),
                R('lidia', 'Lidia', [LIDIA], 'Un reino rico en Asia Menor.', (30.5, 38.8)),
                R('egipto', 'Egipto', [NILO], '', (31.3, 27.5))]},
    {'key': 'persia', 'name': 'El imperio persa', 'year': -500, 'desde': -539, 'hasta': -331,
     'about': 'Ciro deja volver a los judíos. Esdras y Nehemías reconstruyen el templo y los muros. Ester es reina en Susa.',
     'refs': ['14.36.22'], 'view': [33.0, 47.0, 24, 32],
     'reinos': [R('persia', 'Persia', [PERSIA], 'Desde Egipto hasta la India: “ciento veintisiete provincias” (Ester 1:1).', (52.0, 32.5))]},
    {'key': 'alejandro', 'name': 'Alejandro Magno', 'year': -323, 'desde': -331, 'hasta': -301,
     'about': 'Alejandro conquista el imperio persa en pocos años (Daniel 8). Muere joven y su reino se reparte entre sus generales.',
     'refs': ['27.8.21'], 'view': [33.0, 45.0, 24, 34],
     'reinos': [R('grecia', 'El imperio de Alejandro', [PERSIA, GRECIA], 'Del mar Adriático a la India. El griego se habla en todas partes.', (52.0, 32.5))]},
    {'key': 'griegos', 'name': 'Ptolomeos y seléucidas', 'year': -250, 'desde': -301, 'hasta': -167,
     'about': 'Los reyes “del sur” (Egipto) y “del norte” (Siria) se pelean por Judea (Daniel 11). En Egipto se traduce el Antiguo Testamento al griego.',
     'refs': ['27.11.5'], 'view': [32.5, 40.0, 16, 22],
     'reinos': [R('egipto', 'Ptolomeos (Egipto)', [EGIPTO_GRIEGO, CHIPRE], 'El “rey del sur”. Capital: Alejandría.', (29.5, 27.5)),
                R('seleucidas', 'Seléucidas (Siria)', [SELEUCIDAS], 'El “rey del norte”. Capital: Antioquía.', (45.0, 34.0))]},
    {'key': 'macabeos', 'name': 'Los macabeos', 'year': -100, 'desde': -167, 'hasta': -63,
     'about': 'Antíoco profana el templo; los macabeos se levantan y los judíos vuelven a tener su reino por un tiempo (Janucá).',
     'refs': ['43.10.22'], 'view': [35.0, 32.0, 22, 34],
     'reinos': [R('israel', 'Reino judío (asmoneos)', [HASMONEOS], 'Judea, Samaria, Galilea e Idumea.', (35.2, 31.9)),
                R('seleucidas', 'Seléucidas', [SELEUCIDAS_FIN], 'Ya muy chicos.', (37.4, 35.3)),
                R('egipto', 'Ptolomeos (Egipto)', [NILO], '', (31.3, 27.5)),
                R('partos', 'Los partos', [PARTOS], 'Al este del Éufrates.', (53.0, 33.0)),
                R('roma', 'Roma', [ROMA_GRECIA, ROMA_ASIA, SICILIA, CERDENA], 'Roma ya domina Grecia y el oeste de Asia Menor.', (22.5, 39.3))]},
    {'key': 'jesus', 'name': 'Jesús y el imperio romano', 'year': 30, 'desde': -63, 'hasta': 33,
     'about': '“Cuando vino el cumplimiento del tiempo, Dios envió a su Hijo” (Gálatas 4:4). Roma gobierna todo el Mediterráneo.',
     'refs': ['48.4.4'], 'view': [38.0, 22.0, 24, 44],
     'reinos': [R('roma', 'El imperio romano', [ROMA_EUROPA, ROMA_ORIENTE, ROMA_AFRICA, SICILIA, CERDENA], 'César Augusto, después Tiberio. Por los caminos romanos el evangelio llegará lejos.', (14.0, 46.5)),
                R('israel', 'Judea y Galilea (Herodes y sus hijos)', [HERODES], 'Reyes judíos bajo Roma; en Judea, el gobernador Poncio Pilato.', (35.2, 31.9)),
                R('partos', 'Los partos', [PARTOS], 'Fuera de Roma. Quizás de allí vinieron los magos del oriente.', (53.0, 33.0))]},
    {'key': 'iglesia', 'name': 'La iglesia primitiva', 'year': 60, 'desde': 33, 'hasta': 120,
     'about': 'El evangelio sale de Jerusalén a Judea, Samaria y hasta lo último de la tierra (Hechos 1:8). Pablo llega a Roma.',
     'refs': ['44.1.8'], 'view': [38.0, 22.0, 24, 44], 'viajes': True,
     'reinos': [R('roma', 'El imperio romano', [ROMA_EUROPA, ROMA_ORIENTE, ROMA_AFRICA, SICILIA, CERDENA], 'Las iglesias crecen en sus ciudades: Antioquía, Éfeso, Corinto, Roma.', (14.0, 46.5)),
                R('partos', 'Los partos', [PARTOS], '', (53.0, 33.0))]},
]

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'atlas.json')

def main():
    # refs: "libro(0-65).capitulo.versiculo" (libro 1 = Génesis → índice 0)
    for e in EPOCAS:
        e['refs'] = [f"{int(r.split('.')[0]) - 1}.{r.split('.')[1]}.{r.split('.')[2]}" for r in e['refs']]
    json.dump(EPOCAS, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('ok', OUT, os.path.getsize(OUT))
    if '--ver' in sys.argv:
        ver()

def ver():
    from PIL import Image, ImageDraw
    from global_land_mask import globe
    import numpy as np
    W, H = 1400, 800; lo0, lo1, la0, la1 = -12, 78, 15, 55
    lons = np.linspace(lo0, lo1, W); lats = np.linspace(la1, la0, H)
    LO, LA = np.meshgrid(lons, lats)
    land = globe.is_land(LA, LO)
    base = np.where(land[..., None], np.array([236, 228, 206]), np.array([170, 205, 230])).astype('uint8')
    def xy(la, lo): return ((lo - lo0) / (lo1 - lo0) * W, (la1 - la) / (la1 - la0) * H)
    for e in EPOCAS:
        im = Image.fromarray(base).convert('RGBA'); ov = Image.new('RGBA', im.size); d = ImageDraw.Draw(ov)
        for r in e['reinos']:
            c = r['color']; rgb = tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
            for p in r['parts']:
                pts = [xy(la, lo) for la, lo in p]
                d.polygon(pts, fill=rgb + (110,), outline=rgb + (255,))
            if 'label' in r:
                x, y = xy(*r['label']); d.text((x - 20, y - 6), r['name'][:22], fill=(0, 0, 0, 255))
        Image.alpha_composite(im, ov).convert('RGB').save(f"/tmp/atlas-{e['key']}.png")
    print('dibujos en /tmp/atlas-*.png')

if __name__ == '__main__':
    main()
