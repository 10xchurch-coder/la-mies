#!/usr/bin/env python3
"""Arma los comentarios bíblicos de dominio público (en inglés) para la app.

Fuente: el paquete abierto SOTW historical-commentary-resources (CrossWire/SWORD y HelloAO, marcados como
dominio público). Sale un archivo por autor, libro y capítulo en public/comentarios/en/<autor>/<libro>/<cap>.json:
  {"e": [[desde, hasta, "texto"], ...]}   texto con párrafos (\n\n) y **negrita**.
Uso: python3 scripts/comentarios-build.py <carpeta del paquete> [salida]
"""
import glob, html, json, os, re, sys

USFM = ['GEN','EXO','LEV','NUM','DEU','JOS','JDG','RUT','1SA','2SA','1KI','2KI','1CH','2CH','EZR','NEH','EST','JOB','PSA','PRO',
        'ECC','SNG','ISA','JER','LAM','EZK','DAN','HOS','JOL','AMO','OBA','JON','MIC','NAM','HAB','ZEP','HAG','ZEC','MAL',
        'MAT','MRK','LUK','JHN','ACT','ROM','1CO','2CO','GAL','EPH','PHP','COL','1TH','2TH','1TI','2TI','TIT','PHM','HEB',
        'JAS','1PE','2PE','1JN','2JN','3JN','JUD','REV']
AUTHORS = {'matthew-henry': 'mh', 'jamieson-fausset-brown': 'jfb', 'john-gill': 'gill'}

def from_osis(s: str) -> str:
    s = re.sub(r'<div(?=[^>]*\bsID=)(?=[^>]*type="(?:x-p|paragraph|introduction)")[^>]*/>', '\n\n', s)
    s = re.sub(r'<lb[^>]*/>', '\n', s)
    s = re.sub(r'<hi type="bold">(.*?)</hi>', r'**\1**', s, flags=re.S)
    s = re.sub(r'<title[^>]*>(.*?)</title>', r'\n\n**\1**\n\n', s, flags=re.S)
    s = re.sub(r'<hi type="super">(\d+)</hi>', r'\1', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s)
    return clean(s)

def clean(s: str) -> str:
    s = s.replace('\r', '')
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    s = re.sub(r'\*\*\s*\*\*', '', s)
    return s.strip()

def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else 'public/comentarios/en'
    count = {}
    for f in sorted(glob.glob(os.path.join(src, 'api/v3/snapshots/*/authors/*/*/*.json'))):
        parts = f.split(os.sep)
        author, book = parts[-3], parts[-2]
        if author not in AUTHORS or book not in USFM:
            continue
        d = json.load(open(f))
        rows = []
        intro = (d.get('chapter_introductions') or {}).get('chapter')
        if isinstance(intro, str) and intro.strip():
            rows.append([0, 0, clean(re.sub(r'<[^>]+>', '', intro))])
        for e in d.get('entries', []):
            if e.get('reader_visible') is False:
                continue
            osis = e.get('reader_content_osis')
            text = from_osis(osis) if osis else clean(e.get('reader_content_plain') or e.get('content_plain') or '')
            if not text:
                continue
            a, b = int(e.get('start_verse') or 0), int(e.get('end_verse') or e.get('start_verse') or 0)
            if rows and rows[-1][0] == a and rows[-1][1] == b:
                rows[-1][2] += '\n\n' + text
            else:
                rows.append([a, b, text])
        if not rows:
            continue
        code = AUTHORS[author]
        bi = USFM.index(book)
        dest = os.path.join(out, code, str(bi))
        os.makedirs(dest, exist_ok=True)
        with open(os.path.join(dest, f"{d['chapter']}.json"), 'w') as fh:
            json.dump({'e': rows}, fh, ensure_ascii=False, separators=(',', ':'))
        count[code] = count.get(code, 0) + 1
    print(count)

if __name__ == '__main__':
    main()
