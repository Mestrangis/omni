# Putedex: estado del proyecto y traspaso

Actualizado el 28-12-2026, con la versión **1.54.0** publicada. Está pensado para que otro chat de Claude Code siga desde aquí sin más contexto.

> El repositorio es **público**. Aquí no van contraseñas, claves, correos, la clave del grupo, nombres de personas, ni nombres o claves de cartas. Mantenlo así.

**Lo primero al retomar**

1. Lee el apartado 7 (estado y tareas a medias) y el 6 (convenciones).
2. Comprueba que en la carpeta local siguen `firma/` y `design/`. No están en el repo (`.gitignore`) y no se pueden recuperar desde GitHub.
3. `npm install`, y `gh auth status` con la cuenta `Mestrangis`. El CLI de Supabase se usa con `npx supabase` y necesita sesión iniciada en el PC.

---

## 1. Qué es Putedex

"Caja de herramientas" privada para un grupo de amigos: app de Android, app web instalable en iPhone y web en el PC. Antes se llamaba **Omni**, y ese nombre sigue en el repo, en el paquete de Android, en el proyecto de Supabase y en algunas claves internas. No hay que renombrarlo.

Se entra con nombre y código de 4 cifras. El registro es libre para quien tenga la clave del grupo. Hay un admin, que dentro de las herramientas es un usuario más: sus poderes están en el panel de admin y en Moderación.

El inicio enseña las herramientas (ordenadas por uso hasta que se coloca una a mano), "Te toca" (porras y competiciones), contadores fijados y la pista de hoy. Un punto rojo marca las herramientas con novedades.

| Herramienta | Qué hace |
|---|---|
| **Contadores** | Marcadores del grupo o privados, en franjas a todo el ancho. Deslizar a la derecha suma; mantener pulsado y soltar resta o anota; mantener y arrastrar reordena. Cada suma puede llevar frase y foto. Detalle con estadísticas, cronología y rachas. Deslizar más lejos suma y abre la cámara. **Temas** animados por contador, con intensidad y, en tres de ellos, dibujos. **Competiciones**: cada uno suma solo lo suyo, con ranking de esta noche e histórico, noches anteriores y un margen para anotar lo olvidado. Widget de Android y campana "Avisarme cuando sumen". |
| **Cartas** | Cartas coleccionables que crea el grupo y que los demás descubren escribiendo palabras. **Claves** con **variantes**, mínimo de claves, 5 rarezas (común, rara, épica, legendaria, mítica) y cartas comunitarias. Colección, "a medias", regalos, "Quién la tiene" y tablón de **pistas** por persona. **Modo rápido** en el PC (borradores, teclado, recorte) e importación **CSV/JSON** con fotos. |
| **Azar** | Dados 3D con física (d4 a d20), moneda, ruleta, equipos, sorteos por eliminación y listas de opciones propias. |
| **Porras** | Apuestas sin dinero de tres tipos: opciones, número o fecha (con "Nunca"). Las apuestas se destapan al cerrar. Cuadro de honor de la temporada actual, de cualquiera pasada (el año en que se cierran las apuestas, aunque se resuelva después) y de siempre. |
| **Cuentas** | Gastos compartidos por grupos, reparto, foto del ticket y "cómo saldar" con el mínimo de transferencias. |
| **Tier lists** | Plantillas con elementos e imágenes; cada persona ordena la suya y sale la del grupo, con polémicos y comentarios. **Modo rápido** para muchas imágenes, **Coincidencias** (con quién coincido más) e **importación de TierMaker** (ver 7.2). |
| **Juegos** | "¿Quién soy?", "¿Quién es más probable que…?", Sintonía, Ranking a ciegas, Telepatía, Contesta por otro y El impostor. Salas en directo, con botes que llena el grupo. |
| **Bingo** | Cada uno escribe su cartón (4×4 o 5×5) con lo que cree que va a pasar esa noche y lo va marcando; se cantan línea y bingo. Un bote de ideas ayuda a rellenarlo. |
| **Piques** | Duelos 1 contra 1 o por parejas en cualquier juego, con ranking ELO, "rey" de cada juego y cara a cara. |
| **Cápsulas** | Mensajes, fotos y predicciones sellados hasta una fecha. |
| **Encuestas** | Votar pegando tu cara, en directo; con nombre o anónimas, y resultados siempre, al votar o al cerrar. |
| **Accesos directos** | "Herramientas enlace" que abren otra web: **CVJ** (todo el grupo) y **Shits League** (solo personas elegidas). Los gestiona el admin. Cada uno puede ocultarlos en "Editar inicio" (`inicio.ocultos` de `herramientas_orden`). |

Fuera de las herramientas: perfil, ajustes, temas de la base, icono de la app, notificaciones, últimos avisos, tutoriales, instalar en otro móvil.

---

## 2. Arquitectura y stack

HTML, CSS y JavaScript con módulos ES, **sin framework ni compilación**. Rutas con `#/`. El código y los comentarios están en español.

### Carpetas

| Ruta | Contenido |
|---|---|
| `web/` | La app entera (lo que se publica) |
| `web/js/core/` | Lo común: `nube.js` (Supabase), `cache.js`, `copia.js` (lo guardado en el móvil), `guardadas.js` (fotos), `red.js` (aviso de sin conexión), `ui.js`, `html.js` (plantillas que escapan), `imagenes.js` y `imagen-obrero.js`, `gente.js`, `selector.js`, `novedades.js`, `carga.js` (el inicio en una petición), `push.js`, `avisos.js`, `actualizar.js`, `tema.js`, `vida.js` (primer/segundo plano), `volver.js`, `rutas.js`, `pegar.js`, `zip.js`, `pc.js`… Cada archivo empieza con un comentario que explica qué hace |
| `web/js/pages/` | Pantallas generales (inicio, perfil, ajustes, temas, admin, moderación, notificaciones…) |
| `web/js/tools/<id>/` | Cada herramienta, con su `index.js`, sus datos (`datos.js`) y su CSS |
| `web/js/tools/manifiesto.js` | Registro de herramientas |
| `web/js/config.js` | URL y clave **publicable** de Supabase (públicas), repo y dirección web |
| `web/sw.js`, `web/push/` | Service worker de la app y el de OneSignal |
| `supabase/migrations/` | 67 migraciones: tablas, RLS y casi toda la lógica del juego, en funciones SQL |
| `supabase/functions/` | Edge Functions: `acceso`, `nombres`, `push`, `tiermaker` |
| `android/` | Proyecto de Capacitor con código propio en `app/omni/grupo/` |
| `scripts/` | `sellar.mjs` (prepara `_site/` con versión y huellas), `actualizacion.mjs` (decide caliente o APK), `servir.mjs`, `vendor.mjs`, `tres.mjs`, `iconos.mjs`/`.py`, `iconos-especiales.py`, `equidad.mjs` (comprueba que dados y moneda son justos) |
| `tests/` | Pruebas sobre Postgres en memoria (PGlite) con las migraciones reales; `nube-falsa.mjs` es el servidor de desarrollo |
| `redireccion/` | Lo único que se publica en la dirección vieja |
| `design/`, `firma/`, `_site/` | Solo locales, ignoradas por git: maquetas del usuario, firma de Android y resultado de sellar |

### Manifiesto y cómo añadir una herramienta

Cada entrada: `{ id, nombre, icono, color, ruta, oscura?, propio?, cargar }`.

- `oscura`: `true` o un color de fondo, para herramientas siempre oscuras.
- `propio`: color de fondo de una herramienta con estilo propio que no lleva el modo oscuro general.
- `cargar`: import dinámico del módulo, que exporta `montar(raiz, partes)` (devuelve la limpieza) y, si quiere, `montarAdmin(el)` para su parte del panel de admin.

Pasos:

1. Carpeta `web/js/tools/<id>/` con `index.js` y su CSS propio.
2. Entrada en `manifiesto.js`.
3. Migración nueva con tablas, **RLS activada en todas** y funciones. La fecha del nombre debe ser posterior a la última (`20270202130000`: van por delante del calendario real).
4. Conectarla con lo transversal, todo en SQL: `novedades_de()` y la lista de `novedades_mias()` (punto rojo), funciones `mod_*` (Moderación), disparador `castigo_frena` en lo que se crea, y `avisos_tipos()` más `avisar()` si manda notificaciones (también `web/js/pages/notificaciones.js`).
5. Añadir su lectura en directo a la publicación `supabase_realtime` solo si hace falta, y soltarla al salir o en segundo plano.
6. Prueba en `tests/` y datos de muestra en `nube-falsa.mjs`.

Las herramientas enlace **no** van en el código: se crean en Admin > Accesos directos (tablas `enlaces` y `enlaces_personas`).

### Android (Capacitor 9)

- Paquete **`app.omni.grupo`**, nombre visible Putedex. **Nunca cambiar el paquete ni la firma**: el APK nuevo debe instalarse encima.
- Código nativo propio: actualizador, widgets, cambio de icono (18 variantes), pantalla encendida, sesión compartida con el widget y notificaciones (OneSignal, canal "Avisos del grupo").
- El APK que se publica lo compila GitHub Actions. En el PC también compila (`ANDROID_HOME` en `AppData/Local/Android/Sdk`, `JAVA_HOME` en Temurin 21, `node scripts/sellar.mjs desarrollo`, `npx cap sync android` y `./gradlew assembleDebug` en `android/`). El único emulador es de Android TV, que no admite widgets.

#### Widgets (1.45.0)

Cuatro: Contador (`WidgetPequeno` y `WidgetMediano`; **no renombrar esas clases**, o se pierden los ya colocados), Clasificación de esta noche, Carrusel de cartas y Accesos. El diseño está en `design/putedex-widgets-android.html` (solo local).

| Archivo (`app/omni/grupo/`) | Qué hace |
|---|---|
| `Widgets.java`, `WidgetBase.java` | Lo común: configuración de cada uno, +1, deshacer, puesta al día y pintado |
| `Datos.java` | Última respuesta de `widgets_datos` guardada en el móvil; sin red se pinta con ella |
| `Cola.java`, `Trabajos.java` | +1 sin enviar y tareas en segundo plano (WorkManager) |
| `Marcador.java`, `Escena.java`, `Competicion.java` | Contador y Clasificación, con los temas dibujados quietos |
| `Carrusel.java`, `Carta.java`, `Laminas.java`, `CarruselServicio.java` | Carrusel: cada carta es una imagen que se dibuja cuando hace falta |
| `Accesos.java`, `ConfigurarWidget.java`, `WidgetsPlugin.java` | Accesos, pantallas de configuración y puente con la web (`core/widgets.js`, Perfil > Widgets) |

