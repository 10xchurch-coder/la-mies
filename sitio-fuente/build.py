# Arma el sitio en public/sitio/ (python3 sitio-fuente/build.py): junta las partes de src/ en un solo index.html (CSS y JS adentro),
# copia SOLO los archivos que la página usa y les pone un número de versión (así se pueden guardar
# mucho tiempo en el navegador y, si un archivo cambia, se baja el nuevo sin que nadie vea el viejo).
import os, re, shutil, glob, hashlib
S = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(S, '..', 'public', 'sitio')
# Las fotos, videos y letras ya viven en public/sitio. Para cambiar una, poné la nueva ahí con el mismo nombre
# (o en sitio-fuente/nuevas/img|v|f, que tiene prioridad).
ORIGEN = {c: (f'{S}/nuevas/{c}' if os.path.isdir(f'{S}/nuevas/{c}') else f'{OUT}/{c}') for c in ('img', 'v', 'f')}
SIEMPRE = ['img/icono.png', 'img/og.jpg']          # se usan desde afuera (pestaña del navegador, WhatsApp)

css = open(f'{S}/src/estilo.css').read()
js = open(f'{S}/src/pagina.js').read()
partes = ''.join(open(p).read() for p in sorted(glob.glob(f'{S}/src/[0-9][0-9]-*.html')))
paginas = {'index.html': open(f'{S}/src/base.html').read().replace('/*CSS*/', css).replace('/*JS*/', js).replace('<!--PARTES-->', partes)}
for extra in ('condiciones.html', '404.html', 'encuesta.html'):
    paginas[extra] = open(f'{S}/src/{extra}').read().replace('/*CSS*/', css)

# qué archivos se usan
REF = re.compile(r'(?<![\w/.-])((?:img|v|f)/[A-Za-z0-9_.-]+\.(?:webp|png|jpg|mp4|woff2))')
usados = set(SIEMPRE)
for t in paginas.values(): usados |= set(REF.findall(t))
def fuente(rel):
    carpeta, nombre = rel.split('/', 1)
    p = f'{ORIGEN[carpeta]}/{nombre}'
    return p if os.path.exists(p) else f'{OUT}/{rel}'
falta = [u for u in usados if not os.path.exists(fuente(u))]
assert not falta, f'faltan archivos: {falta}'

# copiar lo que se usa, borrar lo que no
ver = {}
for carpeta in ORIGEN: os.makedirs(f'{OUT}/{carpeta}', exist_ok=True)
for u in sorted(usados):
    src, dst = fuente(u), f'{OUT}/{u}'
    if os.path.abspath(src) != os.path.abspath(dst): shutil.copyfile(src, dst)
    ver[u] = hashlib.md5(open(dst, 'rb').read()).hexdigest()[:8]
for carpeta in ORIGEN:
    for n in os.listdir(f'{OUT}/{carpeta}'):
        if f'{carpeta}/{n}' not in usados: os.remove(f'{OUT}/{carpeta}/{n}')

# poner la versión en cada referencia (menos en las direcciones completas https://…, que usan otros sitios)
def versiona(t): return REF.sub(lambda m: f'{m.group(1)}?v={ver[m.group(1)]}' if m.group(1) in ver else m.group(1), t)
for nombre, t in paginas.items(): open(f'{OUT}/{nombre}', 'w').write(versiona(t))
for extra in ('_redirects', '_headers', 'robots.txt', 'sitemap.xml'):
    shutil.copyfile(f'{S}/src/{extra}', f'{OUT}/{extra}')
# Para que el iPhone una la app con lamies.app (contraseñas y códigos de verificación guardados en Contraseñas).
os.makedirs(f'{OUT}/.well-known', exist_ok=True)
shutil.copyfile(f'{S}/src/.well-known/apple-app-site-association', f'{OUT}/.well-known/apple-app-site-association')
peso = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
print('index.html', len(paginas['index.html'].encode()), 'bytes ·', len(usados), 'archivos usados · sitio entero', round(peso / 1e6, 2), 'MB')
