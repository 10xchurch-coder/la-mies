#!/usr/bin/env python3
"""Cambia la voz de Dios en los capítulos ya grabados, sin volver a grabar todo el capítulo.

Cada capítulo grabado es una fila de pedazos (uno por voz) con 0,4 s de silencio puro entre ellos (juntar.py).
Se corta el mp3 en esos silencios, se cambian solo los pedazos de Dios por los nuevos y se vuelve a unir.
Si la cantidad de silencios no coincide con la cantidad de pedazos del plan, ese capítulo NO se toca (se avisa).

Uso:
  python3 cambiar_dios.py pedidos VOZ_ID            -> dios/pedidos.json (todos los pedazos de Dios a grabar de nuevo,
                                                     en tandas de 12 para generate_audio_batch)
  python3 cambiar_dios.py armar AUDIO_DIR HECHOS    -> cambia los capítulos en AUDIO_DIR (copia de la rama audio-rvg).
                                                     HECHOS = json {"LL-CC#i": "hf_..._<job>"} con los pedazos nuevos.
  python3 cambiar_dios.py probar LL CC MP3 NUEVO.mp3 SALIDA.mp3  -> prueba con un solo capítulo
"""
import json, os, re, subprocess, sys, tempfile, urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
VIEJA = '6f98d3dd-324f-4845-8c28-c1d1647a06cd'   # Marcus
BASE = 'https://d8j0ntlcm91z4.cloudfront.net/user_3MOp2KrVxlULBbdqXUEM1sjRuXl/'
F = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,asetnsamples=n=1024,loudnorm=I=-18:TP=-2'


def ff(*a):
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', *a], check=True)


def plan(key):
    return json.load(open(os.path.join(AQUI, 'planes', f'{key}.json')))


def pedazos(p):
    """Los pedidos del plan, en orden (index 0, 1, 2...)."""
    out = {}
    for b in p['batches']:
        for r in b: out[r['index']] = r['params']
    return [out[i] for i in range(len(out))]


def silencios(wav):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', 'silencedetect=n=-90dB:d=0.3', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    ini = [float(x) for x in re.findall(r'silence_start: ([0-9.]+)', err)]
    fin = [float(x) for x in re.findall(r'silence_end: ([0-9.]+)', err)]
    return list(zip(ini, fin))


def cambiar(key, mp3, nuevos, salida):
    """nuevos: {indice: archivo mp3 nuevo}. Devuelve un texto con lo que pasó."""
    p = plan(key)
    ped = pedazos(p)
    tmp = tempfile.mkdtemp()
    ff('-i', mp3, '-ar', '44100', '-ac', '1', f'{tmp}/todo.wav')
    sil = silencios(f'{tmp}/todo.wav')
    if len(sil) != len(ped):
        return f'{key}: NO se tocó (hay {len(sil)} silencios y {len(ped)} pedazos)'
    ff('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.4', f'{tmp}/sil.wav')
    lista, desde = [], 0.0
    for i, (s0, s1) in enumerate(sil):
        if i in nuevos:
            ff('-i', nuevos[i], '-ar', '44100', '-ac', '1', '-af', F, f'{tmp}/{i}.wav')
        else:
            ff('-i', f'{tmp}/todo.wav', '-ss', f'{desde:.4f}', '-to', f'{s0:.4f}', '-c', 'copy', f'{tmp}/{i}.wav')
        lista += [f"file '{tmp}/{i}.wav'", f"file '{tmp}/sil.wav'"]
        desde = s1
    open(f'{tmp}/l.txt', 'w').write('\n'.join(lista))
    ff('-f', 'concat', '-safe', '0', '-i', f'{tmp}/l.txt', '-c:a', 'libmp3lame', '-b:a', '48k', salida)
    return f'{key}: {len(nuevos)} pedazos de Dios cambiados'


def main():
    cmd = sys.argv[1]
    if cmd == 'pedidos':
        voz = sys.argv[2]
        todos = []
        for f in sorted(os.listdir(os.path.join(AQUI, 'planes'))):
            key = f[:-5]
            for i, prm in enumerate(pedazos(plan(key))):
                if prm.get('voice_id') == VIEJA:
                    todos.append({'id': f'{key}#{i}', 'params': {**prm, 'voice_id': voz, 'use_case': 'character'}})
        os.makedirs(os.path.join(AQUI, 'dios'), exist_ok=True)
        tandas = [[{'index': n, 'params': t['params']} for n, t in enumerate(todos[k:k + 12], k)] for k in range(0, len(todos), 12)]
        json.dump({'ids': [t['id'] for t in todos], 'batches': tandas}, open(os.path.join(AQUI, 'dios', 'pedidos.json'), 'w'), ensure_ascii=False)
        print(len(todos), 'pedazos de Dios en', len({t["id"].split("#")[0] for t in todos}), 'capítulos,', len(tandas), 'tandas')
    elif cmd == 'armar':
        audio, hechos = sys.argv[2], json.load(open(sys.argv[3]))
        # Solo los capítulos con TODOS sus pedazos de Dios ya grabados, y una sola vez cada uno (dios/armados.json).
        ids = json.load(open(os.path.join(AQUI, 'dios', 'pedidos.json')))['ids']
        falta = {k.split('#')[0] for k in ids if k not in hechos}
        apath = os.path.join(AQUI, 'dios', 'armados.json')
        armados = set(json.load(open(apath))) if os.path.exists(apath) else set()
        por = {}
        for k, name in hechos.items():
            key, i = k.split('#'); por.setdefault(key, {})[int(i)] = name
        tmp = tempfile.mkdtemp()
        for key, d in sorted(por.items()):
            if key in falta or key in armados: continue
            ll, cc = key.split('-')
            mp3 = os.path.join(audio, ll, f'{cc}.mp3')
            nuevos = {}
            for i, name in d.items():
                dst = f'{tmp}/{key}-{i}.mp3'
                if not os.path.exists(dst): urllib.request.urlretrieve(BASE + name + '.mp3', dst)
                nuevos[i] = dst
            out = f'{tmp}/{key}.mp3'
            msg = cambiar(key, mp3, nuevos, out)
            if 'NO se tocó' not in msg:
                os.replace(out, mp3)
                armados.add(key)
                json.dump(sorted(armados), open(apath, 'w'))
            print(msg, flush=True)
    elif cmd == 'probar':
        ll, cc, mp3, nuevo, salida = sys.argv[2:7]
        key = f'{int(ll):02d}-{int(cc):02d}'
        idx = [i for i, prm in enumerate(pedazos(plan(key))) if prm.get('voice_id') == VIEJA]
        print(cambiar(key, mp3, {i: nuevo for i in idx}, salida))


if __name__ == '__main__':
    main()