- Todo se dibuja en una imagen: es la única forma de usar las letras de los temas. Los botones son vistas transparentes encima (`widget_lamina.xml`), así que si se mueve un botón en `Marcador.java` hay que moverlo también ahí. En un widget no se puede usar `<View>`: el widget sale en blanco.
- Letras, humo, llamas y baldosas salen de `scripts/recursos-widgets.py`. **Si se añade una herramienta o un tema, hay que volver a lanzarlo** y añadir la escena a `Escena.java`.
- El carrusel lo pasa la propia pantalla de inicio (`AdapterViewFlipper`) y solo mientras se ve. El tiempo no se puede cambiar desde código: hay un layout por cada uno.
- Tamaño: un solo widget por tipo, que cambia de forma al estirarlo.
- **Actualización**: un cambio en un contador, competición o carta que enseña un móvil lo apunta en `widgets_dispositivos`; la función `push` le manda un aviso silencioso (como mucho uno cada 10 s por móvil) y el widget pide los datos. Solo llega a quien tiene las notificaciones activadas; sin ellas, cada 15 minutos (6 horas si solo hay cartas o accesos). Con ahorro de batería Android puede retrasarlo.
- Muestras de todos los tamaños y prueba del +1 en el emulador: `design/lab/muestra-widgets/` (solo local; `debug/` se copia a `android/app/src/` y **se quita antes de publicar**).

### Icono de la app (1.53.0)

18 variantes: 8 «Especiales», que son imágenes, y 10 «Clásicos», vectores. Se eligen en Perfil > Icono de la app.

- **Añadir uno de imagen:** original de 1536 (lienzo de 108 dp, lo visible son los 1024 del centro) en `design/iconos/`, que no se sube. Añadir su id en `iconos-especiales.py`, `iconos.mjs`, los alias del manifiesto, `ALIAS` de `IconoPlugin.java` e `IDS` de `index.html`; después, pasar los dos scripts.
- **Android:** un `activity-alias` por icono y solo uno activo. Desde Android 13 el cambio va en una sola operación; antes, primero se activa el nuevo. Si se queda a medias y hay dos, al abrir la app se deja el elegido. Widgets y avisos no dependen del alias: los widgets abren `.Principal`, y los avisos, la actividad de lanzamiento que haya.
- **iPhone:** no hay cambio directo. `window.putedexIcono` (`index.html`) cambia el `apple-touch-icon` y el icono de la pestaña, y lo guarda en `icono-web`. La app instalada y Safari no comparten almacén: por eso la pantalla da un enlace con `?icono=<id>`. Los PNG de `web/icons/iphone/` no van en el APK, en `web.zip` ni en lo que guarda el service worker.

### PWA (iPhone y web)

Se instala desde https://putedex.github.io. El service worker guarda la app por huellas (solo baja lo cambiado) y hasta 800 fotos. En iPhone las notificaciones exigen la app instalada en la pantalla de inicio.

### Supabase

Proyecto `omni` (referencia `sbuipejpvhjqrigezhtc`), plan gratuito.

**Regla general:** RLS activada en todas las tablas. Muchas no tienen ninguna política a propósito: solo se llega a ellas por funciones `security definer` que comprueban quién llama.

| Zona | Tablas |
|---|---|
| Base | `usuarios` (incluye `apariencia`), `ajustes`, `secretos`, `acceso_intentos`, `visitas`, `tutoriales`, `herramientas_orden`, `enlaces`, `enlaces_personas` |
| Contadores | `contadores`, `contador_entradas`, `contador_miembros`, `contador_participantes`, `contador_seguidores`, `contadores_orden` |
| Cartas | `cartas`, `carta_variantes`, `carta_coleccion`, `carta_casi`, `carta_pistas`, `carta_avisos`, `cartas_ajustes`, `cartas_pulso` |
| Azar | `azar_listas`, `azar_listas_miembros` (y `ajustes.dados`) |
| Porras | `porras`, `porra_apuestas`, `porra_miembros` |
| Cuentas | `cuentas_grupos`, `cuentas_miembros`, `cuentas_gastos`, `cuentas_reparto`, `cuentas_pagos` |
| Tier lists | `tier_plantillas`, `tier_niveles`, `tier_elementos`, `tier_votos`, `tier_envios`, `tier_miembros`, `tier_comentarios`, `tier_gustos`, `tier_frases`, `tier_papelera`, `tier_avisado`, `ia_llamadas` |
| Juegos y Bingo (ver "Juegos con sala") | `juegos_entradas` (los botes de los dos), `juegos_salas`, `juegos_votos`, `juegos_secretos` (lo que no se enseña aún), `juegos_presencia`, `juegos_records`, `juegos_vistos`, `juegos_partidas(_gente)`, `juegos_avisadas`, `juegos_repartos`, `juegos_no_molan`, `bingo_partidas` |
| Piques | `piques_juegos`, `piques_duelos` |
| Cápsulas | `capsulas`, `capsulas_contenido`, `capsulas_aperturas`, `capsulas_ajustes`, `capsulas_sin_aviso` |
| Encuestas (sin acceso directo, solo funciones) | `encuestas`, `encuestas_opciones`, `encuestas_votos`, `encuestas_miembros`, `encuestas_avisadas` |
| Avisos | `avisos`, `avisos_ajustes`, `avisos_apagados`, `avisos_hechos`, `push_cola`, `push_dispositivos` |
| Moderación | `castigos`, `mod_registro` |

**Familias de RPC:** `cartas_*`, `porras_*` y `porra_*`, `contador(es)_*`, `competicion_*`, `cuentas_*`, `tier_*`, `juegos_*`, `bingo_*`, `piques_*`, `capsula(s)_*`, `enlace(s)_*`, `avisos_*`, `push_*`, `mod_*`, `novedades*`, `tutorial_*`, `ia_*`, más `ajustes_app`, `latido`, `es_admin`, `es_miembro` y `sigo_aqui` (la única para anónimos: mantiene vivo el proyecto).

**pg_cron:**

| Tarea | Cada | Hace |
|---|---|---|
| `avisos-reloj` | 1 min | `avisos_reloj()`: porras que cierran o esperan resultado, aviso diario de cartas, cola de push, "no molestar", y `encuestas_reloj()` (cierra las que tocan y avisa a quien no ha votado) |
| `capsulas-avisar` | 5 min | `capsulas_avisar()` |
| `cartas-pistas` | 5 min (minutos 2, 7, 12…) | `cartas_publicar_pistas()` |
| `juegos-salas` | 2 min (los impares) | Cierra las salas vacías o paradas |

**Edge Functions** (todas con `verify_jwt = false`; cada una hace su comprobación):

- `acceso`: entrar, registrarse, códigos y acciones del admin sobre usuarios. La contraseña real de Auth es un HMAC del código con un secreto de la base (`secretos.pimienta`). Limita los intentos.
- `nombres`: sugiere nombres para imágenes con Gemini y, si se enciende, Rekognition.
- `push`: vacía `push_cola` hacia OneSignal. La llama la base de datos con `pg_net` y una clave propia.
- `tiermaker`: lee una plantilla pública (título, tiers y direcciones de imágenes).

**Aplicar cambios.** No se usa `db push`. La base tiene *safeupdate*: todo `update` y `delete` necesita `where`.

```bash
# SQL suelto (probar siempre antes con begin; … rollback;)
npx supabase db query --remote=sbuipejpvhjqrigezhtc --file archivo.sql --yes -o csv

# Migración: un archivo temporal con
#   begin;  <contenido de la migración>
#   insert into supabase_migrations.schema_migrations (version, name) values ('<fecha>', '<nombre>');
#   commit;
# y se ejecuta con la orden de arriba.

npx supabase functions deploy <nombre> --remote=sbuipejpvhjqrigezhtc --use-api --yes
```

### Imágenes (Cloudinary)

Subida directa desde el cliente con el preset **sin firma** `omni_preset`, que tiene la transformación de entrada `c_limit,w_1600,h_1600`. Antes de subir, un worker reduce a 1600 px, gira según EXIF y quita metadatos. En la base solo se guarda la URL; al mostrar se pide con `f_auto,q_auto` y el ancho necesario. El API Secret no se usa en ningún sitio.

### Notificaciones (OneSignal + Firebase)

Todo se decide en el servidor: `avisar()` guarda el aviso → `push_cola` → función `push` → OneSignal → FCM (Android) o web push. El usuario enciende o apaga cada tipo y pone "no molestar"; lo retenido se entrega junto después. Las sumas de un contador se agrupan cada 15 minutos. Solo el aviso manual del admin (`admin-aviso`) ignora los interruptores por tipo. El de pistas viene apagado de fábrica.

### Copias de seguridad

Supabase no hace ninguna en el plan gratuito. Las hace el repositorio **privado** `Mestrangis/putedex-copias` (`.github/workflows/copia.yml`) una vez por semana, el lunes a las 02:17 UTC, con otros dos intentos (lunes 08:17 y martes 02:17) si falta la de esa semana.

- **Qué guarda**: la release `copias` tiene las cuatro últimas `semanal-AAAA-MM-DD.copia`. Ya no hay diarias ni mensuales: como mucho se puede volver un mes atrás. Solo se borran viejas después de guardar bien la nueva.
- **Cómo**: el workflow llama a la función `copia`, que lee todo con `copia_datos()` (tablas de `public`, cuentas de `auth` y lista de migraciones) y lo devuelve **ya cifrado** (AES-256-GCM, con la clave cerrada con RSA-4096). La función solo contesta a ese repositorio, que se identifica con el pase OIDC de GitHub: no hay contraseñas guardadas en ningún sitio.
- **La clave que las abre** está solo en `firma/copias-privada.pem`. Si se pierde, las copias no sirven. Si se cambia, hay que poner la pública nueva en `supabase/functions/copia/index.ts` y conservar la vieja para las copias viejas.
- **Avisos**: si falla, aviso de Putedex al admin (`copia_anotar`). Si pasan 8 días sin una buena, otro al día (`copias_vigilar`, cada hora). Si lo que falla es el propio Supabase, solo queda el correo de GitHub a la cuenta `Mestrangis`. También se da por fallida, aunque se guarda, si ocupa menos de la mitad que la anterior.
- **No entra**: las fotos de Cloudinary, los archivos de `firma/`, la configuración de OneSignal, Firebase y Cloudinary (sí la clave de OneSignal, en `secretos`), ni Storage, que no se usa.

**Restaurar** (`gh` con la cuenta `Mestrangis`)

```bash
gh release view copias -R Mestrangis/putedex-copias                                   # qué copias hay
gh release download copias -R Mestrangis/putedex-copias -p 'semanal-AAAA-MM-DD.copia' -D "$TEMP/copia"
node scripts/copias.mjs probar "$TEMP/copia/semanal-AAAA-MM-DD.copia"                   # en memoria; no toca la real
node scripts/copias.mjs sql "$TEMP/copia/semanal-AAAA-MM-DD.copia" "$TEMP/copia/sql"    # deja los dos .sql, SIN cifrar: borrarlos al acabar
```

