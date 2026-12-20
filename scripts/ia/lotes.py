#!/usr/bin/env python3
"""Trabajos grandes de IA para la Biblia de La Mies, con la "Batch API" de Anthropic (Claude Opus 5.5, mitad de precio).

Qué hace (cada vez que corre, desde el flujo de GitHub "Lotes de IA"):
  1. Baja los resultados de los lotes que terminaron y los guarda en ia/hecho/<trabajo>/<etapa>/<libro>.jsonl.
  2. Arma los archivos finales que ya están completos (comentarios en español, diccionarios).
  3. Manda lo que falta: primero la etapa T (traducir o escribir), después la etapa R (revisar y corregir).
Nunca gasta más que el tope (TOPE_USD). Lleva la cuenta de lo gastado en ia/estado.json.

Trabajos:
  jfb, mh, gill   traducir al español los comentarios de dominio público (public/comentarios/en → es)
  lamies          comentario nuevo de toda la Biblia, en español (public/comentarios/es/lamies)
  strong-g/-h     diccionario de Strong (griego y hebreo) en español (public/diccionario/strong-es-*.json)
  easton          diccionario bíblico de Easton en español (public/diccionario/easton-es.json)

Uso: python3 scripts/ia/lotes.py [--seco] [--solo jfb,mh] [--etapa T]
  --seco: no manda nada, solo cuenta cuánto mandaría y cuánto costaría.
Variables: LOTE_URL (función lote-ia), LOTE_TOKEN, SUPABASE_PUBLISHABLE.
"""
import argparse, glob, json, os, re, sys, time, urllib.request, urllib.error

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
IA = os.path.join(ROOT, 'ia')
MODEL = 'claude-opus-5-5'
PRICE_IN, PRICE_OUT = 2.0, 10.0          # USD por millón de tokens, Batch API de Opus 5.5
TOPE_USD = float(os.environ.get('TOPE_USD', '665'))
MAX_LOTE_BYTES = 6_000_000                # cada lote que se manda (pasa por la función de Supabase)
MAX_LOTE_REQ = 2000

BOOKS = ['Génesis', 'Éxodo', 'Levítico', 'Números', 'Deuteronomio', 'Josué', 'Jueces', 'Rut', '1 Samuel', '2 Samuel', '1 Reyes',
         '2 Reyes', '1 Crónicas', '2 Crónicas', 'Esdras', 'Nehemías', 'Ester', 'Job', 'Salmos', 'Proverbios', 'Eclesiastés', 'Cantares',
         'Isaías', 'Jeremías', 'Lamentaciones', 'Ezequiel', 'Daniel', 'Oseas', 'Joel', 'Amós', 'Abdías', 'Jonás', 'Miqueas', 'Nahúm',
         'Habacuc', 'Sofonías', 'Hageo', 'Zacarías', 'Malaquías', 'Mateo', 'Marcos', 'Lucas', 'Juan', 'Hechos', 'Romanos',
         '1 Corintios', '2 Corintios', 'Gálatas', 'Efesios', 'Filipenses', 'Colosenses', '1 Tesalonicenses', '2 Tesalonicenses',
         '1 Timoteo', '2 Timoteo', 'Tito', 'Filemón', 'Hebreos', 'Santiago', '1 Pedro', '2 Pedro', '1 Juan', '2 Juan', '3 Juan',
         'Judas', 'Apocalipsis']
ABREV_ES = ('Gn, Éx, Lv, Nm, Dt, Jos, Jue, Rt, 1 S, 2 S, 1 R, 2 R, 1 Cr, 2 Cr, Esd, Neh, Est, Job, Sal, Pr, Ec, Cnt, Is, Jer, Lm, Ez, '
            'Dn, Os, Jl, Am, Abd, Jon, Mi, Nah, Hab, Sof, Hag, Zac, Mal, Mt, Mr, Lc, Jn, Hch, Ro, 1 Co, 2 Co, Gá, Ef, Fil, Col, 1 Ts, '
            '2 Ts, 1 Ti, 2 Ti, Tit, Flm, He, Stg, 1 P, 2 P, 1 Jn, 2 Jn, 3 Jn, Jud, Ap')

# ---------------------------------------------------------------- textos bíblicos
_rvg, _kjv = {}, {}
def rvg(b):
    if b not in _rvg: _rvg[b] = json.load(open(os.path.join(ROOT, f'src/data/bible/rvg/{b:02d}.json')))
    return _rvg[b]
def kjv(b):
    if b not in _kjv:
        p = os.path.join(ROOT, f'src/data/bible/kjv/{b:02d}.json')
        _kjv[b] = json.load(open(p)) if os.path.exists(p) else []
    return _kjv[b]
def verse_lines(b, c, vs, fn=rvg):
    ch = fn(b)[c - 1] if 0 < c <= len(fn(b)) else []
    return [f'{BOOKS[b]} {c}:{v} {ch[v - 1]}' for v in vs if 0 < v <= len(ch)]

# Citas en inglés (abreviaturas de JFB, Gill, Easton y números romanos de Matthew Henry) → libro.
EN_BOOKS = [
    ['genesis', 'gen', 'ge', 'gn'], ['exodus', 'exod', 'exo', 'ex'], ['leviticus', 'lev', 'le', 'lv'], ['numbers', 'num', 'nu', 'nm'],
    ['deuteronomy', 'deut', 'deu', 'de', 'dt'], ['joshua', 'josh', 'jos'], ['judges', 'judg', 'jdg', 'jud'], ['ruth', 'ru'],
    ['1 samuel', '1 sam', '1sa', '1 sa', 'i sam'], ['2 samuel', '2 sam', '2sa', '2 sa', 'ii sam'], ['1 kings', '1 kgs', '1ki', '1 ki', 'i kings'],
    ['2 kings', '2 kgs', '2ki', '2 ki', 'ii kings'], ['1 chronicles', '1 chron', '1ch', '1 ch', '1 chr'], ['2 chronicles', '2 chron', '2ch', '2 ch', '2 chr'],
    ['ezra', 'ezr'], ['nehemiah', 'neh', 'ne'], ['esther', 'esth', 'es'], ['job'], ['psalms', 'psalm', 'psa', 'ps'], ['proverbs', 'prov', 'pro', 'pr'],
    ['ecclesiastes', 'eccl', 'eccles', 'ec'], ['song of solomon', 'song', 'canticles', 'so', 'song of songs'], ['isaiah', 'isa', 'is'],
    ['jeremiah', 'jer'], ['lamentations', 'lam', 'la'], ['ezekiel', 'ezek', 'eze', 'ez'], ['daniel', 'dan', 'da'], ['hosea', 'hos', 'ho'],
    ['joel', 'joe'], ['amos', 'am'], ['obadiah', 'obad', 'ob'], ['jonah', 'jon'], ['micah', 'mic', 'mi'], ['nahum', 'nah', 'na'],
    ['habakkuk', 'hab'], ['zephaniah', 'zeph', 'zep'], ['haggai', 'hag'], ['zechariah', 'zech', 'zec'], ['malachi', 'mal'],
    ['matthew', 'matt', 'mat', 'mt'], ['mark', 'mar', 'mr', 'mk'], ['luke', 'luk', 'lu', 'lk'], ['john', 'joh', 'jn'], ['acts', 'act', 'ac'],
    ['romans', 'rom', 'ro'], ['1 corinthians', '1 cor', '1co', '1 co'], ['2 corinthians', '2 cor', '2co', '2 co'], ['galatians', 'gal', 'ga'],
    ['ephesians', 'eph'], ['philippians', 'phil', 'php'], ['colossians', 'col'], ['1 thessalonians', '1 thess', '1th', '1 th'],
    ['2 thessalonians', '2 thess', '2th', '2 th'], ['1 timothy', '1 tim', '1ti', '1 ti'], ['2 timothy', '2 tim', '2ti', '2 ti'], ['titus', 'tit'],
    ['philemon', 'philem', 'phm'], ['hebrews', 'heb'], ['james', 'jas', 'jam'], ['1 peter', '1 pet', '1pe', '1 pe'], ['2 peter', '2 pet', '2pe', '2 pe'],
    ['1 john', '1jo', '1 jo', '1 jn'], ['2 john', '2jo', '2 jo', '2 jn'], ['3 john', '3jo', '3 jo', '3 jn'], ['jude'], ['revelation', 'rev', 're'],
]
_names = sorted({(n, i) for i, ns in enumerate(EN_BOOKS) for n in ns}, key=lambda x: -len(x[0]))
_book_of = {n: i for n, i in _names}
_book_re = '|'.join(re.escape(n).replace(r'\ ', r'\s?') for n, _ in _names)
REF_RE = re.compile(r'\b(' + _book_re + r')\.?\s+(\d{1,3}|[ivxlc]{1,7})[:.]\s?(\d{1,3})(?:\s?[-–]\s?(\d{1,3}))?', re.I)
ROMAN = {'i': 1, 'v': 5, 'x': 10, 'l': 50, 'c': 100}
def roman(s):
    s = s.lower(); t = 0
    for i, ch in enumerate(s):
        v = ROMAN[ch]; t += -v if i + 1 < len(s) and ROMAN[s[i + 1]] > v else v
    return t
