// Notificaciones push de este dispositivo (OneSignal): en la app de Android, con el plugin nativo (Avisos.java); en la web
// y en el iPhone con la app instalada, con web push. Aqui solo se activa y se desactiva: lo que se manda y a quien lo
// decide siempre el servidor, que solo conoce los dispositivos que cada uno registra con su sesion.
import { html, crear } from './html.js';
import { sb, pedir, miId, mensaje } from './nube.js';
import { abrirCapa, aviso, nativa } from './ui.js';
import { icono } from './iconos.js';
import { enPrimerPlano } from './vida.js';

const cap = window.Capacitor, P = nativa && cap.isPluginAvailable?.('Avisos') ? cap.registerPlugin('Avisos') : null;
const esIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const plataforma = nativa ? 'android' : esIphone ? 'iphone' : 'web';
const RUTA = /^#\/[a-z0-9/-]*$/;

// Id de este dispositivo, si lo he activado yo aqui.
const clave = () => `push-${miId()}`;
const puesto = () => localStorage.getItem(clave());
// El id de la app de OneSignal viene con el inicio (core/carga.js) y se guarda, para no pedirlo en cada arranque.
let app = localStorage.getItem('push-app'), sabida = !!app, pidiendo = null;
export const saberApp = (a) => { app = a ?? null; sabida = true; if (app) localStorage.setItem('push-app', app); else localStorage.removeItem('push-app'); };
const pedirApp = async () => { if (!sabida) saberApp(await (pidiendo ??= pedir(sb.rpc('push_app')).finally(() => { pidiendo = null; }))); return app; };

// 'si', 'no' (se pueden activar), 'bloqueadas' (en el sistema o en el navegador), 'instalar' (iPhone sin la app en la
// pantalla de inicio), 'sin' (este navegador no puede) o 'cerrado' (el admin aun no lo ha configurado).
export async function estado() {
  if (!P && esIphone && !instalada) return 'instalar';
  if (!P && (nativa || !('PushManager' in window) || !('Notification' in window) || !('serviceWorker' in navigator))) return 'sin';
  if (!(await pedirApp())) return 'cerrado';
  const permiso = P ? (await P.estado()).permiso : { granted: 'si', denied: 'no' }[Notification.permission] ?? 'preguntar';
  return permiso === 'no' ? 'bloqueadas' : permiso === 'si' && puesto() ? 'si' : 'no';
}

// WEB ---------------------------------------------------------------------
let sdk = null;
function cargarSDK() {
  sdk ??= new Promise((ok, mal) => {
    const base = new URL('push/', document.baseURI).pathname; // su propio service worker, sin tocar el de la app
    (window.OneSignalDeferred ??= []).push(async (OS) => {
      try {
        await OS.init({ appId: app, serviceWorkerPath: `${base}OneSignalSDKWorker.js`.slice(1), serviceWorkerParam: { scope: base }, autoResubscribe: true,
          persistNotification: false, notificationClickHandlerMatch: 'origin', notificationClickHandlerAction: 'focus', welcomeNotification: { disable: true } });
        OS.Notifications.addEventListener('click', (e) => abrir(e.notification?.additionalData?.ruta)); // con el service worker de antes
        OS.Notifications.addEventListener('foregroundWillDisplay', (e) => {
          // Con la app delante: los que tienen origen ya salen en un cartel dentro, y lo que se esta viendo no se avisa.
          const d = e.notification?.additionalData ?? {};
          if (enPrimerPlano() && document.hasFocus() && (d.origen || d.ruta === location.hash)) e.preventDefault?.();
        });
        ok(OS);
      } catch (e) { mal(e); }
    });
    const s = document.createElement('script');
    s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    s.onerror = () => { s.remove(); mal(new Error('No se ha podido conectar con el servicio de notificaciones. Prueba otra vez.')); };
    document.head.append(s);
  });
  sdk.catch(() => { sdk = null; });
  return sdk;
}
async function altaWeb() {
  const OS = await cargarSDK(), s = OS.User.PushSubscription;
  await s.optIn();
  for (let i = 0; i < 100; i++) {
    if (s.id && s.token) return s.id;
    await new Promise((f) => setTimeout(f, 200));
  }
  throw new Error('No se ha podido conectar con el servicio de notificaciones. Prueba otra vez.');
}