1. **`probar` siempre primero.** Monta una base local con las migraciones, carga la copia y compara cada tabla con su suma. Tiene que decir que todas coinciden.
2. **Se ha estropeado algo en la base de siempre:** hacer antes una copia nueva (`gh workflow run copia.yml -R Mestrangis/putedex-copias`; ojo, sustituye a la de hoy: bajar esa antes) y ejecutar `2-datos.sql`. **Vacía todas las tablas y deja lo que había en la copia**: lo posterior se pierde. Si solo falta una parte, sacar esas filas de `2-datos.sql`. Pedir siempre permiso al usuario.
   - Tiene que estar en las mismas migraciones que la copia. Si después hubo más, `2-datos.sql` borra también su registro: volver a apuntarlas en `schema_migrations`.
3. **El proyecto de Supabase ya no existe:** crear otro, activar `pg_cron` y `pg_net`, ejecutar `1-estructura.sql` y `2-datos.sql`, desplegar las cinco funciones, cambiar la dirección y la clave en `web/js/config.js`, la dirección en `secretos.push_url` y en `copia.yml`, y sacar release. Las contraseñas siguen valiendo; todos tienen que volver a entrar.

Las órdenes para ejecutar los `.sql` son las de "Supabase", más arriba. Probado el 22-12-2026 con la primera copia real: 90 tablas y 1.760 filas, todas iguales. El caso 3 no se ha probado en un proyecto nuevo de verdad. Prueba automática: `tests/copias.test.mjs`.

**Fotos de Cloudinary: no están cubiertas.** Son 148 y ocupan unos 12 MB; la base solo guarda sus direcciones. Opción gratuita: su copia automática (Settings > Backup), que gasta de la cuota gratuita y hay que encender antes de perder nada, con la copia inicial para las que ya están. No protege si se pierde la cuenta entera; para eso habría que llevarlas también al repositorio privado.

### Caché y tiempo real

- **IndexedDB**: `omni` (copias de cada herramienta), `omni-cola` (los +1 sin enviar) y los borradores de los modos rápidos. Las cartas se refrescan por diferencias (`cartas_novedades`); el resto, ver "Qué se guarda en el móvil".
- **Cache API**: la app (service worker), las fotos (`omni-fotos`) y el mapa de La caza (`omni-mapa`, unas 400 piezas como mucho). Las dos últimas se borran al cerrar sesión.
- **Realtime** solo de la herramienta visible; se suelta en segundo plano. Juegos y Encuestas usan avisos privados (Broadcast, `realtime.send`) con lo que ha cambiado dentro; Contadores y Tier lists, un aviso vacío (`escuchar` con `difusion`); el resto, los cambios de sus tablas.

### Qué se guarda en el móvil (1.50.0, por trozos desde 1.54.0)

| Qué | Dónde |
|---|---|
| Pantallas, iconos, letras, sonidos y reglas | Siempre: service worker en la web y el iPhone; dentro de la app en Android |
| Miembros, mis cartas, contadores, porras, encuestas, cuentas, tier lists, piques, listas de Azar, noches de Bingo acabadas, ideas, totales de los botes y lo que he metido | Copia: se enseña al momento y solo baja si ha cambiado |
| ¿Quién soy? | Un lote por móvil; se repone cuando queda un cuarto (o 3) |
| Fotos | Las ya vistas, en el tamaño en que se vieron, 60 MB como mucho; fuera las más antiguas |
| Salas abiertas, partidas en juego (también de Bingo), quién vota y los +1 de los demás | Del servidor. La copia de una lista lleva los totales de la última vez, que se corrigen al ponerse al día |
| Cartas sin descubrir, apuestas ocultas, cápsulas (ni abiertas), votantes de una anónima, secretos de una sala | Nunca: el servidor no los manda, o no se guardan |

- **`copias(pide, zona)`** (SQL) recibe `{ copia: { h, c } }`: la huella de lo que hay en el móvil y las de sus trozos. Si no ha cambiado devuelve solo `h`; si ha cambiado, `{ h, c, n }`: los campos que cambian y **solo los trozos nuevos** (`copia_trozos`). Un trozo es un elemento de una lista, una clave de un objeto o un valor suelto, en el primer nivel. Las versiones de antes de 1.54.0 mandan solo la huella y reciben `{ h, v }`, entera. `una_copia(k)` dice qué hay en cada una, **con los permisos de quien pregunta**. `inicio_todo(..., tengo)` hace lo mismo con las del inicio.
- **`core/copia.js`**: `leer`, `traer` (undefined si no ha cambiado, null si ya no es para mí) y `guardar`. Las que se piden a la vez van en una petición. Si una herramienta cambia lo suyo sin esperar al servidor, llama a `tocada(k)` y la próxima vez se rehace con lo del servidor, sin bajar los trozos que ya están. Una herramienta nueva: su clave en `una_copia` y estas funciones.
- **Para que un cambio pese poco**, lo que cambia a menudo tiene que ir en trozos pequeños y sin nada calculado de más: en una tier list los votos van juntos por persona y tier, y las medias las echa cada móvil.
- **Al perder el acceso o borrarse algo**, al ponerse al día se va su copia, su detalle (`podar`) y sus fotos, si no salen en otra copia. **Al cerrar sesión** (`borrarTodo`) no queda nada de la persona, tampoco los +1 sin enviar ni los borradores: antes se avisa de cuántos se pierden. Si la sesión se acaba sola, esos esperan a que vuelva a entrar.
- **Sin conexión**: `red.js` pone abajo "Sin conexión · puede no estar al día". Lo dicen el móvil y las propias peticiones (wifi sin internet). En las salas, no: tienen su aviso.
- **En Android** las fotos que no son de cartas las guarda el propio sistema (WebView), con su tope: la app no puede borrarlas una a una.

### Actualizaciones en caliente (Android)

`web/js/core/actualizar.js` y `ActualizadorPlugin.java`, sin servicios externos. La app lee `actualizacion.json` de la última release. Si su APK es igual o más nuevo que `apkMin`, baja `web.zip`, comprueba el sha256 y lo aplica al reabrir o al tocar "Recargar". La versión nueva queda a prueba: si no arranca, vuelve sola a la anterior y no la reintenta. Si hace falta APK, lo descarga con progreso y abre el instalador.

### Gemini y Rekognition (opcionales)

Las claves se ponen en Admin > Tier lists. Sin clave, las sugerencias por IA no aparecen y todo lo demás funciona. En España, el proyecto de Google necesita la facturación activada. Rekognition (solo famosos) está preparado y apagado.

### Temas de la base

Nueve temas: Clásico, Grafito, Tapete, Cartel, Nácar, Atardecer, Noche de neón, Papel y Tu foto, con color de acento. Solo cambian inicio, perfil, ajustes, admin, menús y avisos; **las herramientas conservan su estilo**. Cada persona tiene **un tema para el modo claro y otro para el oscuro** (`usuarios.apariencia`: `tema_claro` y `tema_oscuro`; `tema` se sigue escribiendo para las versiones viejas); vale cualquier tema en cualquier modo. Acento y foto son comunes. El modo (Automático, Claro u Oscuro) se guarda por dispositivo. El script de `web/index.html` (`window.putedexTema`) lo aplica antes de pintar. Estilos en `web/css/temas.css`.

Ojo: `scripts/vendor.mjs` quita las fuentes que no tiene en su lista (Manrope, Zilla Slab, Courier Prime, Cinzel…). Si lo ejecutas, revisa el diff y recupera `fuentes.css` y `LICENCIAS.txt`.

---

## 3. Despliegue y releases

### Repositorios

| Repo | Para qué |
|---|---|
| `Mestrangis/omni` (público) | Código, migraciones, releases con el APK y redirección de la dirección vieja |
| `putedex/putedex.github.io` (público) | Solo publica la web en **https://putedex.github.io**, con el código de `Mestrangis/omni` |

### GitHub Actions

| Dónde | Archivo | Cuándo | Qué hace |
|---|---|---|---|
| omni | `android.yml` | Al publicar una release | Sella, compila, firma y adjunta `putedex.apk`, `omni.apk` (copia para versiones antiguas), `web.zip` y, lo último, `actualizacion.json` |
| omni | `web.yml` ("Redireccion") | Cambios en `redireccion/` | Publica la redirección en `mestrangis.github.io/omni` |
| omni | `despierto.yml` | Lunes y jueves | Llama a `sigo_aqui` para que Supabase no pause el proyecto |
| putedex.github.io | `web.yml` ("Web") | A mano, con push o por horario (pone cada hora, pero GitHub lo lanza de verdad cada 6 a 8 horas) | Si `version.txt` no coincide con el último commit de `omni`, sella y publica |

Un push a `main` **no** publica la web al momento: hay que lanzar siempre a mano el workflow de la organización (el horario puede tardar 6 u 8 horas).

### Sacar una release

Siempre se hace igual; el sistema decide solo si es en caliente.

```bash
git add -A && git commit        # revisando antes que no se cuele nada privado
git push origin main            # con la cuenta Mestrangis
gh release create v1.45.0 -R Mestrangis/omni --target main --title "Putedex 1.45.0" --notes-file notas.md
gh workflow run web.yml -R putedex/putedex.github.io
```

Orden cuando hay base de datos: primero migración y Edge Functions (compatibles con la versión anterior), después la release.

Comprobar al final: los dos workflows en verde, `https://putedex.github.io/version.txt` igual al commit, y `releases/latest/download/actualizacion.json` con la versión nueva y el `apkMin` esperado. Si Maven responde 429 y falla el APK: `gh run rerun <id> --failed`.

Un cambio solo de documentación no necesita release.

### Cuándo hace falta APK

`actualizacion.mjs` calcula una huella de lo nativo: `android/app/src/main`, los `.gradle`, `capacitor.config.json` y las versiones de `@capacitor/*`. Si no cambia respecto a la release anterior, es **en caliente**. Si cambia (plugin, permiso, widget, icono, canal de avisos), `apkMin` sube y la app pide instalar. Se puede forzar con la variable `FORZAR_APK=1`. Conviene agrupar los cambios nativos en una sola versión.

### Versionado

Etiqueta `vX.Y.Z`; `versionName` es `X.Y.Z` y **`versionCode` = X·10000 + Y·100 + Z** (1.42.2 → 14202). Y y Z no pueden pasar de 99. `apkMin` actual: **15300** (1.53.0, iconos especiales).

### Firma (keystore)

- Local: carpeta `firma/` del proyecto (`omni.keystore` y su contraseña), ignorada por git. Ahí está también la contraseña de la base de datos.
- En CI: secretos `KEYSTORE_BASE64` y `KEYSTORE_PASSWORD`. GitHub no deja volver a leerlos.
- **Si se pierde `firma/`, no se puede recuperar la firma en local.** Sin esa firma no hay actualizaciones encima de la app instalada. Tiene que haber una copia fuera del PC.