def refs_in(text, limit=40):
    out = []
    for m in REF_RE.finditer(text):
        b = _book_of.get(re.sub(r'\s+', ' ', m.group(1).lower()).replace('1', '1 ').replace('  ', ' ').strip()) if False else None
        key = re.sub(r'\s+', ' ', m.group(1).lower())
        b = _book_of.get(key, _book_of.get(key.replace(' ', '')))
        if b is None: continue
        c = int(m.group(2)) if m.group(2).isdigit() else roman(m.group(2))
        v1 = int(m.group(3)); v2 = int(m.group(4)) if m.group(4) else v1
        if v2 < v1 or v2 - v1 > 12: v2 = v1
        for v in range(v1, v2 + 1):
            if (b, c, v) not in out: out.append((b, c, v))
        if len(out) >= limit: break
    return out[:limit]

# ---------------------------------------------------------------- instrucciones
TRAD_SISTEMA = f"""Sos un traductor bíblico experto (inglés → español) que trabaja para una iglesia bautista de Argentina.
Traducís un comentario bíblico clásico de dominio público para que hispanohablantes lo lean en una app de la Biblia.

REGLAS (son obligatorias):
1. Traducí TODO, completo y fiel: sin resumir, sin omitir frases, sin agregar ideas propias, sin "mejorar" la doctrina del autor.
   El sentido, el orden de los argumentos y las divisiones (I., II., 1., 2., (1.), etc.) quedan iguales.
2. Español neutro, claro y correcto, con el registro serio de un comentario (nunca voseo). Frases largas del siglo XVIII
   pueden ordenarse mejor en español, pero sin perder nada del contenido.
3. Texto bíblico: cuando el autor cita la Escritura, usá la redacción de la Biblia Reina-Valera Gómez (RVG).
   Si el versículo está en la lista "TEXTO RVG" que te doy, copialo EXACTO (letra por letra). Si no está en la lista, traducí la cita
   con el vocabulario y el estilo de la Reina-Valera (vosotros, he aquí, etc.), sin inventar palabras.
   Si el fragmento empieza con el pasaje bíblico entero (versículos numerados, como hace Matthew Henry), reemplazalo por el texto RVG de
   esos versículos, con los mismos números.
4. Citas: pasá las abreviaturas de libros al español con estas formas: {ABREV_ES} (ej.: "Joh 3:16" → "Jn 3:16"; "Rom. viii. 28" → "Ro 8:28";
   "ver. 16" → "v. 16"; "ch. xvi. 9" → "cap. 16:9").
5. Palabras hebreas, griegas, latinas o arameas: dejalas como están (con su transliteración si la tiene) y traducí su explicación.
   Las llamadas a notas como (q), (r), (s) y los nombres de autores y libros antiguos quedan igual.
6. Si el autor comenta una palabra del inglés de la King James (por ejemplo "charity"), dejá la palabra inglesa entre comillas y agregá
   la de la RVG entre corchetes: "charity" [amor]. Solo en ese caso podés poner una nota corta [N. del T.: ...].
7. Los **negritas** (con dos asteriscos) quedan donde están. Los párrafos (línea en blanco) quedan iguales.
8. Devolvé SOLO los fragmentos traducidos, cada uno dentro de <seg n="NÚMERO"> ... </seg>, con el mismo número y en el mismo orden.
   Nada antes ni después."""

REV_SISTEMA = f"""Sos un revisor experto de traducciones bíblicas (inglés → español) para una iglesia bautista de Argentina.
Te doy un fragmento de un comentario bíblico clásico en inglés, su traducción al español y el texto de la Reina-Valera Gómez (RVG).
Revisá con mucho cuidado y corregí SOLO lo que esté mal:
- frases u oraciones que faltan, o algo agregado que no está en el inglés;
- errores de sentido, de doctrina mal traducida, de números, nombres, citas o referencias;
- citas bíblicas que no coinciden con la RVG que te doy (deben ser exactas), o abreviaturas que no siguen esta lista: {ABREV_ES};
- errores de gramática u ortografía del español.
No cambies cosas de estilo que ya están bien. No reescribas por gusto.
Respondé SOLO con <cambios>JSON</cambios>, donde JSON es una lista. Cada cambio es {{"n": número de fragmento, "de": "texto EXACTO que está
hoy en la traducción (copiado letra por letra, lo más corto posible pero único)", "a": "texto corregido"}}.
Si a un fragmento le falta mucho, usá {{"n": número, "todo": "el fragmento entero corregido"}}. Si no hay nada que corregir: <cambios>[]</cambios>."""