// ALTA Y BAJA -----------------------------------------------------------------
async function alta() {
  const id = P ? (await P.activar({ app: await pedirApp() })).dispositivo : await altaWeb();
  await pedir(sb.rpc('push_registrar', { dispositivo: id, plataforma: P ? 'android' : 'web' }));
  localStorage.setItem(clave(), id);
}
// Tiene que llamarse desde un toque. Devuelve el estado en que queda.
export async function activar() {
  // El permiso, lo primero: el iPhone solo deja pedirlo mientras dura el toque.
  const si = P ? (await P.pedir()).permiso === 'si' : (await Notification.requestPermission()) === 'granted';
  if (si) { await pedirApp(); await alta(); }
  return estado();
}
export async function desactivar() {
  const id = puesto();
  if (id) await pedir(sb.rpc('push_olvidar', { dispositivo: id }));
  localStorage.removeItem(clave());
  if (P) await P.desactivar();
  else if (id) await cargarSDK().then((OS) => OS.User.PushSubscription.optOut()).catch(console.warn);
  return estado();
}
// Antes de cerrar la sesion: quien entre despues en este dispositivo no recibe lo mio.
export const alSalir = () => (puesto() ? Promise.race([desactivar().catch(console.warn), new Promise((f) => setTimeout(f, 4000))]) : null);
export const ajustesDelMovil = () => P?.ajustes();
export const quitar = (origen) => { P?.quitar({ origen }).catch(() => {}); };

// ARRANQUE --------------------------------------------------------------------
function abrir(ruta) {
  if (!miId() || !RUTA.test(ruta ?? '')) return;
  if (location.hash !== ruta) location.hash = ruta;
}
// Un aviso tocado con la app ya abierta en el navegador (push/OneSignalSDKWorker.js): se contesta y se va a su pantalla.
if (!P && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', ({ data, ports }) => {
    if (data?.putedex !== 'abrir' || Date.now() > data.caduca || !miId()) return;
    ports[0]?.postMessage(true);
    abrir(data.ruta);
  });
  navigator.serviceWorker.startMessages();
}
let arrancado = false;
export function arrancar() {
  if (arrancado) return;
  arrancado = true;
  if (P) {
    P.addListener('toque', ({ ruta }) => abrir(ruta));
    const decir = () => P.viendo({ ruta: location.hash }).catch(() => {});
    addEventListener('hashchange', decir);
    decir();
  }
  // El id puede cambiar (o el servidor haberlo dado de baja): se vuelve a registrar una vez por arranque.
  setTimeout(async () => { try { if ((await estado()) === 'si') await alta(); } catch (e) { console.warn(e); } }, 2500);
}

// LA PRIMERA VEZ ----------------------------------------------------------------
// Una sola vez por persona. En el iPhone sin instalar, en vez de pedir el permiso dice como instalarla; al abrirla ya
// instalada sale lo de activar.
let preguntado = false;
export async function presentar() {
  if (preguntado || !miId()) return;
  try {
    const e = await estado();
    if ((e !== 'no' && e !== 'instalar') || (e === 'instalar' && localStorage.getItem('push-instalar'))) return;
    const hecho = `push-presentado-${miId()}`;
    if (localStorage.getItem(hecho)) return;
    const [a] = await pedir(sb.from('avisos_ajustes').select('presentado'));
    if (a?.presentado) localStorage.setItem(hecho, '1');
    if (a?.presentado || preguntado || !/^(#\/?)?$/.test(location.hash) || document.querySelector('.velo, .tut')) return;
    preguntado = true;
    hoja(e);
  } catch (x) { console.warn(x); }
}
function hoja(e) {
  const instalar = e === 'instalar';
  const el = crear(html`<div class="velo"><div class="hoja push-hola" role="dialog" aria-modal="true" aria-labelledby="push-t">
    <span class="push-campana">${icono('campana', 30)}</span><h2 id="push-t">${instalar ? 'Notificaciones en tu iPhone' : '¿Te avisamos?'}</h2>
    <p>${instalar ? 'Para avisarte cuando te toque algo, primero hay que instalar la app en la pantalla de inicio. Es un momento.' : 'Solo cuando algo va contigo: una porra que cierra, un gasto, una carta que te regalan. Eliges cuáles en tu perfil.'}</p>
    ${instalar ? html`<button type="button" class="boton principal" data-instalar>Ver cómo se instala</button>` : html`<button type="button" class="boton principal" data-si>Activar</button>`}
    <button type="button" class="boton fantasma" data-no>Ahora no</button></div></div>`);
  const visto = () => sb.rpc('avisos_presentado').then(() => {}, () => {});
  const capa = abrirCapa(el);
  el.addEventListener('click', async (x) => {
    const t = (q) => x.target.closest(q);
    if (t('[data-instalar]')) { localStorage.setItem('push-instalar', '1'); capa.cerrar(); location.hash = '#/instalar'; return; }
    if (t('[data-no]')) { visto(); return capa.cerrar(); }
    const b = t('[data-si]');
    if (!b || b.disabled) return;
    b.disabled = true;
    b.textContent = 'Activando…';
    try {
      const r = await activar();
      aviso(r === 'si' ? 'Notificaciones activadas' : 'Sin permiso. Puedes cambiarlo en tu perfil.');
    } catch (z) { aviso(mensaje(z)); }
    visto();
    capa.cerrar();
  });
}
