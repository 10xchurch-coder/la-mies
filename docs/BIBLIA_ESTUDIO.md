# Biblia de estudio por colores

Fecha: 10 de diciembre de 2026. **Abierta a todas las iglesias desde el 19 de diciembre de 2026 (función `biblia_estudio`, nombre "Biblia de estudio La Mies").**

## Qué es

En la Biblia de la app, los versículos de cada tema aparecen pintados con el color del tema y un dibujito al empezar el pasaje.
Al tocar el versículo aparece el botón del tema: abre la nota de ese pasaje, el pasaje anterior y el siguiente del mismo tema
(para seguir la cadena por toda la Biblia) y lo esencial del tema. Los tres puntitos de colores de arriba abren la lista de temas.

- **El evangelio, en orden (6):** pecado, infierno y juicio, la cruz, salvación por gracia, seguridad eterna, el cielo.
- **Para crecer (10):** bautismo, iglesia, la Biblia, oración, ganar almas, dar, vida santa, Espíritu Santo, Jesús es Dios, Cristo vuelve.
- Cada tema tiene tres listas: **Lo esencial** (en el orden para mostrarlo), **Suelen preguntar** (pasajes que usan para decir
  lo contrario, con su explicación) y **Todos** (en el orden de la Biblia).

## Dónde está cada cosa

| Archivo | Qué es |
|---|---|
| `content/biblia-estudio/temas.json` | Los temas: nombre, color, ícono y resumen. |
| `content/biblia-estudio/NN-tema.txt` | Un pasaje por renglón: `Cita \| marcas \| nota`. `*` = esencial, `?` = suelen preguntar. |
| `scripts/bible-study-build.py` | Arma `src/data/bible/estudio.json`. Falla si una cita no existe en la Gómez. Con `--ver tema` imprime cada pasaje con su texto. |
| `scripts/bible-study-quotes.py` | Lista lo que una nota pone entre comillas y no está tal cual en el pasaje. |
| `src/lib/bibleEstudio.ts` | La lógica (se prueba sola, `tests/bibleEstudio.test.ts`). |
| `src/lib/bibleEstudioAccess.ts` | Quién la ve (`STUDY_PREVIEW`). |
| `app/biblia/temas.tsx`, `app/biblia/tema.tsx`, `src/components/BibleStudy*.tsx` | Las pantallas. |

## Para cambiar o sumar un pasaje

1. Editar el `.txt` del tema (o `temas.json`).
2. `python3 scripts/bible-study-build.py` y después `python3 scripts/bible-study-quotes.py`.
3. Leer el pasaje con `python3 scripts/bible-study-build.py --ver <tema>` antes de publicar: la nota tiene que decir lo que dice el texto.

Las notas son de doctrina bautista y usan las palabras de la Reina Valera Gómez. No se cambia ninguna palabra del texto bíblico.

## Para abrirla a todos

1. `STUDY_PREVIEW = false` en `src/lib/bibleEstudioAccess.ts`.
2. Sumar la función `biblia_estudio` (hija de `biblia`) en `src/lib/features.ts` con las rutas `/biblia/temas` y `/biblia/tema`,
   y usar `fOn('biblia_estudio')` en `useStudyBible`, para que cada iglesia la prenda o apague.
3. Sumarla en `src/lib/bibleSources.ts` ("Acerca de los textos").

## Lo que falta

- Es una primera pasada: 848 pasajes (1.435 versículos), los más claros de cada tema. No está marcado todavía cada versículo de la Biblia.
- Las notas están solo en castellano (los nombres de los temas sí están en inglés).
- En la RV1909, en los capítulos donde cambia el número de los versículos, los colores no se muestran.