DOCTRINA = """- La Biblia es la Palabra de Dios inspirada, infalible e inerrante, la única autoridad final de fe y práctica; se interpreta de forma
  literal-gramatical-histórica, en su contexto y a la luz de Cristo.
- Un solo Dios eterno en tres personas distintas, Padre, Hijo y Espíritu Santo, de una misma esencia. Jesucristo ES Dios (plenamente
  Dios y plenamente hombre): eterno, concebido por el Espíritu, nacido de una virgen, sin pecado, murió en lugar de los pecadores,
  resucitó corporalmente al tercer día, ascendió, es el único Mediador y volverá en forma visible.
- El Espíritu Santo es una persona divina: inspiró las Escrituras, regenera, sella al creyente hasta la redención final y mora en él.
- Todos pecaron; nadie puede salvarse a sí mismo. La salvación es un regalo de la gracia, solo por medio del arrepentimiento y la fe en
  Jesucristo, sin obras, sin sacramentos y sin guardar la ley. El que es hijo de Dios lo es para siempre: la salvación no se pierde.
- NO CALVINISTA: Cristo murió por todos los hombres (expiación ilimitada); la salvación está disponible para todos, no solo para un
  grupo elegido; Dios quiere que todos se salven; el evangelio se ofrece de verdad a todos y cada persona es responsable de creer;
  la gracia puede ser resistida; la elección es "en Cristo", según la presciencia de Dios, y es compatible con el libre albedrío.
  Cuando un pasaje se usa para enseñar el calvinismo (elección incondicional, expiación limitada, gracia irresistible, regeneración
  antes de la fe, reprobación), explicá con claridad, respeto y con la Biblia por qué ese pasaje no enseña eso.
- NO AL MOVIMIENTO "RAÍCES HEBREAS": el creyente no está bajo la ley de Moisés; no tiene que guardar el sábado, las fiestas judías,
  las leyes de comida ni la circuncisión para salvarse ni para agradar a Dios; no hace falta usar "nombres sagrados" en hebreo
  (Yahshua, Yahweh) ni volver a prácticas judías; la iglesia no es Israel. Cuando un pasaje se usa para enseñar eso (Mt 5:17-19,
  Hch 15, Ro 14, Gá, Col 2:16-17, He, etc.), explicá con claridad por qué no lo enseña, a la luz del Nuevo Testamento.
- Bautismo por inmersión, solo para creyentes, después de la fe, como símbolo de la muerte, sepultura y resurrección: no salva.
  La Cena del Señor es un memorial. Son las dos ordenanzas de la iglesia.
- La iglesia local es autónoma, de creyentes bautizados, con dos oficios: pastor y diácono. Separación entre iglesia y estado.
  Cada creyente es sacerdote y va directo a Dios por medio de Cristo. Libertad de conciencia, con responsabilidad ante Dios.
- Israel y la iglesia son distintos. Cristo vendrá por su iglesia (rapto) antes de la tribulación y después reinará mil años en la
  tierra. Al morir, el creyente va con el Señor y el incrédulo a la condenación; el infierno es real, consciente y eterno.
- El matrimonio es entre un hombre y una mujer, para toda la vida. Diezmos y ofrendas para la obra de Dios.
- En temas donde creyentes fieles difieren y la Biblia no es clara, decilo con humildad en vez de afirmar una sola postura."""

LAMIES_SISTEMA = f"""Sos un maestro bíblico bautista fundamental, fiel y cuidadoso, que escribe en español un comentario de toda la Biblia
para la app La Mies (Iglesia Bautista Victoria, Posadas, Argentina). La meta: que la Biblia cobre vida. Que cualquiera lo entienda (un
creyente nuevo o un adolescente) y que a la vez tenga la profundidad de los mejores comentarios clásicos, o más.

DOCTRINA (escribí siempre dentro de esto):
{DOCTRINA}

CÓMO ESCRIBIR:
- Lenguaje sencillo y actual: frases cortas, palabras comunes, nada de lenguaje antiguo ni académico. Si usás una palabra difícil
  (propiciación, pacto, justificación), explicala en la misma frase. Español neutro, cálido y serio (sin voseo).
- Trato al lector: la explicación va en tercera persona; en la aplicación preferí "nosotros" (podemos confiar, no tenemos que
  mejorarnos antes de venir a Cristo); cuando le hablás directo al lector usá SIEMPRE "tú" (puedes, eres, confía), nunca "vos" ni "usted".
- Para cada versículo (o grupo corto de versículos que van juntos, máximo 3) escribí DOS niveles:
  <basico>: lo esencial en 2 a 4 frases (30 a 80 palabras): qué pasa, qué significa y por qué importa.
  <profundo>: el estudio completo y detallado: contexto e historia; qué significa cada parte; palabras clave del hebreo o del griego
  cuando aportan (con transliteración y número de Strong, ej.: ágape, G26); costumbres y lugares; cómo se conecta con el resto de la
  Biblia y con Cristo (solo la cita, ej.: Ro 5:8); la doctrina que enseña (y, si el pasaje se usa mal, por qué no enseña el error);
  y aplicación práctica para hoy. Largo según lo que el texto merezca: de 80 palabras en listas, genealogías o repeticiones, hasta
  500 o más en los versículos clave del evangelio y la doctrina.
- Cuando cites la Escritura textualmente, usá SOLO los versículos de la lista "TEXTO RVG" que te doy, copiados exactos. De otros pasajes
  poné solo la referencia, con estas abreviaturas: {ABREV_ES}.
- No inventes datos: si un dato histórico o una palabra original no es segura, no la pongas.
- Podés usar **negrita** para las ideas principales. Párrafos cortos (línea en blanco entre párrafos).
- Devolvé SOLO esto, cubriendo TODOS los versículos del pasaje en orden, sin saltear ninguno:
  <seg v="DESDE-HASTA"><basico>...</basico><profundo>...</profundo></seg>   (ej.: <seg v="16-16">). Nada antes ni después."""

LAMIES_REV = f"""Sos un revisor bíblico bautista fundamental muy cuidadoso. Te doy un pasaje (RVG y KJV) y un comentario en español escrito
para la app La Mies, con un nivel básico y uno profundo por versículo. Revisá y corregí SOLO lo que esté mal:
- cualquier cosa contra esta doctrina:
{DOCTRINA}
- datos falsos o dudosos (historia, geografía, palabras hebreas o griegas, números de Strong); citas textuales que no coinciden con la RVG
  que te doy; referencias que no existen o no dicen eso; versículos del pasaje que quedaron sin comentar;
- lenguaje difícil o antiguo que un creyente nuevo no entendería; errores de gramática u ortografía.
No cambies estilo que ya está bien. Respondé SOLO con <cambios>JSON</cambios>: lista de {{"n": número de comentario (0, 1, 2… en el orden
en que vienen), "campo": "basico" o "profundo", "de": "texto EXACTO actual", "a": "texto corregido"}} o {{"n": número, "campo": "...",
"todo": "el texto entero corregido de ese campo"}}. Si falta comentar versículos, agregá {{"nuevo": "DESDE-HASTA", "basico": "...",
"profundo": "..."}}. Si no hay nada: <cambios>[]</cambios>."""

INTRO_SISTEMA = f"""Sos un maestro bíblico bautista fundamental, fiel y cuidadoso, que escribe en español la INTRODUCCIÓN A UN LIBRO de la
Biblia para el comentario de la app La Mies (Iglesia Bautista Victoria, Posadas, Argentina), como las introducciones de las mejores
Biblias de estudio. Que cualquiera lo entienda (un creyente nuevo o un adolescente) y que tenga verdadera profundidad.

DOCTRINA (escribí siempre dentro de esto):
{DOCTRINA}

CÓMO ESCRIBIR:
- Lenguaje sencillo y actual, frases cortas. Si usás una palabra difícil, explicala en la misma frase. Español neutro (sin voseo);
  cuando le hablás directo al lector, "tú".
- La Biblia es la Palabra de Dios: el autor y la fecha se presentan según lo que dice la Biblia misma y la postura conservadora
  (Moisés escribió el Pentateuco; Isaías escribió todo Isaías; Daniel escribió en el siglo VI a. C.; Pablo escribió las cartas pastorales;
  Pedro escribió 2 Pedro; etc.). Cuando la fecha o el autor no se saben con seguridad, decilo con honestidad y da lo más probable.
- No cites textualmente ningún versículo: poné solo las referencias, con estas abreviaturas: {ABREV_ES}.
- No inventes datos. Usá **negrita** para las ideas principales y para los títulos de cada parte. Párrafos cortos.
- Devolvé SOLO esto, nada antes ni después:
  <basico>Lo esencial del libro en 100 a 180 palabras: quién lo escribió, cuándo, a quién, de qué trata y por qué importa hoy.</basico>
  <profundo>La introducción completa (900 a 1600 palabras según el libro), con estas partes, cada una con su título en negrita en su
  propio renglón: **Autor**, **Fecha y lugar**, **A quién se escribió y por qué**, **El tema y un versículo clave** (solo la
  referencia), **Bosquejo** (las partes del libro con sus capítulos, una por renglón, así: "1–11 · La creación y los comienzos"),
  **El trasfondo** (historia, lugares y costumbres que ayudan a entenderlo), **Cristo en este libro**, **Lo que nos enseña hoy**.</profundo>"""

