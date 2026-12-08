"""Arma las capturas de la tienda: titular + pantalla real de la app dentro de un teléfono."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os

RAW = '/tmp/st/raw/'
OUT = '/tmp/st/out/'
os.makedirs(OUT, exist_ok=True)

CAMPO = (13, 42, 28)
MIES = (31, 107, 69)
CLARO = (82, 201, 138)
TRIGO = (237, 190, 79)
PAPEL = (246, 241, 228)

# (archivo, fondo, colores de texto, tope de la tab bar a ocultar en px del original, es, en)
SLIDES = [
    ('mapa-equipo.png', CAMPO, 'light', 'Salí a evangelizar casa por casa', 'El mapa marca cada cuadra que recorrés, y ves al equipo en vivo.',
     'Go door to door with your team', 'The map marks every block you walk and shows your team live.'),
    ('mapa-volantes.png', MIES, 'light', 'Sabé qué calles faltan', 'Volantes en naranja, puertas en verde. Nada se repite, nada se olvida.',
     'See which streets are left', 'Flyers in orange, doors in green. Nothing repeated, nothing forgotten.'),
    ('mapa-contacto.png', PAPEL, 'dark', 'Cada contacto, en segundos', 'Nombre, si escuchó el evangelio y si prometió venir.',
     'Save every contact in seconds', 'Name, whether they heard the gospel, and if they promised to come.'),
    ('seguimiento.png', TRIGO, 'dark', 'Que nadie se pierda', 'La app te dice a quién escribir, con el WhatsApp ya escrito.',
     'No one falls through the cracks', 'The app tells you who to message, with the WhatsApp text ready.'),
    ('asistencia.png', CAMPO, 'light', 'Asistencia tocando caras', 'Por reunión y por clase. Ves quién faltó y lo seguís.',
     'Attendance by tapping faces', 'By service and by class. See who missed and follow up.'),
    ('home.jpg', MIES, 'light', 'Toda tu iglesia en una app', 'Oración urgente, anuncios, versículo del día y mucho más.',
     'Your whole church in one app', 'Urgent prayer, announcements, verse of the day and more.'),
    ('biblia.jpg', PAPEL, 'dark', 'Tu Biblia, marcada a tu manera', 'Resaltá y subrayá con el color que quieras. Notas y versículos guardados.',
     'Mark your Bible your way', 'Highlight and underline in any color. Notes and saved verses.'),
    ('plan.jpg', CAMPO, 'light', 'Leé la Biblia cada día', 'Planes de lectura con recordatorio antes de que termine el día.',
     'Read the Bible every day', 'Reading plans with a reminder before the day ends.'),
    ('informe.png', TRIGO, 'dark', 'El informe de cada semana', 'Salidas, casas visitadas, asistencia y visitas nuevas, solo.',
     'A report every week', 'Outings, homes visited, attendance and new visitors, automatically.'),
    ('finanzas.png', MIES, 'light', 'Finanzas claras', 'Ofrendas, gastos y fondos con comprobantes. Solo para quien tiene permiso.',
     'Clear church finances', 'Offerings, expenses and funds with receipts. Only for authorized people.'),
]


def font(path, size, axes):
    f = ImageFont.truetype(path, size)
    f.set_variation_by_axes(axes)
    return f


def wrap(draw, text, f, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=f) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = Image.new('RGBA', im.size)
    out.paste(im, (0, 0), m)
    return out


def phone(screen, w):
    """Pantalla dentro de un teléfono oscuro con bordes redondeados."""
    sh = int(screen.height * w / screen.width)
    scr = rounded(screen.resize((w, sh), Image.LANCZOS).convert('RGB'), int(w * 0.085))
    bez = int(w * 0.028)
    body = Image.new('RGBA', (w + bez * 2, sh + bez * 2), (0, 0, 0, 0))
    ImageDraw.Draw(body).rounded_rectangle((0, 0, body.width - 1, body.height - 1), int(w * 0.11), fill=(18, 20, 19, 255))
    body.alpha_composite(scr, (bez, bez))
    return body


def shadow(size, r, blur):
    s = Image.new('RGBA', size, (0, 0, 0, 0))
    ImageDraw.Draw(s).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), r, fill=(0, 0, 0, 110))
    return s.filter(ImageFilter.GaussianBlur(blur))


def text_block(d, W, x0, y, title, sub, tone, tsize, ssize, maxw, center=True):
    tf = font('/tmp/st/fraunces.ttf', tsize, [72, 620])
    sf = font('/tmp/st/figtree.ttf', ssize, [500])
    tc = (255, 255, 255) if tone == 'light' else CAMPO
    sc = (205, 233, 216) if tone == 'light' else (58, 74, 62)
    for line in wrap(d, title, tf, maxw):
        lw = d.textlength(line, font=tf)
        d.text((x0 + (maxw - lw) / 2 if center else x0, y), line, font=tf, fill=tc)
        y += int(tsize * 1.1)
    y += int(ssize * 0.55)
    for line in wrap(d, sub, sf, maxw):
        lw = d.textlength(line, font=sf)
        d.text((x0 + (maxw - lw) / 2 if center else x0, y), line, font=sf, fill=sc)
        y += int(ssize * 1.35)
    return y


def iphone(i, s, lang, W=1320, H=2868, tag='iphone'):
    fn, bg, tone, es_t, es_s, en_t, en_s = s
    title, sub = (es_t, es_s) if lang == 'es' else (en_t, en_s)
    canvas = Image.new('RGBA', (W, H), bg + (255,))
    d = ImageDraw.Draw(canvas)
    y = text_block(d, W, int(W * 0.08), int(H * 0.06), title, sub, tone, int(W * 0.088), int(W * 0.04), int(W * 0.84))
    scr = Image.open(RAW + fn)
    pw = int(W * 0.8)
    ph = phone(scr, pw)
    top = y + int(H * 0.03)
    x = (W - ph.width) // 2
    sh = shadow(ph.size, int(pw * 0.11), 40)
    canvas.alpha_composite(sh, (x, top + 30))
    canvas.alpha_composite(ph, (x, top))
    canvas.convert('RGB').save(f'{OUT}{tag}-{lang}-{i + 1:02d}.png')


def ipad(i, pair, lang, W=2064, H=2752):
    a, b = pair
    fn1, bg, tone, es_t, es_s, en_t, en_s = a
    title, sub = (es_t, es_s) if lang == 'es' else (en_t, en_s)
    canvas = Image.new('RGBA', (W, H), bg + (255,))
    d = ImageDraw.Draw(canvas)
    y = text_block(d, W, int(W * 0.1), int(H * 0.06), title, sub, tone, int(W * 0.06), int(W * 0.026), int(W * 0.8))
    pw = int(W * 0.40)
    gap = int(W * 0.05)
    for k, s in enumerate((a, b)):
        ph = phone(Image.open(RAW + s[0]), pw)
        x = (W - (ph.width * 2 + gap)) // 2 + k * (ph.width + gap)
        top = y + int(H * 0.035) + (0 if k == 0 else int(H * 0.04))
        canvas.alpha_composite(shadow(ph.size, int(pw * 0.11), 40), (x, top + 30))
        canvas.alpha_composite(ph, (x, top))
    canvas.convert('RGB').save(f'{OUT}ipad-{lang}-{i + 1:02d}.png')


for lang in ('es', 'en'):
    for i, s in enumerate(SLIDES):
        iphone(i, s, lang)
    # Google: 8 (sin la segunda del mapa y sin finanzas)
    for j, s in enumerate([SLIDES[k] for k in (0, 2, 3, 4, 5, 6, 7, 8)]):
        iphone(j, s, lang, W=1080, H=1920, tag='play')
    for j, pair in enumerate([(SLIDES[0], SLIDES[1]), (SLIDES[3], SLIDES[2]), (SLIDES[4], SLIDES[8]), (SLIDES[5], SLIDES[6]), (SLIDES[7], SLIDES[9])]):
        ipad(j, pair, lang)
print('ok')