### Dirección vieja

`https://mestrangis.github.io/omni/…` redirige a la misma ruta de `https://putedex.github.io/…` (`redireccion/index.html` y `404.html`; su `sw.js` retira el service worker antiguo). La sesión y las notificaciones no pasan de una dirección a otra: quien tuviera instalada la web vieja debe instalarla de nuevo.

---

## 4. Cuentas y servicios

Sin correos ni claves. Las contraseñas las pone siempre el usuario.

| Servicio | Cuenta | Dónde se configura |
|---|---|---|
| GitHub | Usuario `Mestrangis` y organización gratuita `putedex`, que es suya | `gh` en el PC (hay más de una cuenta: comprobar la activa) |
| Supabase | Cuenta de Google creada para este proyecto; organización "Omni", plan gratuito | CLI con sesión en el PC |
| Cloudinary | Cuenta gratuita del proyecto | Admin > Imágenes (cloud name y preset) |
| OneSignal | Cuenta que ya tenía el usuario, app **"Putedex"** | Admin > Notificaciones > Cuenta de OneSignal |
| Firebase | Proyecto **"Putedex"**, sin Analytics; solo da FCM a OneSignal | Consola de Firebase; su clave está subida en OneSignal |
| Google AI (Gemini) | Sin poner | Admin > Tier lists > Clave de Gemini |
| Amazon (Rekognition) | Sin poner, apagado | Admin > Tier lists > Claves de Amazon |

**No tocar nunca lo de la Shits League**: tiene sus propios repos, su app de OneSignal (en la misma cuenta que Putedex), su Firebase y su Supabase.

**Secretos por nombre**

- Repo `Mestrangis/omni`: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`. El de la organización no tiene ninguno.
- Edge Functions: solo los que pone Supabase (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`).
- Tabla `secretos` (sin acceso desde el cliente): `pimienta`, `gemini_*`, `aws_*`, `famosos_*`, `onesignal_app`, `onesignal_clave`, `push_url`, `push_web`, `push_secreto`.

**Panel de admin** (Perfil > Panel de admin)

- Moderación: contenido por herramienta o persona, castigos y registro.
- Accesos directos: crear, ordenar y elegir quién los ve.
- Notificaciones: enviar un aviso, hora del aviso diario de cartas (18:00) y cuenta de OneSignal.
- Cartas: palabras por búsqueda (6), pistas por tanda (3), horas de rotación (24) y días para entrar en las pistas (2). Entre paréntesis, los valores actuales.
- Azar: laboratorio de dados (la física que usan todos).
- Tier lists: desviación para ser polémico (1,25), Gemini y famosos.
- Cápsulas: máximo de años (5).
- Entrada al grupo (clave y registros abiertos), Imágenes, textos de los tutoriales y Usuarios (código nuevo, desactivar, borrar).

---

## 5. Reglas del juego y lógica delicada

**Manda el servidor.** Donde el cliente repite una regla (ELO, validación de cartas) es solo para enseñarla antes de guardar: si cambias una, cambia las dos.

### Cartas: descubrimiento

- **Normalización** (`cartas_palabras`): minúsculas, sin acentos, y todo lo que no sea letra o número separa palabras.
- **Igualdad** (`cartas_palabra_igual`): exacta, singular y plural (`-s`, `-es`, `-ces`→`-z`) o una errata (distancia 1) si la palabra buena tiene 5 letras o más y la escrita 4 o más. Los números, solo exactos.
- **Variantes**: varias formas de la misma clave; acertar dos variantes de una clave cuenta una vez. Una variante de varias palabras debe aparecer seguida.
- **Límites**: de 1 a 8 claves por carta, hasta 12 variantes por clave y al menos 3 letras por variante. El mínimo de claves necesarias no puede superar el número de claves ni las **palabras por búsqueda** (6). Las búsquedas no tienen límite.
- **Barra de frío/caliente por carta** (`cartas_calor`, `cartas_niveles`): devuelve solo id, rareza y nivel de las 3 cartas más cercanas que no tienes. Nunca las claves. Nivel = suma de las mejores claves ÷ necesarias, con tope de 1. Una clave exacta vale 1; a medio escribir vale letras ÷ longitud de la variante más larga de esa carta que empieza igual, para que **no baje mientras se escribe**. El orden, los espacios y las palabras de más no la bajan. Cada palabra escrita sirve para una sola clave.
- **Revelar** (`cartas_revelar`): si hay cartas completas, sale una al azar y repetir la búsqueda da la siguiente. Si no, se guarda "a medias" solo con las palabras que sirven, y nunca se empeora lo que había. Hay bloqueos para que solo una persona sea la primera.
- **Comunitaria**: al descubrirla alguien, la reciben todos. Un **regalo** no cuenta como descubrimiento.
- Las claves solo llegan al creador, y al admin en "Ver la carta" tras un aviso de spoiler.

### Cartas: pistas (`cartas_publicar_pistas`)

- Son **por persona**, solo de cartas que no tiene, y como mucho una palabra por carta y tanda.
- **Prioridad**: 1) cartas que nadie ha descubierto; 2) las descubiertas, primero las que tiene menos gente. Dentro de cada grupo van antes las que cumplen la antigüedad; si no hay bastantes, se completa con las más nuevas. Después, las que menos veces le han salido.
- Prefiere una palabra que no le haya salido, y suelta antes que frase.
- **Rotación**: tandas contadas desde las 12:00 (hora de Madrid). Es estable en toda la tanda (semilla: persona + tanda). Si consigue todas las cartas de su tanda, se rellena.
- Con la colección completa: "Ya tienes todas las cartas. Toca crear más".

### Cartas: numeración y totales

- El **Nº** es la posición por fecha de creación entre las cartas que existen (`cartas_numero`), de 1 a N sin huecos: al borrar una, las siguientes se recolocan. No se guarda.
- **Todos los totales** (total, tengo, faltan, a medias, creadas) salen de `cartas_cuenta`. No calcularlos en el cliente.
- "Quién la tiene" solo se ve si tienes la carta (el admin, siempre).
- **Favoritas** (`carta_coleccion.favorita`, `carta_favorita`): cada uno marca las suyas con la estrella al abrir la carta y solo las ve él. Sirven para el filtro de la colección y para el carrusel.

### Piques: ELO

- Empieza en 1500. K = 40 en los 10 primeros duelos de cada persona y 32 después. El empate vale 0,5. El margen del marcador no cuenta.
- Parejas: media de puntos y de K del equipo, y el mismo cambio para los dos.
- Cualquier alta, edición o borrado **recalcula el juego entero** por fecha (`piques_recalcular`). El autor puede corregir durante 24 horas. En empate a puntos, el rey conserva el trono.
- `elo.js` hace la misma cuenta en el cliente. El redondeo tiene que coincidir.

### Quién ve cada cosa (1.44.0)

La misma regla en todo lo que deja elegir. El selector es `web/js/core/quien.js`: textos, "Seleccionar a todos los de ahora" y el aviso de que verán también lo anterior.

- **Todo el grupo** (`grupo`): los de ahora y quien entre después, con lo anterior incluido.
- **Personas concretas** (`personas`): lista cerrada, aunque estén todos marcados. **Nunca convertirla en `grupo`.**
- Quien crea puede cambiar tipo y personas cuando quiera. Al quitar a alguien deja de verlo, pero lo suyo no se borra, sigue contando y lo recupera si vuelve.
- Quien acaba de entrar no recibe avisos ni puntos de lo anterior a `usuarios.creado_en`, salvo que se le añada a mano.
- Lo decide siempre el servidor (RLS y funciones). Algo nuevo con visibilidad tiene que filtrar también `avisar`, `novedades_mias` y sus resúmenes. Prueba: `tests/visibilidad.test.mjs`.

| Herramienta | Cómo |
|---|---|
| Porras | `porra_ve`, `porra_miembros` |
| Contadores | `contador_miembros`; también "Solo yo". En una **competición**, la lista dice quién la ve (permiso `ver`) y suman solo los participantes |
| Tier lists | `tier_miembros`; `tier_cuenta` hace que siga contando el voto de quien ya no la ve |
| Cápsulas | `capsulas.para` (null: todo el grupo); se cambia con `capsula_para`, también sellada |
| Encuestas | `encuesta_ve`, `encuestas_miembros`. Al quitar a alguien cambia el canal en directo (`canal`) y su voto sigue contando |
| Azar | `azar_listas_miembros` y `azar_lista_guardar`; también "Solo yo" |
| Accesos directos | `para_todos` o `enlaces_personas` (los gestiona el admin) |
| Cuentas | Siempre lista cerrada. No se puede quitar a quien tenga gastos o pagos |
| Bingo y salas de Juegos | La lista de jugadores de la partida |
| Piques y botes | Siempre todo el grupo |
| Cartas | Reglas propias, sin cambios |

En Moderación el admin lo ve todo, a propósito (menos el interior de las cápsulas).

### Porras

- **Visibilidad**: la regla común. Cambiarla no destapa apuestas ni reabre una cerrada.
- **Apuestas ocultas** hasta el cierre (`porra_destapada`, por RLS). Antes solo se sabe quién ha apostado.
- Número y fecha: gana quien más se acerca; los empatados ganan todos.
- **"Nunca"** (solo de fecha): si no ha pasado, ganan solo los de "Nunca"; si ha pasado, "Nunca" pierde siempre.
- Cambiar el tipo o las opciones borra las apuestas, con confirmación.

### Cápsulas

- Selladas, solo se sabe que existen. El contenido (`capsulas_contenido`) se lee únicamente si ha llegado la fecha, es para ti o tuya y **ya la has abierto** (`capsulas_leible`). Ni el autor ni el admin lo ven antes, tampoco en Moderación.
- El autor puede borrarla mientras está sellada, y cambiar para quién es (también abierta), pero no editar lo de dentro.

### Encuestas (1.48.0)

- **Todo sale de `encuesta_json(e, persona)`**: decide si van los resultados (`ve`) y, si no, por qué (`falta`: `votar`, `cerrar` o `tres`). Lo usan la lista, el detalle y el directo. Nada tapado llega al móvil, tampoco al del creador.
- **Votar** (`encuesta_votar`) manda todas mis opciones de una vez, así que se puede repetir sin efectos. El móvil lo enseña al momento y guarda lo pendiente en `localStorage` hasta que hay red. Si se cierra antes, se rechaza y se dice.
- **Directo**: canal `encuesta:<id>:<canal>`, un aviso cada 700 ms como mucho (`encuesta_difunde`); si queda alguno por salir, el móvil llama a `encuesta_avisar`. Las listas oyen `encuestas`, que solo dice "algo ha cambiado".
- **Anónimas**: resultados desde 3 votos (también al cerrar), sin nombres, sin quién falta y sin hora de voto. En Moderación solo se ve cuántos han votado. El voto sí se guarda unido a la cuenta, para poder cambiarlo: solo lo vería quien entrara en la base de datos. Quien añade una opción en una anónima no queda apuntado.
- **Límites a propósito**: con resultados tapados no se puede quitar una opción con votos (se sabría cuántos tenía); "Resultados" solo cambia para enseñar antes; al reabrir una cerrada los resultados quedan a la vista; tras desempatar no se reabre.
- El montón de caras: `reparto()` y `monton()` en `piezas.js`. Solo se anima `transform`.
- Prueba: `tests/encuestas.test.mjs`.