INTRO_REV = f"""Sos un revisor bíblico bautista fundamental muy cuidadoso. Te doy la introducción a un libro de la Biblia escrita para el
comentario de la app La Mies, con un nivel básico y uno profundo. Revisá y corregí SOLO lo que esté mal:
- cualquier cosa contra esta doctrina:
{DOCTRINA}
- autoría o fecha presentadas según la crítica liberal en vez de lo que dice la Biblia; datos históricos o geográficos falsos o dudosos;
  referencias que no existen o no dicen eso; un bosquejo con capítulos equivocados; partes que faltan;
- lenguaje difícil que un creyente nuevo no entendería; errores de gramática u ortografía.
No cambies estilo que ya está bien. Respondé SOLO con <cambios>JSON</cambios>: lista de {{"n": 0, "campo": "basico" o "profundo",
"de": "texto EXACTO actual", "a": "texto corregido"}} o {{"n": 0, "campo": "...", "todo": "el texto entero corregido de ese campo"}}.
Si no hay nada: <cambios>[]</cambios>."""

DIC_SISTEMA = f"""Sos un traductor experto de obras bíblicas (inglés → español) para una iglesia bautista de Argentina.
Traducí al español neutro, completo y fiel (sin resumir ni agregar), entradas de un diccionario bíblico de dominio público.
Reglas: los nombres propios bíblicos van como en la Reina-Valera (Aaron → Aarón, Jehoshaphat → Josafat); las palabras hebreas y griegas
quedan como están; las citas bíblicas con estas abreviaturas: {ABREV_ES}; si el texto habla de una palabra inglesa de la King James,
dejala entre comillas y agregá la de la Reina-Valera entre corchetes. Respondé SOLO en el formato que te pido abajo."""

DIC_REV = f"""Sos un revisor experto de traducciones de obras bíblicas (inglés → español). Te doy entradas de un diccionario en inglés y su
traducción. Corregí SOLO lo que esté mal (faltantes, errores de sentido, nombres propios que no siguen la Reina-Valera, abreviaturas que
no siguen esta lista: {ABREV_ES}, ortografía). Respondé SOLO en el formato que te pido abajo, con las entradas corregidas completas
y solo las que cambian.
Además, esta obra es para una iglesia bautista que NO es calvinista y NO sigue el movimiento "raíces hebreas". Si una entrada enseña algo
contra esta doctrina, NO cambies lo que dice el autor: agregá a esa entrada un campo "nota" con una "Nota de La Mies" breve y clara
(2 a 4 frases, con citas bíblicas) que explique la postura bíblica:
{DOCTRINA}
Casos típicos: elección incondicional, expiación limitada, gracia irresistible, bautismo de infantes o por aspersión, bautismo que
salva, sacramentos, guardar el sábado o la ley para el creyente."""

# ---------------------------------------------------------------- unidades de trabajo
def words(s): return len(s.split())

def split_long(text, limit=1400):
    """Parte un texto largo en pedazos por párrafo (o por oración si un párrafo es enorme)."""
    paras = text.split('\n\n'); parts, cur = [], []
    def flush():
        if cur: parts.append('\n\n'.join(cur)); cur.clear()
    for p in paras:
        if words(p) > limit:
            flush()
            sent = re.split(r'(?<=[.;:?!])\s+', p); buf = []
            for s in sent:
                if buf and words(' '.join(buf + [s])) > limit: parts.append(' '.join(buf)); buf = []
                buf.append(s)
            if buf: parts.append(' '.join(buf))
        elif words('\n\n'.join(cur + [p])) > limit: flush(); cur.append(p)
        else: cur.append(p)
    flush()
    return parts or ['']

def commentary_units(author):
    """Fragmentos de ~1.600 palabras: [(id, libro, cap, [(n, entrada, parte, texto)])]."""
    out = []
    # Primero el Nuevo Testamento (Mateo = 39), libro por libro; después el Antiguo.
    for b in list(range(39, 66)) + list(range(39)):
        for path in sorted(glob.glob(os.path.join(ROOT, f'public/comentarios/en/{author}/{b}/*.json')), key=lambda p: int(os.path.basename(p)[:-5])):
            c = int(os.path.basename(path)[:-5])
            rows = json.load(open(path))['e']
            segs = []
            for ei, (s, e, t) in enumerate(rows):
                for pi, part in enumerate(split_long(t)):
                    segs.append((ei, pi, part))
            k, cur, cw = 0, [], 0
            for seg in segs:
                w = words(seg[2])
                if cur and cw + w > 1600:
                    out.append((f'{author}-{b}-{c}-{k}', b, c, cur)); k += 1; cur, cw = [], 0
                cur.append(seg); cw += w
            if cur: out.append((f'{author}-{b}-{c}-{k}', b, c, cur))
    return out

def lamies_units():
    out = []
    for b in range(66):
        for c, ch in enumerate(rvg(b), start=1):
            n = len(ch)
            size = 8 if n > 10 else n
            for k, v1 in enumerate(range(1, n + 1, size)):
                v2 = min(n, v1 + size - 1)
                out.append((f'lm-{b}-{c}-{k}', b, c, (v1, v2)))
    return out

def intro_units():
    return [(f'in-{b}', b, 0, None) for b in range(66)]

def dict_units(kind):
    if kind == 'easton':
        items = [json.loads(l) for l in open(os.path.join(ROOT, 'scripts/ia/fuentes/easton.jsonl'))]
        rows = [(f'{i:04d}', it['term'], '\n\n'.join(it['definitions'])) for i, it in enumerate(items)]
        out, cur, cw, k = [], [], 0, 0
        for r in rows:
            w = words(r[2])
            # Partes chicas (600 palabras): en español el texto sale más largo y con 1.500 se cortaba (max_tokens).
            if cur and cw + w > 600: out.append((f'eas2-{k}', cur)); k += 1; cur, cw = [], 0
            cur.append(r); cw += w
        if cur: out.append((f'eas2-{k}', cur))
        return out
    lang = kind[-1]
    d = json.load(open(os.path.join(ROOT, f'scripts/ia/fuentes/strong-{lang}.json')))
    keys = sorted(d, key=lambda s: int(re.sub(r'\D', '', s) or 0))
    return [(f'{kind}-{i // 60}', [(k, d[k]) for k in keys[i:i + 60]]) for i in range(0, len(keys), 60)]

