# Comentarios bíblicos (dominio público)

- `en/mh/` Matthew Henry, *Commentary on the Whole Bible* (1706–1721). Fuente: módulo CrossWire/SWORD "MHC" (CCEL), dominio público.
- `en/jfb/` Jamieson, Fausset y Brown, *Commentary Critical and Explanatory on the Whole Bible* (1871). Fuente: módulo CrossWire/SWORD "JFB", dominio público.
- `en/gill/` John Gill, *Exposition of the Entire Bible* (1746–1763). Fuente: HelloAO, Public Domain Mark 1.0.

Armado con `scripts/comentarios-build.py` desde el paquete abierto SOTW historical-commentary-resources.
Un archivo por autor, libro (0 = Génesis … 65 = Apocalipsis) y capítulo: `{"e": [[desde, hasta, "texto"], ...]}`.
Las traducciones al español van en `es/<autor>/` con la misma forma, y se suman a `SPANISH_READY` en `src/lib/commentaries.ts`.