### El inicio en una petición (1.50.0)

- **`inicio_todo(desde, usos, abre, tengo)`** junta lo que antes eran unas 16 peticiones. Cada parte sale de la misma función y con los mismos permisos que por separado; si una falla, va sin ella y el móvil la pide aparte. `abre` añade gente, avisos y "última vez". Prueba: `tests/inicio.test.mjs`.
- **`core/carga.js`** la pide y reparte cada parte con `refrescar(dado)`. Lo guardado se pinta antes. No se repite si han pasado menos de 30 s (10 s al volver a la app); al abrir hay un repaso a los 20-40 s, por lo que cambie mientras se conectan los canales.
- **Tras una partida**, cada móvil espera un rato al azar (hasta 8 s) antes de pedir (`respiro()`).
- **Canales** (`escuchar` en `nube.js`): con el inicio delante se conectan de uno en uno tras una espera al azar, y al salir de una pantalla siguen conectados de 5 a 15 s por si se vuelve.
- **Sala**: `juegos_sala_llegar` entra y trae la sala de una vez; novedades, totales y avisos vistos esperan unos segundos. El aviso nuevo se lee del propio cambio, sin preguntar.
- Una herramienta nueva con tarjeta en el inicio va en `inicio_todo` y en `carga.js`, no con su propia petición.
- "Última vez" se apunta como mucho cada 10 minutos: cada apunte avisa a todos los móviles abiertos.

### Que se note cuándo está cargando (1.51.2)

- **Quién sabe qué hay en marcha:** `core/actividad.js`. Todas las peticiones pasan por `nube.js` (y las subidas por `imagenes.js`) y se apuntan ahí con un tipo: `lee`, `hace`, `refresca` o `callada`. Una función SQL nueva cuenta como `hace` si no acaba en `_ver`, `_lista`, `_mias`…; **si su efecto se ve al momento o se manda sola, hay que añadirla a `CALLADAS`** (ahí están los +1, los votos y las salas).
- **Quién lo enseña:** `core/rueda.js`, sin tocar nada en cada herramienta.
  - Lo pulsado lleva la clase `pulsado` al instante. La petición que sale de un toque es de ese botón: hasta que acaba no se puede volver a pulsar y, a las 3 décimas, sale la rueda dentro. Sobrevive a un repintado (reconoce el botón por sus `data-*`) y, si hubo que confirmar en una hoja, va al botón que la abrió.
  - Lo que se pone al día por detrás: rueda pequeña arriba.
  - A los 8 s, aviso con Reintentar, que corta lo que se estaba leyendo y lo pide otra vez. **Lo que cambia algo no se corta ni se reintenta**, porque podría hacerse dos veces: solo se dice que tarda y, si falla, el botón vuelve.
- **Si aún no hay nada que enseñar:** `esperar()` de `core/espera.js` (rueda en el centro) o `ruedita()` (un dato dentro de una frase). Nunca un texto «Cargando…» ni un «no hay nada» sin saberlo.
- **Color:** `rueda` en `manifiesto.js` (o en `tema.aplicar`), que acaba en `--gira`.
- **Salas:** lo mío que aún no ha llegado gira (en el botón o arriba); el texto «Esperando a…» no lleva rueda.

**Nombres de clase (1.53.1).** Lo que `base.css` aplica suelto llega a todas las herramientas. La rueda usaba `girando`, `ancho` y `pulsado`, y `girando` es también la clase de la carta al girar: de 1.51.2 a 1.53.0 desaparecía. Ahora son `con-rueda`, `rueda-ancha` y `rueda-pulsa`. Pasaba lo mismo con `quien` (ahora `quien-ve`), que desde el 22-12 descolocaba las tarjetas de Cápsulas y el perfil de Piques. `tests/clases.test.mjs` falla si vuelve a haber una clase con regla en los dos sitios.

### Si la base se atasca (1.51.1)

- **Regla (1.54.0): un cambio de uno no puede hacer que todos bajen todo.** El 27-12 por la noche, 10 personas en una tier list de 53 elementos atascaron la base cuatro minutos: cada cambio hacía que cada móvil pidiera la plantilla entera (91 KB y 0,3 s de base) y las coincidencias (0,1 s). `escuchar` avisa ahora como mucho una vez cada 2,5-3 s por canal (`cada`), sin perder el último cambio.

- **`core/calma.js`**: cada racha de fallos (sin respuesta, 5xx o 429) alarga la espera, el doble cada vez hasta 1 minuto, y siempre con una parte al azar para que no vuelvan todos a la vez. Solo frena lo que la app pide por su cuenta (canales, repasos, puntos, salas, cola de +1, renovación de la sesión); lo que alguien toca se manda siempre.
- La librería de Supabase repetía por su cuenta cada lectura fallida a los 1, 2 y 4 s: apagado (`db.retry` en `nube.js`).
- Si falla la petición del inicio, no la pide nadie más: lo demás arranca con lo guardado y se repite sola (`carga.js`, `entrar()` en `app.js`). Antes no se repetía, y los avisos y los +1 pendientes no arrancaban hasta reabrir.
- En desarrollo, `/atasco?ms=60000` o `/atasco?estado=503` en `nube-falsa.mjs` atascan la base; `/atasco` la arregla y devuelve lo pedido. Prueba: `tests/calma.test.mjs`.
- **Consultas**: las funciones de permisos (`contadores_mios`, `porras_mias`) se miran una vez por consulta, con `(select …)`. Las funciones largas que se llaman mucho, en `plpgsql`: en `sql` se planean enteras cada vez.

### Lanzador del inicio

**Todas las herramientas y los accesos directos se ven siempre, en móvil y PC.** No hay botón "Todas" ni "Más": si no caben, se baja. Decisión del grupo (25-12-2026): no volver a agruparlas ni a esconderlas, aunque se añadan más. Solo se pueden ocultar los accesos directos; las herramientas propias, no. Un acceso oculto conserva su sitio en el orden.

«contadores», «cartas» y «encuestas» son a la vez nombre de herramienta y de tarjeta del inicio. De 1.50.1 a 1.51.2, apagar la tarjeta quitaba también el icono; desde 1.51.3, `lista()` solo mira `ocultos` en lo que tiene `url`. Lo vigila `tests/inicio.test.mjs`.

### Novedades (punto rojo)

- `visitas` guarda la última entrada en cada herramienta y `novedades_de(herramienta)` decide qué es nuevo (`novedades_mias()` las junta todas). Al entrar se marca la visita; dentro, cada cosa nueva lleva "Nuevo".
- Nunca cuenta lo propio, lo que no puedes ver ni nada que destripe. Azar no tiene, y las pistas no cuentan.

### Moderación y castigos

- Todo pasa por `mod_*`, que comprueba admin en el servidor y apunta en `mod_registro`.
- Un castigo impide **crear** en una herramienta o en todas hasta una fecha (disparador `castigo_frena`; en Cartas, `castigo_mirar` dentro de sus funciones). Mirar, votar o sumar en un contador sigue permitido; lo que se frena en las sumas es el texto y la foto.
- "Borrar todo lo de una persona" pide escribir su nombre; las sumas de contadores se conservan sin texto ni foto.

### Contadores

- **Competiciones**: cada uno suma solo a sí mismo; −1 quita su último +1. La noche va por defecto de 18:00 a 08:00.
- **Directo (1.49.0)**: cada cambio manda un aviso vacío al tema `marcadores`, dos por segundo como mucho entre todos (`contadores_difunde`, trigger diferido: sale al guardar). Cada móvil espera entre 0,8 y 1,6 s y lo pide todo con `contadores_todo()`. Las tablas siguen en `supabase_realtime` por los móviles con una versión anterior; más adelante se pueden quitar.
- **Permisos**: las políticas de entradas, miembros y participantes usan `(select contadores_mios())`, que se calcula una vez por consulta. No volver a poner `contador_ve(contador_id)` en ellas: se evalúa fila por fila y atasca la base con 15 móviles.
- **Nochevieja**: la noche lleva la fecha en que empieza, así que la del 31 al 1 es una sola. Ensayo con el reloj adelantado en `tests/nochevieja.test.mjs`.
- **Anotar tarde** (`contador_anotar_tarde`): cerrada la noche, se puede anotar lo olvidado durante `margen_horas` (24 por defecto, 0 es sin margen, máximo 720). De una en una, solo para uno mismo y con una hora dentro de esa noche. Cuenta para esa noche y para el histórico, queda marcada (`tarde`, y `anotado_en` con el momento real) y no manda avisos. Solo la borra quien la anotó. Qué noches siguen abiertas lo dice `competicion_tardias`.
- **Noches anteriores** (`competiciones_estado`, `ganadores`): todos los empatados, y "provisional" mientras dura el margen. Sin anotaciones no hay línea.
- **Foto rápida** (`contadores/foto.js`): deslizar un tercio, +1; más del 58 %, +1 y cámara. El +1 no depende de la foto. En la web la cámara se abre dentro del mismo gesto, sin esperas en medio: si se mete un `await` antes, el iPhone la bloquea. Por si acaso, queda el botón "Hacer foto". `foto_siempre` es del contador; quien no la quiera, `usuarios.contadores_sin_foto`.
- **Aspecto**: `tema_intensidad` (0 a 100; 50 es la de serie) y `tema_detalles` (hielos, portería y bocadillos). Con `color_auto`, el color del texto lo calcula la app y se guarda ya resuelto en `color_numero`, así que los widgets no se enteran.
- **+1 sin cobertura** (`contadores/cola.js`): cada +1 mío se guarda antes en el móvil (IndexedDB `omni-cola`) con un id propio y la hora en que se pulsó, y se manda con `contador_sumar(c, id, hace, nota)`. Se reintenta al abrir, al volver a primer plano, al recuperar la red y cada cierto tiempo. Con la app cerrada solo se manda en Android (desde la 1.45.0).
  - `hace` son los milisegundos desde que se pulsó, no una fecha: así no importa que el reloj del móvil vaya mal. El servidor la coloca en su sitio (`entradas_antes` reordena los números) y en la noche que toque, sin "anotado tarde".
  - Repetir un envío con el mismo id no duplica nada.
  - Más de 48 horas: error `PU048`. La app avisa y, si el margen de esa noche sigue abierto, ofrece anotarlo a mano.
  - La foto se manda después del +1; si falla, el +1 se queda.
  - Un +1 que llega tarde puede cambiar un ganador que ya era definitivo.
  - **Widgets** (`Cola.java`): el mismo contrato. El +1 no se manda hasta que pasan los 5 segundos de "Deshacer". En Android la app le pasa además sus pendientes (`Widgets.pendientes`), que se mandan aunque esté cerrada; los que caducan en un widget los recoge la app al abrirse.