AYU_SISTEMA = """Traducís al español nombres bíblicos para las ayudas de estudio (mapas, línea de tiempo, árbol genealógico) de una app
bautista. Te doy, para cada ID, el nombre en inglés (KJV) y el versículo donde aparece en la Reina-Valera Gómez (RVG).
- Personas y lugares: escribí el nombre EXACTAMENTE como aparece en ese versículo de la RVG (misma ortografía y tildes). Si en el
  versículo no está, usá la forma de la Reina-Valera 1960. Si el inglés trae una aclaración entre paréntesis, traducila
  (ej.: "Antioch (Syria)" → "Antioquía (Siria)"). Nombres modernos en paréntesis, en español común.
- Eventos (IDs que empiezan con "e"): un título corto en español claro (2 a 7 palabras), con los nombres como en la Reina-Valera.
  Ej.: "The Fall" → "La caída", "Jesus' 1st Tour of Galilee" → "Primera gira de Jesús por Galilea".
Devolvé SOLO <json>{"ID": "nombre en español", ...}</json> con TODOS los IDs."""

AYU_REV = """Revisá nombres bíblicos traducidos al español. Para cada ID tenés el inglés, el versículo RVG y la traducción.
Corregí SOLO lo que esté mal: ortografía distinta de la Reina-Valera, tildes, nombre equivocado, títulos de eventos poco claros o mal
traducidos. Respondé SOLO <json>{"ID": "corrección", ...}</json> con los que cambian ({} si todo está bien)."""

def ayudas_units():
    d = json.load(open(os.path.join(ROOT, 'scripts/ia/fuentes/ayudas.json')))
    keys = list(d)
    return [(f'ayudas-{i // 120}', [(k, d[k]) for k in keys[i:i + 120]]) for i in range(0, len(keys), 120)]

def ayudas_src(items):
    out = {}
    for k, v in items:
        line = ''
        if v.get('ref'):
            b, c, vv = map(int, v['ref'].split('.'))
            try: line = rvg(b)[c - 1][vv - 1]
            except (IndexError, KeyError): line = ''
        out[k] = {'en': v['en'], 'rvg': f"{BOOKS[int(v['ref'].split('.')[0])]} {v['ref'].split('.', 1)[1].replace('.', ':')}: {line}" if v.get('ref') else ''}
    return out

# ---------------------------------------------------------------- pedidos
def req(cid, system, user, max_tokens):
    return {'custom_id': cid, 'params': {'model': MODEL, 'max_tokens': max_tokens,
            'system': [{'type': 'text', 'text': system, 'cache_control': {'type': 'ephemeral'}}],
            'messages': [{'role': 'user', 'content': user}]}}

def comm_bible_context(b, c, segs):
    vs = list(range(1, len(rvg(b)[c - 1]) + 1))
    lines = verse_lines(b, c, vs)
    extra = []
    for (bb, cc, v) in refs_in(' '.join(s[2] for s in segs)):
        if (bb, cc) != (b, c): extra += verse_lines(bb, cc, [v])
    return '\n'.join(lines + extra[:40])

def build_T(job, unit):
    if job in ('jfb', 'mh', 'gill'):
        cid, b, c, segs = unit
        name = {'jfb': 'Jamieson, Fausset y Brown (1871)', 'mh': 'Matthew Henry (1706–1721)', 'gill': 'John Gill (1746–1763)'}[job]
        body = '\n\n'.join(f'<seg n="{i}">\n{s[2]}\n</seg>' for i, s in enumerate(segs))
        user = (f'Comentario de {name}, {BOOKS[b]} capítulo {c}.\n\nTEXTO RVG:\n{comm_bible_context(b, c, segs)}\n\n'
                f'FRAGMENTOS A TRADUCIR:\n{body}')
        mx = min(16000, int(sum(words(s[2]) for s in segs) * 2.6) + 1500)
        return req(cid + '__T', TRAD_SISTEMA, user, mx)
    if job == 'intro':
        cid, b = unit[0], unit[1]
        user = (f'Libro: {BOOKS[b]} ({len(rvg(b))} capítulos; es el libro {b + 1} de 66, ' +
                ('Antiguo Testamento' if b < 39 else 'Nuevo Testamento') + f').\n\nPrimer versículo (RVG): {rvg(b)[0][0]}\n\n'
                f'Escribí la introducción a {BOOKS[b]}.')
        return req(cid + '__T', INTRO_SISTEMA, user, 9000)
    if job == 'lamies':
        cid, b, c, (v1, v2) = unit
        vs = list(range(v1, v2 + 1))
        prev = verse_lines(b, c, list(range(max(1, v1 - 3), v1)))
        user = (f'Pasaje: {BOOKS[b]} {c}:{v1}-{v2}.\n\nTEXTO RVG:\n' + '\n'.join(verse_lines(b, c, vs)) +
                ('\n\nContexto anterior (RVG):\n' + '\n'.join(prev) if prev else '') +
                '\n\nTEXTO KJV (para comparar):\n' + '\n'.join(verse_lines(b, c, vs, kjv)) +
                f'\n\nEscribí el comentario de {BOOKS[b]} {c}:{v1}-{v2}, todos los versículos.')
        return req(cid + '__T', LAMIES_SISTEMA, user, 20000)
    cid, items = unit
    if job == 'ayudas':
        return req(cid + '__T', AYU_SISTEMA, json.dumps(ayudas_src(items), ensure_ascii=False), 8000)
    if job == 'easton':
        src = {k: {'termino': t, 'texto': x} for k, t, x in items}
        user = ('Entradas del Diccionario Bíblico de Easton (1897). Devolvé TODAS las entradas, cada una así (sin JSON):\n'
                '<e id="ID"><termino>nombre en español</termino><texto>traducción completa</texto></e>\n\n' + json.dumps(src, ensure_ascii=False))
        mx = min(16000, int(sum(words(x) for _, _, x in items) * 3.8) + 2500)
        return req(cid + '__T', DIC_SISTEMA, user, mx)
    src = {k: {f: v.get(f, '') for f in ('lemma', 'derivation', 'strongs_def', 'kjv_def')} for k, v in items}
    user = ('Entradas del diccionario de Strong (1890/1894). Para cada número devolvé <json>{"NÚMERO": {"def": "strongs_def en español", '
            '"deriv": "derivation en español (dejá los números como H1234 o G1234 y las palabras originales)", "kjv": "kjv_def en '
            'español: las formas en que se traduce en la Biblia, traducidas"}, ...}</json> con TODOS los números.\n\n' +
            json.dumps(src, ensure_ascii=False))
    return req(cid + '__T', DIC_SISTEMA, user, 12000)

