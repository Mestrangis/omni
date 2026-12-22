# Putedex

Caja de herramientas del grupo. HTML, CSS y JavaScript sin framework; Supabase (datos, acceso y tiempo real), Cloudinary (imágenes) y Capacitor (Android).

**Para retomar el proyecto, empieza por [docs/ESTADO.md](docs/ESTADO.md)**: arquitectura, publicación, reglas, convenciones y lo que está a medias.

- `web/` — la app. `js/core` es lo común, `js/pages` las pantallas generales y `js/tools/<herramienta>` cada herramienta.
- `supabase/` — migraciones, políticas RLS y las funciones `acceso`, `nombres`, `push` y `tiermaker`.
- `android/` — proyecto de Capacitor.
- `scripts/` — `iconos.py` dibuja los iconos de la web; `vendor.mjs` copia librerías y fuentes a `web/`; `sellar.mjs` prepara `_site/` con versión y caché.

## Añadir una herramienta

1. Crea `web/js/tools/<nombre>/index.js` con `montar(raiz, partes)`, que devuelve una función de limpieza. Opcional: `montarAdmin(el)`.
2. Regístrala en `web/js/tools/manifiesto.js` (id, nombre, icono, color, ruta).
3. Si guarda datos, añade una migración en `supabase/migrations/` con su RLS.

## Desarrollo

    npm install
    node tests/nube-falsa.mjs    # http://localhost:5179, datos de muestra en memoria
    node tests/sql.test.mjs      # permisos, rachas y deshacer
    node tests/cartas.test.mjs   # reglas de Cartas: claves, revelar, pistas, admin
    node tests/competicion.test.mjs  # competiciones: nadie suma a otro, noches y ganadores

## Publicar

- Web: la publica el repositorio `putedex/putedex.github.io` en https://putedex.github.io, cada hora o al lanzar su workflow `web.yml`.
- Android: cada release con etiqueta `vX.Y.Z` compila y adjunta `putedex.apk` firmado (y una copia como `omni.apk`, que es la que buscan las versiones anteriores a la 1.3). El paquete sigue siendo `app.omni.grupo` para que se instale encima.
- Base de datos: las migraciones se aplican con `supabase db query` (no con `db push`); los pasos están en [docs/ESTADO.md](docs/ESTADO.md).
- `despierto.yml` pregunta algo a Supabase dos veces por semana para que el plan gratuito no lo pause.