### Bingo

- Cada jugador tiene sus propias posiciones en `bingo_partidas.frases` (`cartones[usuario]` dice cuáles) y solo escribe y marca esas.
- Se escribe con `bingo_escribir` hasta la primera marca propia; ahí el cartón se cierra. Para marcar tiene que estar entero. Máximo 40 letras por casilla y sin repetir dentro del cartón.
- El bote es solo inspiración ("Dame una idea") y puede estar vacío. Lo llena cualquiera; se corrige en Moderación > Bingo.

### Juegos con sala (1.46.0, directo nuevo en 1.47.0)

Los cinco nuevos comparten todo menos sus rondas. "¿Quién es más probable que…?" conserva sus pantallas (`sala.js`), pero usa la misma conexión. Máximo: 15 en todos (`juegos_maximo`).

- **Servidor** (`20270126100000`, rehecho en `20270127100000_juegos_ligeros.sql`): `juegos_sala_abrir`, `juegos_sala_jugar(s, accion, d, r)` para todo lo que se hace (contesta ya con el estado nuevo) y `juegos_sala_mio(s, va, m)` para ponerse al día. La fila de la sala la ve toda la sala: **lo secreto (punto, palabras, papel, votos, autores) nunca va en ella** hasta que toca revelarlo.
- **Directo**: `juegos_salas` ya **no** está en `supabase_realtime`. Un trigger diferido manda un solo aviso por operación con `realtime.send` a `sala:<id>` (canal privado; `juegos_oye` decide quién escucha) con la sala entera, así que nadie tiene que volver a preguntar. Si solo cambia quién está listo, dos por segundo como mucho; quien se queda sin avisar llama luego a `juegos_sala_avisar`. El tema `salas` avisa a la portada.
- **`conexion.js`** es el único sitio que habla con la sala: enseña lo mío al momento, reintenta si falla la red, descarta versiones viejas y se pone al día al volver a la app, al recuperar la red o al reconectar.
- **Presencia**: latido cada 12 s en directo, 4 s sin él. Sin señal 30 s, "Sin conexión". Si se cae quien lleva la sala, a los 60 s pasa a otra persona; si sale, en el acto. **Cierre**: al salir el último, a los 10 min sin nadie o a los 30 sin empezar (cron `juegos-salas`, cada 2 min).
- **Portada**: `juegos_salas_abiertas()` enseña todas las salas a todo el grupo y entra quien quiera; la invitación es solo un aviso.
- **Sintonía**: fase `escribiendo` con todos a la vez (`juegos_diales` reparte; los diales de cada uno, en `juegos_secretos` ronda 0) y luego una ronda por pista. "Empezar sin X" es la acción `sinpista`.
- **Lo secreto en pantalla**: `tapado()`/`destapar()` en `mesa.js`; cada juego exporta `secreto(P, que)`. Mientras se mantiene pulsado no se repinta.
- **Datos de cada partida**: `juegos_partidas` y `juegos_partidas_gente` (90 días). Se ven en el panel de admin, "Partidas de Juegos".
- **¿Quién soy?**: `lote.js` guarda un lote en el móvil y saca de ahí, también sin red; `juegos_lote` reparte lotes distintos (`juegos_repartos`; primero, las que no tiene ningún otro móvil) y apunta las usadas al reponer. Al abrir Juegos se quitan del lote las que se han borrado o apartado del bote.
- **El contenido se prepara al empezar (1.50.0)**: `juegos_mazo` elige las entradas de todas las rondas (100 en "¿Quién es más probable…?", que no tiene fin) y las deja en `juegos_secretos`, ronda 0, que nadie puede leer. `juegos_del_mazo` saca la de cada ronda y entonces cuenta como usada; si la han apartado, busca otra. Sintonía y Ranking ya lo hacían y Telepatía no usa bote. El impostor de cada ronda se sortea al llegar, entre los que están. Prueba: `tests/movil.test.mjs`.
- **Volver**: quien sale o es apartado conserva su sitio y sus puntos. Si la ronda ya ha avanzado, entra en la siguiente.
- **Cliente** (`web/js/tools/juegos/`): `partida.js` (entrada, sala y ciclo), `mesa.js` (piezas comunes), un archivo por juego con `ronda`, `pintar`, `pulsar` y `alPintar`, `unmovil.js`, `contenido.js` (botes nuevos), `nuevos.js` (nombres, reglas, colores, iconos) y `mesas.css`.
- **Botes nuevos**: `diales`, `temas`, `contesta` e `impostor`; lo que no es el texto va en `juegos_entradas.extra`. El contenido inicial se cargó una vez, sin autor (`20270126110000`, y 35 diales más en `20270127110000`). No volver a cargarlo. El Excel traía 7 diales, 20 temas, 80 palabras de El impostor y 60 preguntas de Contesta por otro, y se cargó entero: Sintonía tenía 7 porque el Excel traía 7. El segundo Excel (25-12-2026, `20270205100000`) traía 65 diales y 60 preguntas de «¿Quién es más probable que…?»: entraron los 51 diales que no estaban y las 60 preguntas (4 en tono picante y el resto en suave; sin «que» delante ni interrogación, porque la frase la pone el juego).
- **Reparto de los botes (1.49.0)**: sale siempre lo que lleva más tiempo sin salir (`order by ultima_vez nulls first, random()`), para todo el grupo y aunque se abra otra sala. Nunca se repite dentro de una partida; si el bote no da para una entera, `juegos_alcanza` lo dice antes de empezar. La columna `juegos_salas.usadas` no la puede leer nadie desde la app: delataba la palabra en juego.
- **"No mola"** (`juegos_no_mola`, `nomola.js`): con dos personas distintas, o con un admin solo, la entrada queda apartada (`apartada_en`) y deja de salir. Pulsar otra vez lo retira. El admin las recupera o las borra en la pantalla de cada bote.
- **Telepatía** no usa bote. Los récords van por número de personas (`juegos_records`).
- **Un solo móvil**: todo pasa en el teléfono. Como no se sabe quién señaló a quién, si pillan al impostor suma +1 el resto.

### La caza (1.51.0)

Diseño: `design/putedex-la-caza.html`. Usa las salas de Juegos, pero con pantalla propia: `caza.js` (pantallas y partida), `caza-mapa.js` (mapa), `caza-geo.js` (GPS) y `caza.css`. Servidor: `20270203100000_la_caza.sql`, casi todo en el esquema `caza`, que nadie puede leer.

- **Qué recibe cada uno.** La fila de la sala (la que va por Realtime) no lleva coordenadas ni código. El círculo, el punto a la vista y el código llegan por `juegos_sala_mio`, a cada uno lo suyo. La posición de los cazadores no sale de su móvil.
- **Círculo.** `caza.radios` reparte lo que encoge para acabar en 40 m; `caza.sortea` da un salto de longitud fija en una dirección al azar, con el peso justo para que no se deduzca nada de cómo se mueve. Medido con miles de partidas: saber hacia dónde va el círculo acierta la dirección del escondido entre el 41 y el 73 % de las veces (50 % es no saber nada). Con solo dos cierres subía al 68-90 %: por eso "a medida" pide cuatro como mínimo (1.51.1, en el servidor y en la app).
- **Reloj.** `caza_tic` en `pg_cron` cada 5 s, solo mientras hay partidas (se programa y se quita sola); además, cualquier petición pone la partida al día. Un minuto antes avisa al escondido (`juegos-caza`, caduca al minuto en OneSignal), 10 s antes sale el círculo nuevo y cada móvil lo cierra con la hora del servidor.
- **GPS.** Fuera del círculo hacen falta varias lecturas seguidas y se descuenta el error de cada una. El escondido manda cada 5 s cerca del borde y cada 10 s si no. En segundo plano no se lee nada: ni Android ni iPhone tienen ese permiso, a propósito.
- **Puntos.** Encontrarlo, `250 - 190·k/n` según los cierres pasados; el escondido, 5 por minuto o 300 si escapa.
- **Borrado.** Al cerrar la sala o a las dos horas (`caza.caduca`). El esquema `caza` no entra en las copias y el servidor no registra los datos de las consultas.
- **Mapa.** MapLibre 6 (en `web/vendor/`, se rebaja con esbuild en `vendor.mjs`) con teselas de OpenFreeMap: gratis, sin cuenta ni clave. Condiciones: atribución a la vista (se recoge en una "i" a los 5 s), 4 descargas a la vez y pocas teselas. Pedir el mapa le dice a OpenFreeMap qué zona se mira, no quién se esconde. Los círculos y puntos van en una capa propia encima, así que se ven aunque no carguen las calles.
- **Pruebas.** `tests/caza.test.mjs`. En `nube-falsa.mjs`, `/pasan?s=<sala>&seg=<segundos>` adelanta el reloj de una partida.
- **Distinto del diseño**: los puntos por encontrarlo bajan en vez de subir; el mapa tiene mucho más contraste; en iPhone y web la cámara necesita un toque (el sistema no deja abrirla sola); la salida y la zona se colocan en una pantalla propia; "Salir" y "Parar" están siempre arriba.

### Coincidencias de Tier lists (1.52.0)

- **Dónde:** pestaña de cada tier list (`ver.js`) y, en el móvil, `#/tierlists/<id>/coincidencias/<persona>[/todo]`. En el PC, la lista y la comparación van juntas. Diseño: `design/putedex-afinidad.html`. Usa los colores claros u oscuros de la herramienta; solo la imagen para compartir es siempre oscura.
- **Quién lo ve:** quien ha enviado su versión y ya puede ver las de los demás (`tier_ve_resto` y `tier_enviada`). Si no, el servidor devuelve null.
- **Cálculo:** `tier_coincidencias(p)`, en una sola consulta para toda la gente. Lleva la fórmula en su cabecera. Va con `enable_nestloop = off`: sin eso, 15 personas y 200 elementos tardaban 12 s; así, 0,2 s. Redondea a entero, y si no son idénticos nunca pasa de 99.
- **«Contra todo el grupo»** pide tres cosas: el mismo nivel los dos, nivel y medio o más de distancia a la media de los demás, y que el nivel mediano de los demás no sea justo el suyo. Con menos de 3 personas más que hayan puesto ese elemento, no se habla del grupo.
- **Frases:** tabla `tier_frases`, por tramos (0, 15, 35, 50, 65, 80 y 100). Se editan en Admin > Tier lists > Frases de Coincidencias. A cada pareja le toca una por huella (`tier_frase`), la misma para los dos; añadir o quitar otras casi nunca se la cambia.
- **Copia en el móvil:** `coinciden-<plantilla>`. Solo se pide con la pestaña abierta (`seguirCoinciden`) y, mientras se mueven los votos, cada 20 s como mucho.
- **Compartir** (`core/compartir.js`, sirve para cualquier imagen): en Android, `CompartirPlugin.java`, porque el WebView no tiene `navigator.share`; en el iPhone, `navigator.share`; en el PC, descarga. La imagen se dibuja en un lienzo (`coincidir-imagen.js`) al abrir la comparación, porque el iPhone solo deja compartir justo después de tocar.
- Pruebas: `tests/coincidencias.test.mjs` (compara con la misma cuenta hecha aparte).