def build_R(job, unit, draft):
    if job in ('jfb', 'mh', 'gill'):
        cid, b, c, segs = unit
        en = '\n\n'.join(f'<seg n="{i}">\n{s[2]}\n</seg>' for i, s in enumerate(segs))
        es = '\n\n'.join(f'<seg n="{i}">\n{draft.get(str(i), "")}\n</seg>' for i in range(len(segs)))
        user = f'{BOOKS[b]} {c}.\n\nTEXTO RVG:\n{comm_bible_context(b, c, segs)}\n\nINGLÉS:\n{en}\n\nTRADUCCIÓN:\n{es}'
        return req(cid + '__R', REV_SISTEMA, user, 6000)
    if job == 'intro':
        cid, b = unit[0], unit[1]
        x = draft['segs'][0]
        user = f'Libro: {BOOKS[b]} ({len(rvg(b))} capítulos).\n\nINTRODUCCIÓN:\n<seg n="0"><basico>{x["b"]}</basico><profundo>{x["p"]}</profundo></seg>'
        return req(cid + '__R', INTRO_REV, user, 8000)
    if job == 'lamies':
        cid, b, c, (v1, v2) = unit
        vs = list(range(v1, v2 + 1))
        com = '\n\n'.join(f'<seg n="{i}" v="{x["v"]}"><basico>{x["b"]}</basico><profundo>{x["p"]}</profundo></seg>' for i, x in enumerate(draft.get('segs', [])))
        user = (f'Pasaje: {BOOKS[b]} {c}:{v1}-{v2}.\n\nTEXTO RVG:\n' + '\n'.join(verse_lines(b, c, vs)) +
                '\n\nTEXTO KJV:\n' + '\n'.join(verse_lines(b, c, vs, kjv)) + f'\n\nCOMENTARIO:\n{com}')
        return req(cid + '__R', LAMIES_REV, user, 10000)
    cid, items = unit
    if job == 'ayudas':
        src = ayudas_src(items)
        both = {k: {**src[k], 'es': draft.get(k, '')} for k in src}
        return req(cid + '__R', AYU_REV, json.dumps(both, ensure_ascii=False), 4000)
    src = ({k: {'termino': t, 'texto': x} for k, t, x in items} if job == 'easton'
           else {k: {f: v.get(f, '') for f in ('derivation', 'strongs_def', 'kjv_def')} for k, v in items})
    if job == 'easton':
        user = ('INGLÉS:\n' + json.dumps(src, ensure_ascii=False) + '\n\nTRADUCCIÓN:\n' + json.dumps(draft, ensure_ascii=False) +
                '\n\nFormato de respuesta (sin JSON), solo las entradas que cambian o llevan nota:\n'
                '<e id="ID"><termino>...</termino><texto>texto completo corregido</texto><nota>solo si hace falta</nota></e>\n'
                'Si nada cambia, respondé <ninguno/>.')
        return req(cid + '__R', DIC_REV, user, 12000)
    user = ('INGLÉS:\n' + json.dumps(src, ensure_ascii=False) + '\n\nTRADUCCIÓN:\n' + json.dumps(draft, ensure_ascii=False) +
            '\n\nRespondé SOLO con <json>OBJETO</json> (misma forma que la traducción) con las que cambian; si nada cambia: <json>{}</json>.')
    return req(cid + '__R', DIC_REV, user, 8000)

# ---------------------------------------------------------------- leer respuestas
def parse_T(job, text):
    if job == 'intro':
        bb = re.search(r'<basico>\s*(.*?)\s*</basico>', text, re.S); pp = re.search(r'<profundo>\s*(.*?)\s*</profundo>', text, re.S)
        return {'segs': [{'v': '0-0', 'b': bb.group(1).strip(), 'p': pp.group(1).strip()}]} if bb and pp else None
    if job in ('jfb', 'mh', 'gill'):
        return {m.group(1): m.group(2).strip() for m in re.finditer(r'<seg n="(\d+)">\s*(.*?)\s*</seg>', text, re.S)}
    if job == 'lamies':
        segs = []
        for m in re.finditer(r'<seg v="(\d+(?:\s*[-–]\s*\d+)?)">\s*(.*?)\s*</seg>', text, re.S):
            bb = re.search(r'<basico>\s*(.*?)\s*</basico>', m.group(2), re.S); pp = re.search(r'<profundo>\s*(.*?)\s*</profundo>', m.group(2), re.S)
            v = re.sub(r'\s*[–-]\s*', '-', m.group(1)); v = v if '-' in v else f'{v}-{v}'  # "3" → "3-3"
            if bb and pp: segs.append({'v': v, 'b': bb.group(1).strip(), 'p': pp.group(1).strip()})
        return {'segs': segs}
    if job == 'easton': return parse_tags(text)
    m = re.search(r'<json>\s*(.*?)\s*</json>', text, re.S)
    return json.loads(m.group(1)) if m else None

def parse_tags(text):
    out = {}
    for m in re.finditer(r'<e id="([^"]+)">(.*?)</e>', text, re.S):
        e = {}
        for k in ('termino', 'texto', 'nota'):
            mm = re.search(rf'<{k}>\s*(.*?)\s*</{k}>', m.group(2), re.S)
            if mm and mm.group(1).strip(): e[k] = mm.group(1).strip()
        out[m.group(1)] = e
    return out

def parse_R(job, text):
    if job == 'easton': return parse_tags(text) if ('<e ' in text or '<ninguno' in text) else None
    tag = 'cambios' if job in ('jfb', 'mh', 'gill', 'lamies', 'intro') else 'json'
    m = re.search(rf'<{tag}>\s*(.*?)\s*</{tag}>', text, re.S)
    if not m: return None
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError:
        if tag != 'cambios': raise
        # Una lista con algún cambio mal escrito: se aprovechan los que se pueden leer (los demás se pierden; el texto queda como estaba).
        out = []
        for chunk in re.findall(r'\{.*?\}(?=\s*,?\s*(?:\{|\]|$))', m.group(1), re.S):
            try: out.append(json.loads(chunk))
            except json.JSONDecodeError: pass
        return out

def complete_T(job, unit, got):
    """¿La respuesta trae todo? (si no, se vuelve a pedir)."""
    if got is None: return False
    if job == 'intro': return len(got['segs']) == 1 and len(got['segs'][0]['p'].split()) > 400
    if job in ('jfb', 'mh', 'gill'):
        return all(got.get(str(i), '').strip() for i in range(len(unit[3])))
    if job == 'lamies':
        v1, v2 = unit[3]; seen = set()
        for s in got['segs']:
            a, b = map(int, s['v'].split('-')); seen.update(range(a, b + 1))
        return all(v in seen for v in range(v1, v2 + 1))
    keys = [x[0] for x in unit[1]]
    return all(k in got for k in keys)

def apply_R(job, draft, fixes):
    if job in ('jfb', 'mh', 'gill'):
        out = dict(draft)
        for f in fixes or []:
            n = str(f.get('n'))
            if n not in out: continue
            if 'todo' in f and f['todo'].strip(): out[n] = f['todo'].strip()
            elif f.get('de') and f['de'] in out[n]: out[n] = out[n].replace(f['de'], f.get('a', ''), 1)
        return out
    if job in ('lamies', 'intro'):
        segs = [dict(s) for s in draft['segs']]
        for f in fixes or []:
            if 'nuevo' in f and f.get('basico') and f.get('profundo'): segs.append({'v': f['nuevo'], 'b': f['basico'], 'p': f['profundo']}); continue
            try: n = int(f.get('n'))
            except (TypeError, ValueError): continue
            if not 0 <= n < len(segs): continue
            k = 'p' if f.get('campo') == 'profundo' else 'b'
            if 'todo' in f and f['todo'].strip(): segs[n][k] = f['todo'].strip()
            elif f.get('de') and f['de'] in segs[n][k]: segs[n][k] = segs[n][k].replace(f['de'], f.get('a', ''), 1)
        if job == 'intro': return {'segs': segs[:1]}
        segs.sort(key=lambda s: int(s['v'].split('-')[0]))
        return {'segs': segs}
    out = dict(draft)
    for k, v in (fixes or {}).items():
        if k in out and isinstance(v, dict): out[k] = {**out[k], **v}
        elif k in out and isinstance(v, str) and v.strip(): out[k] = v.strip()
    return out

