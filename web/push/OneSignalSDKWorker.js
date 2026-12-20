// Service worker de las notificaciones web, aparte del de la app (../sw.js). Lo registra js/core/push.js.
// Recibir y ensenar los avisos es cosa de OneSignal; tocarlos se lleva aqui, antes que el, para reutilizar la app abierta.
const BASE = new URL('../', self.location.href).href;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('notificationclick', (e) => {
  const d = e.notification.data ?? {}, ruta = d.additionalData?.ruta;
  if (!/^#\/[a-z0-9/-]*$/.test(ruta ?? '')) return; // no es un aviso nuestro
  e.stopImmediatePropagation();
  e.notification.close();
  e.waitUntil(abrir(ruta));
});
async function abrir(ruta) {
  const todas = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(BASE));
  todas.sort((a, b) => b.focused - a.focused || (b.visibilityState === 'visible') - (a.visibilityState === 'visible'));
  // Solo vale la que contesta: una pestana dormida o a medio cargar se quedaria como esta.
  for (const c of todas.slice(0, 3)) {
    if (!(await contesta(c, ruta))) continue;
    try { await c.focus(); return; } catch { break; }
  }
  await self.clients.openWindow(BASE + ruta);
}
const contesta = (c, ruta) => new Promise((ok) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => ok(true);
  setTimeout(() => ok(false), 700);
  c.postMessage({ putedex: 'abrir', ruta, caduca: Date.now() + 700 }, [port2]);
});
importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