### Tier lists con todos a la vez (1.54.0)

- **`tier_ver(p)`** es la plantilla que baja al móvil (copia `tier-<id>`). Los permisos se miran una vez y no lleva medias: `conGrupo` en `datos.js` las calcula igual que `tier_grupo`. `tier_detalle` queda para las versiones anteriores.
- **Lo que hago yo** se pone encima de lo del servidor (`cambiar` en `datos.js`) hasta que llega una respuesta pedida después de guardarse. No se vuelve a pedir nada.
- **Avisos:** canales privados `tier:<id>` y `tierlists` (`tier_avisa`, uno por segundo y plantilla como mucho). Ya no se escribe en `tier_plantillas` al votar, comentar, añadir ni quitar.
- **Bloqueos:** votar solo espera a los votos de esa misma persona y escribe solo los que cambian. Añadir y quitar esperan entre sí, por plantilla (`tier_turno`).
- **Añadir:** cada elemento lleva una `clave` puesta por el móvil, que será su id: repetir la petición no lo duplica.
- **Papelera:** un disparador guarda en `tier_papelera` cada elemento quitado, con sus votos y sus comentarios, se quite por donde se quite. "Deshacer" sale 8 s y vale 2 minutos para quien lo quitó. El admin lo recupera durante 7 días en Admin > Tier lists > Elementos quitados. Se vacía sola cada noche (cron `tier-papelera`). Si se borra la tier list entera, no se guarda nada.
- Pruebas: `tests/trozos.test.mjs`, con el código de la app contra la base en memoria.

### Otras

- **Cuentas**: céntimos enteros. El céntimo que sobra se reparte de forma fija, para que siempre salga igual. Solo lo ven los miembros.
- **Botes** (Juegos): avisan de repetidas y parecidas. Lo que acaba de salir va "al fondo" y recupera su peso en 21 días. Cada uno ve lo suyo y el total. El de Bingo es distinto: son ideas y las ve todo el grupo.
- **Tier lists**: la del grupo es la media de puntos. Cada plantilla decide cuándo se ven las versiones ajenas (al votar, al cerrar o siempre) y si otros pueden añadir elementos.
- **Dados y moneda**: el resultado debe ser justo. La moneda se decide con `crypto` antes de animar; los dados, por la física. Si tocas la física, pasa `scripts/equidad.mjs`.

---

## 6. Convenciones

**Producto**

- Interfaz en español y **sin emojis**.
- **Cada herramienta tiene su estilo propio**; los temas de la base no las tocan. Cuando hay maqueta en `design/`, se sigue.
- **Ningún contenido ni ajuste en el código**: todo se crea y se edita desde la app o el admin.
- Volver, siempre arriba a la izquierda (`core/volver.js`). No hay barra de navegación.

**Rendimiento**

- Animaciones solo en lo visible, con `transform` y `opacity`, y respetando "reducir movimiento".
- **Nada en segundo plano**: ni Realtime, ni temporizadores, ni sensores (`core/vida.js`).
- Pintar desde caché y actualizar después. No redibujar listas enteras.

**Pruebas y datos**

- Cuentas de prueba: solo **"BOT-N"** (BOT-1, BOT-2…; nunca "prueba"), **borradas siempre** al acabar. Nada de nombres de personas. También en `tests/` y `nube-falsa.mjs` (se entra como BOT-1, BOT-2…, código 2580).
- Contra la base real, mejor `begin … rollback`. No dejar contenido de prueba. No cambiar los ajustes de avisos del usuario.
- El usuario juega: **no enseñarle nombres de cartas ni palabras de pistas** en las respuestas.
- Los cambios pequeños se suben sin pruebas.

**Forma de trabajar con el usuario**

- Claude lo hace todo: migraciones, despliegues y CI. El usuario no copia SQL ni código en paneles.
- Lo que solo pueda hacer el usuario se pide al principio, todo junto y paso a paso.
- Contraseñas y códigos los pone el usuario. Avisar antes de aceptar condiciones de un servicio.
- Usa Opera, no Chrome. Para webs con sesión, el navegador integrado de la app de Claude. No conecta el móvil por USB: las notificaciones se prueban mandando avisos reales y contando qué llega.
- Sin trucos para saltarse protecciones de otras webs: si no se puede, plan B.

**Antes de cada commit:** buscar en lo añadido correos, claves, rutas locales y la clave del grupo, y comprobar que no entran `firma/` ni `design/`.

**Desarrollo**

```bash
npm install
node tests/nube-falsa.mjs      # http://localhost:5179, base en memoria con datos de muestra
ls tests/*.test.mjs | xargs -P 4 -I{} node {}
```

En `design/lab/` (solo en el PC, no en el repo) quedan los guiones usados en este chat: `imp3.mjs` busca imports rotos o sin usar, y `lab.mjs` abre Chrome sin ventana contra `nube-falsa.mjs` y ejecuta `lab-<nombre>.mjs` (capturas e interacción). Son de usar y tirar: algunos ya no encajan con la app actual.

---

## 7. Estado

### 7.1 Últimas versiones

| Versión | Qué trajo | Tipo |
|---|---|---|
| 1.51.1 | Inicio más ligero en la base, esperas crecientes si se atasca, temporadas pasadas en Porras y mínimo de cuatro cierres en La caza | Caliente |
| 1.51.2 | La misma rueda de carga en toda la app, botones que no se repiten y aviso a los 8 segundos | Caliente |
| 1.51.3 | Apagar una tarjeta del inicio ya no quita el icono de su herramienta | Caliente |
| 1.51.4 | 51 diales más en Sintonía y 60 preguntas en «¿Quién es más probable que…?» | Caliente |
| 1.52.0 | Coincidencias en Tier lists, con imagen para compartir | **APK** |
| 1.53.0 | Ocho iconos especiales para la app, y elegir icono también en iPhone | **APK** |
| 1.53.1 | Las cartas vuelven a verse mientras giran; tarjetas de Cápsulas y perfil de Piques, en su sitio | Caliente |
| 1.54.0 | Solo viaja lo que cambia, en todas las herramientas; quitar elementos de una tier list con aviso, deshacer y recuperación en el admin | Caliente |
| 1.51.0 | La caza: escondite por la ciudad con mapa real y ubicación. Encuestas en el widget de Accesos | **APK** |
| 1.50.1 | Inicio: fuera el botón "Todas", todo a la vista, y los accesos directos se pueden ocultar | Caliente |
| 1.50.0 | Inicio en una petición, copias en el móvil que solo bajan si cambian, app sin conexión, contenido de las salas preparado al empezar, entrada a las salas más ligera, temporada de las porras por la fecha de cierre y avisos de campo vacío | Caliente |
| 1.49.0 | Juegos: lo usado al fondo del bote, "No mola" y "Añadir una". Contadores preparados para sumar todos a la vez. Arreglos de la revisión general | Caliente |
| 1.48.0 | Encuestas, con su tarjeta en el inicio, dos avisos y moderación | Caliente |
| 1.47.0 | Juegos: directo más ligero, 15 personas, salas a la vista que se cierran solas, pistas de Sintonía al principio, lo secreto tapado, ¿Quién soy? al instante y datos de cada partida | Caliente |
| 1.46.1 | Letras del diseño en Sintonía y Contesta por otro | Caliente |
| 1.46.0 | Cinco juegos nuevos con sala, portada de Juegos nueva y copias semanales | Caliente |
| 1.45.1 | Copias de seguridad (la app no cambia) | Caliente |
| 1.45.0 | Cuatro widgets de Android, cartas favoritas y +1 pendientes que salen con la app cerrada | **APK** |
| 1.44.0 | Misma regla de quién ve cada cosa en todas las herramientas; +1 sin cobertura | Caliente |
| 1.43.0 | Un tema por modo; Contadores: anotar tarde, noches anteriores, foto rápida, intensidad, detalles y colores; Bingo con cartón propio | Caliente |
| 1.42.2 | Modo rápido de Cartas: flujo de teclado con los chips | Caliente |
| 1.42.1 | Modo rápido de Cartas: editar claves y variantes, reordenar, necesarias, avisos por borrador, foto por fila | Caliente |
| 1.42.0 | Temas de la base, acento y fondo propio | Caliente |
| 1.41.0 | Novedades (punto rojo) y Moderación con castigos | Caliente |
| 1.40.0 a 1.40.2 | Notificaciones push y mudanza a putedex.github.io | **APK** (1.40.0) |

Base de datos al día: 67 migraciones, la última `20270207100000_solo_lo_que_cambia`. **No hay código a medio escribir ni cambios sin publicar.**

### 7.2 A medias: publicado, pero sin comprobar