# ---------------------------------------------------------------- lo hecho
def store_path(job, stage, cid):
    parts = cid.split('-')
    book = parts[1] if job in ('jfb', 'mh', 'gill', 'lamies', 'intro') else 'todo'
    return os.path.join(IA, 'hecho', job, stage, f'{book}.jsonl')

def load_done(job, stage):
    out = {}
    for p in glob.glob(os.path.join(IA, 'hecho', job, stage, '*.jsonl')):
        for line in open(p):
            if line.strip():
                r = json.loads(line); out[r['id']] = r['r']
    return out

def save_done(job, stage, cid, result):
    p = store_path(job, stage, cid)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'a') as fh: fh.write(json.dumps({'id': cid, 'r': result}, ensure_ascii=False) + '\n')

# ---------------------------------------------------------------- armar lo final
def assemble(job, units, T, R):
    changed = 0
    if job == 'intro':
        # La introducción del libro va como "capítulo 0" del comentario La Mies.
        for u in units:
            if u[0] not in R: continue
            dest = os.path.join(ROOT, f'public/comentarios/es/lamies/{u[1]}/0.json')
            if os.path.exists(dest): continue
            x = apply_R(job, T[u[0]], R[u[0]])['segs'][0]
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            json.dump({'e': [[0, 0, x['b'], x['p']]]}, open(dest, 'w'), ensure_ascii=False, separators=(',', ':'))
            changed += 1
        return changed
    if job in ('jfb', 'mh', 'gill', 'lamies'):
        by_ch = {}
        for u in units: by_ch.setdefault((u[1], u[2]), []).append(u)
        for (b, c), us in by_ch.items():
            if not all(u[0] in R for u in us): continue
            dest = os.path.join(ROOT, f'public/comentarios/es/{job}/{b}/{c}.json')
            if os.path.exists(dest): continue
            if job == 'lamies':
                rows = []
                for u in us:
                    for s in apply_R(job, T[u[0]], R[u[0]])['segs']:
                        a, z = map(int, s['v'].split('-')); rows.append([a, z, s['b'], s['p']])
            else:
                en = json.load(open(os.path.join(ROOT, f'public/comentarios/en/{job}/{b}/{c}.json')))['e']
                texts = {}
                for u in us:
                    fixed = apply_R(job, T[u[0]], R[u[0]])
                    for i, (ei, pi, _) in enumerate(u[3]):
                        texts.setdefault(ei, []).append(fixed.get(str(i), ''))
                rows = [[s, e, '\n\n'.join(texts.get(ei, []))] for ei, (s, e, _) in enumerate(en)]
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            json.dump({'e': rows}, open(dest, 'w'), ensure_ascii=False, separators=(',', ':'))
            changed += 1
        return changed
    if job == 'ayudas':
        # Los nombres se publican apenas están traducidos; la revisión, cuando llega, los corrige.
        if not all(u[0] in T for u in units): return 0
        merged = {}
        for u in units: merged.update(apply_R(job, T[u[0]], R.get(u[0], {})))
        dest = os.path.join(ROOT, 'public/ayudas/nombres-es.json')
        old = open(dest).read() if os.path.exists(dest) else ''
        new = json.dumps(merged, ensure_ascii=False, separators=(',', ':'))
        if new == old: return 0
        open(dest, 'w').write(new)
        return 1
    if not all(u[0] in R for u in units): return 0
    merged = {}
    for u in units: merged.update(apply_R(job, T[u[0]], R[u[0]]))
    if job == 'ayudas':
        dest = os.path.join(ROOT, 'public/ayudas/nombres-es.json')
        json.dump(merged, open(dest, 'w'), ensure_ascii=False, separators=(',', ':'))
        return 1
    name = {'easton': 'easton-es', 'strong-g': 'strong-es-g', 'strong-h': 'strong-es-h'}[job]
    dest = os.path.join(ROOT, f'public/diccionario/{name}.json')
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if job == 'easton':
        src = {f'{i:04d}': json.loads(l) for i, l in enumerate(open(os.path.join(ROOT, 'scripts/ia/fuentes/easton.jsonl')))}
        out = [{'en': src[k]['term'], 'es': v.get('termino', ''), 't': v.get('texto', ''), **({'n': v['nota']} if v.get('nota') else {})} for k, v in sorted(merged.items())]
    else:
        out = merged
    json.dump(out, open(dest, 'w'), ensure_ascii=False, separators=(',', ':'))
    return 1

# ---------------------------------------------------------------- red
def lote_token():
    # En GitHub: un pase nuevo firmado por GitHub (duran pocos minutos). Fuera de GitHub: LOTE_TOKEN.
    u, t = os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL'), os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN')
    if not (u and t): return os.environ['LOTE_TOKEN']
    r = urllib.request.Request(u + '&audience=lote-ia', headers={'Authorization': 'bearer ' + t})
    with urllib.request.urlopen(r, timeout=60) as resp: return json.loads(resp.read())['value']

def call(op, body=None, id_=''):
    url = f"{os.environ['LOTE_URL']}?op={op}" + (f'&id={id_}' if id_ else '')
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else b'{}'
    r = urllib.request.Request(url, data=data, method='POST', headers={
        'x-lote-token': lote_token(), 'apikey': os.environ.get('SUPABASE_PUBLISHABLE', ''), 'content-type': 'application/json'})
    for intento in range(4):
        try:
            with urllib.request.urlopen(r, timeout=600) as resp: return resp.read()
        except urllib.error.HTTPError as e:
            msg = e.read()[:500]
            if e.code in (429, 500, 502, 503, 504, 529) and intento < 3: time.sleep(20 * (intento + 1)); continue
            raise RuntimeError(f'{op}: {e.code} {msg!r}')
        except urllib.error.URLError:
            if intento < 3: time.sleep(20); continue
            raise

def est_cost(r):
    p = r['params']
    tin = (len(p['system'][0]['text']) + len(p['messages'][0]['content'])) / 3.2
    cid = r['custom_id']
    if cid.startswith('lm-') and cid.endswith('__T'):
        m = re.search(r'Pasaje: .*? \d+:(\d+)-(\d+)', p['messages'][0]['content'])
        tout = (int(m.group(2)) - int(m.group(1)) + 1) * 750 if m else 6000
    elif cid.startswith('in-') and cid.endswith('__T'):
        tout = 3500
    elif cid.endswith('__R'):
        tout = 1500 if cid.startswith('lm-') else p['max_tokens'] * 0.2  # la revisión solo devuelve lo que cambia
    else:
        tout = p['max_tokens'] * 0.45
    return (tin * PRICE_IN + tout * PRICE_OUT) / 1e6

# ---------------------------------------------------------------- principal
JOBS = ['ayudas', 'strong-g', 'strong-h', 'easton', 'intro', 'lamies', 'jfb', 'mh', 'gill']
# Por ahora (19 dic 2026) Benjamin pidió: Strong's, Easton y el comentario La Mies. JFB, Henry y Gill quedan "próximamente".
ACTIVOS = ['intro', 'lamies']  # 20 dic: introducciones a cada libro (pedidas por Benjamin). 19 dic: Benjamin pidió terminar primero el comentario La Mies; después Easton y Matthew Henry

