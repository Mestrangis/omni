# Omni

Caja de herramientas del grupo. HTML, CSS y JavaScript sin framework; Supabase (datos, acceso y tiempo real), Cloudinary (imágenes) y Capacitor (Android).

- `web/` — la app. `js/core` es lo común, `js/pages` las pantallas generales y `js/tools/<herramienta>` cada herramienta.
- `supabase/` — migraciones, políticas RLS y la función `acceso` (entrar, registrarse, códigos).
- `android/` — proyecto de Capacitor. `assets/` — iconos de origen.
- `scripts/` — `vendor.mjs` copia librerías y fuentes a `web/`; `sellar.mjs` prepara `_site/` con versión y caché.

## Añadir una herramienta

1. Crea `web/js/tools/<nombre>/index.js` con `montar(raiz, partes)`, que devuelve una función de limpieza. Opcionales: `resumen()`, `actividad()`, `escucharCambios(f)` y `montarAdmin(el)`.
2. Regístrala en `web/js/tools/manifiesto.js` (id, nombre, icono, color, ruta).
3. Si guarda datos, añade una migración en `supabase/migrations/` con su RLS.

## Desarrollo

    npm install
    node tests/nube-falsa.mjs    # http://localhost:5179, datos de muestra en memoria
    node tests/sql.test.mjs      # permisos, rachas y deshacer
    node tests/cartas.test.mjs   # reglas de Cartas: claves, revelar, pistas, admin

## Publicar

- Web: cada push a `main` va a GitHub Pages.
- Android: cada release con etiqueta `vX.Y.Z` compila y adjunta `omni.apk` firmado.
- Base de datos: `npx supabase db push --remote` y `npx supabase functions deploy acceso --remote`.
- `despierto.yml` pregunta algo a Supabase dos veces por semana para que el plan gratuito no lo pause.