1. **Teclado del modo rápido de Cartas (1.42.2).** Solo se revisaron sintaxis e imports. Probar en el PC: escribir variantes con Enter, pasar de clave, Retroceso en un campo vacío y volver a la primera variante sin tocar el ratón. Código: `teclaVariante` y `enfocar` en `web/js/tools/cartas/rapido.js`.
2. **Avisos mezclados al importar CSV (arreglado en 1.42.1).** No se llegó a reproducir igual que lo veía el usuario; la causa más probable era que al comparar nombres de foto se perdían los números. Los borradores importados antes pueden conservar avisos viejos: hay que importarlos de nuevo.
3. **Tema "Tu foto" (1.42.0).** Falta subir una foto real a Cloudinary desde esa pantalla. Los demás temas se revisaron en capturas.
4. **Notificaciones en iPhone.** Nunca se han probado activación ni llegada. Hay que instalar la web desde la dirección nueva y activar en Perfil > Notificaciones.
5. **Siete tipos de aviso sin prueba real**, porque el usuario los tenía apagados: carta descubierta, carta comunitaria, pistas, porra que cierra, resultado pendiente, adelantamiento en competición y duelo de Piques.
6. **En un móvil Android real:** pantalla encendida en Bingo, abrir accesos directos, cámara en "Añadir elemento" y tacto al agitar los dados.
7. **En un iPhone real:** el arreglo de elegir una foto a la primera, y si el gesto largo de Contadores abre la cámara o hay que tocar "Hacer foto".
8. **Importar de TierMaker.** La lectura directa no trae las imágenes (su web las bloquea) y no se va a esquivar. El **plan B** es descargarlas con una extensión y soltar la carpeta o el .zip en el modo rápido. No se ha probado con un .zip real de una de esas extensiones. Se propuso añadir a la ayuda "Guardar página como" (Ctrl+S) y quedó sin respuesta.
9. **Nombres por IA.** Falta la clave de Gemini, así que no se ven. Rekognition no se ha probado con Amazon.
10. **Contadores (1.43.0).** La subida real de la foto del gesto, y la fluidez de la intensidad al máximo en un móvil modesto. Lo demás se vio en capturas; anotar tarde, ganadores y Bingo sin bote, contra la base real.
11. **+1 sin cobertura (1.44.0).** Probado en navegador cortando la red, y el servidor contra la base real. Falta un móvil de verdad en modo avión, sobre todo la foto y cerrar la app del todo.
12. **Widgets (1.45.0).** Aspecto revisado en capturas; +1, deshacer y sin conexión, en el emulador con BOT-1 contra la base en memoria; las funciones nuevas, contra la base real con `rollback`. Nunca se han visto en una pantalla de inicio de verdad: falta colocarlos, estirarlos, volver a su configuración, el carrusel en Android 11 o anterior, el aviso silencioso y que los colocados antes sigan con su contador.
13. **Juegos (1.47.0).** Jugadas de verdad el 24-12 con 11 personas: la base se atascó unos 3 minutos al cambiar de juego (diagnóstico en `design/diagnostico-2026-12-24/`, solo en local). La versión nueva se probó contra la base real con 15 BOT-N a la vez, cuatro con mala red: 0,07 s de respuesta típica y ningún fallo, aunque una de las cuatro partidas tardó 17 s en arrancar y no se pudo repetir. Falta verla en móviles de verdad: mirar el panel de admin tras la próxima partida.
14. **Encuestas (1.48.0).** Probada contra la base real con 15 BOT-N (70 votos cruzados, mala red, tapadas, anónima, quitar a alguien, desempate) y en capturas. Falta verla en móviles de verdad: fluidez al pegar la cara, y la cámara al poner fotos. Su baldosa del widget de Accesos va en el APK de la 1.51.0.

15. **Contadores con todos a la vez (1.49.0).** Contra la base real, 15 BOT-N y 180 +1 en 14 s: ningún fallo y todos acaban viendo lo mismo; cada suma tarda de 0,5 a 3 s en guardarse, aunque en el móvil se ve al momento. Antes del arreglo la misma prueba atascaba la base. En PGlite hay una sola conexión, así que el choque de verdad solo se ve en la base real. Los widgets se probaron por sus funciones, no en un móvil.
16. **"No mola" (1.49.0).** Visto en capturas y con pruebas; falta una partida real.
17. **Inicio ligero (1.50.0).** Medido el 25-12-2026 de madrugada con 15 cuentas BOT a la vez contra la base real:

    | | Antes (1.49.0) | Ahora (1.50.0) |
    |---|---|---|
    | Abrir por el inicio | 17 peticiones por móvil, 7-10 s hasta estar lista | 1 (2 la primera vez de cada persona), de 4 a 11 s |
    | Volver al inicio tras una partida | 12 por móvil, 5,4-9 s | 1 por móvil, 57-80 ms cuando la base va bien y 11 s cuando se atasca |
    | Entrar en la segunda o tercera partida | 3,8-11,6 s | 0,2-0,8 s cuando va bien y 7 s atascada |

    **El arranque de 17 segundos no está demostrado como resuelto.** La carga ha bajado mucho, pero la base gratuita se atasca a ratos aunque se le pida poco: en las dos últimas pasadas `inicio_todo` contestó en 0,9 s y una consulta de 3 ms tardó 9 s en volver. Con cuentas nuevas sale además una petición a `avisos_ajustes` que en la vida real se hace una vez por persona. Falta verlo con móviles de verdad.

    **1.51.1, medido de día con una sola cuenta:** `inicio_todo` pasa de 35 a 16,5 ms en la base, con el mismo resultado en las 12 cuentas. Más de la mitad se iba en buscar la última noche de una competición fuera de su horario, de 5 en 5 minutos. Con la sesión ya iniciada, una persona tiene lo guardado en 0,04 s y lo nuevo en 0,16 s; con la base sin contestar, lo guardado sale igual en 0,08-0,14 s. Tras unos minutos de reposo la primera petición tarda 0,5-0,6 s en vez de 0,1-0,2. 

    **Con la sesión iniciada y lo guardado en el móvil** (25-12-2026 a las 13:40, base real, 1.51.1, todos a la vez tras 2,5 min de reposo, una pasada, el peor de cada grupo):

    | Personas | Lo guardado se ve | Datos nuevos | Fallos |
    |---|---|---|---|
    | 5 | 0,12 s | 1,1 s | 0 |
    | 10 | 0,22 s | 1,4 s | 0 |
    | 15 | 0,31 s | 1,8 s | 0 |

    No se repitió la versión anterior en las mismas condiciones, así que no se sabe cuánto de la mejora es del código y cuánto de medir con la sesión iniciada. Tampoco se midió volver de una partida.

18. **La caza (1.51.0).** Contra la base real, con BOT-N y posiciones falsas por Gijón: encontrado, escapado, fuera del círculo, una lectura mala, cierres sin confirmar, sin conexión y salida del escondido. En 104 consultas de cazadores no llegó la posición ni una vez cuando no tocaba. El cierre se vio a 10 ms de su hora y la salida del círculo en 0,4 s. **Nunca se ha jugado en la calle**: faltan el GPS de verdad entre edificios, la batería, el aviso con el móvil bloqueado, la cámara al tocar el aviso y el permiso en iPhone.

19. **Coincidencias (1.52.0).** Probada con datos inventados, en capturas y contra la base real sin guardar nada. Sin probar en móviles de verdad: el menú de compartir de Android (plugin nuevo, solo compilado) y el del iPhone.

20. **Iconos especiales (1.53.0).** Probados en un emulador de Android TV 16: actualizar conserva el icono, y en 10 cambios seguidos hubo siempre uno solo, con el arranque y los widgets abriendo bien. Sin probar en móviles de verdad: qué hace cada lanzador con el acceso de la pantalla de inicio, y que el iPhone coja el icono al volver a añadir la app.

21. **Tier lists con todos a la vez (1.54.0).** En local, con el código de la app, 15 BOT-N votando, añadiendo y quitando 3 minutos en una lista de 53 elementos: la base pasa de estar ocupada el 91 % del tiempo al 6 %, lo descargado de 189 MB a 5,3 MB, y la espera mediana de cada petición de 446 a 46 ms (la peor, de 2,5 a 0,09 s). Al final todos ven lo mismo que el servidor. En la base real, una plantilla cuesta 10 ms en vez de 288 y las coincidencias 16 en vez de 70, con el mismo resultado para las 14 cuentas; con 3 BOT-N los avisos en directo llegan. **Falta la carga de 15 en la base real**: había gente dentro.

### 7.3 Bugs y límites conocidos

- **Límites del plan gratuito** (medido el 24-12-2026): base de datos, 22 MB de 500; en directo, unos 20 mensajes por segundo de 100 con todos sumando, y 15 conexiones de 200. El límite que se nota es la potencia de la base, no los cupos: antes de añadir algo que pregunten todos a la vez, medirlo con 15 cuentas. **Dejarla descansar 5 minutos entre medidas**: encadenando pruebas (crear 15 cuentas, 15 inicios de sesión) se atasca sola y los números no valen.

- **Service worker:** en el navegador integrado de la app de Claude salió un error al registrarlo. Sin investigar; no se sabe si pasa en Opera o Safari.
- Los **widgets** enseñan el tema quieto: Android no deja animarlos.
- La **web tarda 6 u 8 horas** en publicarse si no se lanza el workflow a mano.
- **Maven 429** tumba a veces la compilación del APK: se repite y ya está.
- En el **iPhone** los +1 pendientes no se mandan con la app cerrada: salen al abrirla. Si el sistema borra los datos de la app antes, se pierden.

### 7.4 Pendiente del usuario (sin confirmar)

- **Guardar una copia de `firma/` fuera del PC.** Ahora lleva también `copias-privada.pem`: sin ella, las copias de seguridad no se pueden abrir.
- Encender la copia de las fotos en Cloudinary (ver "Copias de seguridad").
- Renovar el API Secret de Cloudinary por precaución. La app no lo usa, así que no se rompe nada.
- Poner la clave de Gemini, si quiere nombres automáticos.

---

## 8. Decisiones importantes y qué se descartó

| Decisión | Por qué |
|---|---|
| Sin framework ni compilación | Menos peso y dependencias; se sirve tal cual |
| Lógica en funciones SQL con RLS, no en el cliente | El código es público: las claves de cartas, apuestas y cápsulas no pueden depender de la app |
| Actualizador propio en vez de Capgo | Sin otro servicio ni cuenta; basta con las releases de GitHub |
| Web en una organización propia | En `mestrangis.github.io` compartía origen con la Shits League y chocaban OneSignal y los service workers |
| La organización recoge el código del repo público | GitHub bloqueaba las claves de despliegue en la organización nueva; así no hace falta ninguna |
| Sin feed de actividad | Filtraba descubrimientos de cartas y metía ruido; quedan las novedades |
| Sin barra de navegación inferior | Hubo una configurable; se quitó y se vuelve con el botón de arriba |
| Sin límite de búsquedas por hora en Cartas | Frustraba; limitan las palabras por búsqueda |
| Barra de calor por carta, no global | La global no decía a qué carta te acercabas y bajaba al escribir más |
| Pistas por persona y día | Fueron semanales y comunes; daban palabras de cartas que ya tenías |
| Número de carta calculado, no guardado | Al borrar quedaban huecos y los totales no cuadraban |
| Sin grupos de gente guardados | Se cambió por un selector de personas común |
| Sin ajuste de sensibilidad de los dados | Un solo comportamiento para todos, desde el laboratorio |
| Dibujos solo en tres temas de contador | Se quitaron todos y volvieron hielos, portería y bocadillos, con interruptor. El cigarro de Humo no vuelve |
| Bingo: cada uno escribe su cartón | Antes se repartían frases de un bote común y marcar tachaba en todos; no era la idea |
| Admin sin botones especiales en las herramientas | Se juntó todo en Moderación, con registro |
| Puntos rojos en vez de números | Menos ruido |
| Porras sin estilo boleto y Cuentas sin estilo papel | Rediseñadas: portadas de color, y blanco o negro limpio |
| Mantener pulsado en Contadores ordena, resta o anota | Un gesto para las tres cosas, según se arrastre o se suelte |
| No saltarse la protección de TierMaker | Decisión del usuario: plan B con descarga manual |
| Temas de la base sin afectar a las herramientas | Cada una conserva su identidad |