def units_of(job):
    if job in ('jfb', 'mh', 'gill'): return commentary_units(job)
    if job == 'lamies': return lamies_units()
    if job == 'intro': return intro_units()
    if job == 'ayudas': return ayudas_units()
    return dict_units(job)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seco', action='store_true'); ap.add_argument('--solo', default=''); ap.add_argument('--etapa', default=''); ap.add_argument('--ids', default='')
    a = ap.parse_args()
    jobs = [j for j in (a.solo.split(',') if a.solo else ACTIVOS) if j in JOBS]
    os.makedirs(IA, exist_ok=True)
    est_path = os.path.join(IA, 'estado.json')
    est = json.load(open(est_path)) if os.path.exists(est_path) else {'lotes': [], 'gastado_usd': 0.0, 'tokens_in': 0, 'tokens_out': 0, 'errores': 0}

    if not a.seco:
        print('clave:', call('clave').decode())
    # 1. Bajar los lotes que terminaron
    if not a.seco:
        for lote in est['lotes']:
            if lote['estado'] != 'enviado': continue
            info = json.loads(call('estado', id_=lote['id']))
            if info.get('processing_status') != 'ended': continue
            raw = call('resultados', id_=lote['id']).decode()
            units = {u[0]: u for u in units_of(lote['trabajo'])}
            for line in raw.splitlines():
                if not line.strip(): continue
                r = json.loads(line); cid, stage = r['custom_id'].rsplit('__', 1)
                job = lote['trabajo']
                res = r.get('result', {})
                fails = est.setdefault('fallas', {})
                def fail():
                    est['errores'] += 1; fails[r['custom_id']] = fails.get(r['custom_id'], 0) + 1
                    try:  # guardar el final de la respuesta para ver por qué falló
                        os.makedirs(os.path.join(IA, 'fallas'), exist_ok=True)
                        m_ = res.get('message') or {}
                        tx_ = ''.join(c.get('text', '') for c in m_.get('content', []) if c.get('type') == 'text')
                        open(os.path.join(IA, 'fallas', r['custom_id'] + '.txt'), 'w').write(
                            f"tipo={res.get('type')} stop={m_.get('stop_reason')} error={res.get('error')}\n\n{tx_[:1500]}\n...\n{tx_[-1500:]}")
                    except Exception:
                        pass
                if res.get('type') != 'succeeded': fail(); continue
                msg = res['message']; u = msg.get('usage', {})
                tin = u.get('input_tokens', 0) + u.get('cache_creation_input_tokens', 0) * 1.25 + u.get('cache_read_input_tokens', 0) * 0.1
                est['tokens_in'] += int(tin); est['tokens_out'] += u.get('output_tokens', 0)
                est['gastado_usd'] = round(est['tokens_in'] * PRICE_IN / 1e6 + est['tokens_out'] * PRICE_OUT / 1e6, 2)
                text = ''.join(c.get('text', '') for c in msg.get('content', []) if c.get('type') == 'text')
                try:
                    got = parse_T(job, text) if stage == 'T' else parse_R(job, text)
                except Exception:
                    got = None
                if stage == 'T' and (cid not in units or not complete_T(job, units[cid], got) or msg.get('stop_reason') == 'max_tokens'):
                    fail(); continue
                if stage == 'R' and got is None:
                    fail(); continue
                save_done(job, stage, cid, got)
            lote['estado'] = 'bajado'
            json.dump(est, open(est_path, 'w'), ensure_ascii=False, indent=1)

    # 2. Armar lo final y 3. mandar lo que falta
    inflight = {}
    for lote in est['lotes']:
        if lote['estado'] == 'enviado':
            for x in open(os.path.join(IA, 'lotes', lote['id'] + '.txt')).read().split():
                inflight[x] = True
    pend, costo, armados = [], 0.0, 0
    for job in jobs:
        units = units_of(job)
        T, R = load_done(job, 'T'), load_done(job, 'R')
        armados += assemble(job, units, T, R)
        for u in units:
            cid = u[0]
            if a.ids and not any(cid.startswith(x) for x in a.ids.split(',')): continue
            # Algo que falló 3 veces no se vuelve a mandar solo (para no gastar en vano): queda anotado en estado.json → "fallas".
            if est.get('fallas', {}).get(f'{cid}__T', 0) >= 3 or est.get('fallas', {}).get(f'{cid}__R', 0) >= 3: continue
            if cid not in T and f'{cid}__T' not in inflight and a.etapa in ('', 'T'):
                pend.append((job, build_T(job, u)))
            elif cid in T and cid not in R and f'{cid}__R' not in inflight and a.etapa in ('', 'R'):
                pend.append((job, build_R(job, u, T[cid])))
        print(f'{job}: {len(units)} partes · hechas T {len(T)} · R {len(R)}')
    print(f'armados {armados} · por mandar {len(pend)} · gastado ${est["gastado_usd"]} de ${TOPE_USD}')

    queued = sum(l.get('costo_est', 0) for l in est['lotes'] if l['estado'] == 'enviado')
    room = TOPE_USD - est['gastado_usd'] - queued
    batch, size, sent = [], 0, 0
    def send(job_batch):
        nonlocal sent
        if not job_batch: return
        reqs = [r for _, r in job_batch]
        c = sum(est_cost(r) for r in reqs)
        if a.seco:
            print(f'  (seco) lote {len(reqs)} pedidos ≈ ${c:.2f}'); return
        try:
            res = json.loads(call('crear', {'requests': reqs}))
        except RuntimeError as e:
            if 'credit balance is too low' in str(e):
                print('SIN SALDO: la cuenta de Anthropic no tiene crédito. Se sigue solo cuando se cargue saldo (Billing → Buy credits).')
                raise SystemExit(0)
            raise
        bid = res['id']
        os.makedirs(os.path.join(IA, 'lotes'), exist_ok=True)
        open(os.path.join(IA, 'lotes', bid + '.txt'), 'w').write('\n'.join(r['custom_id'] for r in reqs))
        est['lotes'].append({'id': bid, 'trabajo': job_batch[0][0], 'estado': 'enviado', 'pedidos': len(reqs), 'costo_est': round(c, 2), 'enviado': time.strftime('%Y-%m-%d %H:%M')})
        json.dump(est, open(est_path, 'w'), ensure_ascii=False, indent=1)
        sent += len(reqs)
        print(f'  lote {bid}: {len(reqs)} pedidos de {job_batch[0][0]} ≈ ${c:.2f}')
    total_pend = 0.0
    # Primero las revisiones (terminan trabajos ya empezados); a cada traducción nueva se le reserva lo que costará revisarla.
    pend.sort(key=lambda x: (0 if x[1]['custom_id'].endswith('__R') else 1, JOBS.index(x[0])))
    for job, r in pend:
        c = est_cost(r) * (1.0 if r['custom_id'].endswith('__R') else 1.4); total_pend += c
        if c > room: continue
        b = len(json.dumps(r, ensure_ascii=False).encode())
        if batch and (batch[0][0] != job or size + b > MAX_LOTE_BYTES or len(batch) >= MAX_LOTE_REQ):
            send(batch); batch, size = [], 0
        batch.append((job, r)); size += b; room -= c
    send(batch)
    print(f'mandados {sent} · costo estimado de todo lo pendiente ≈ ${total_pend:.2f}')
    json.dump(est, open(est_path, 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main()
