// Sustituye al service worker de cuando la web estaba en /omni/: borra lo que guardaba, se quita y lleva a la direccion nueva.
// En este mismo origen hay otras webs: solo se tocan las caches de esta.
const NUEVA = 'https://putedex.github.io/';
self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('omni-')) await caches.delete(k);
  await self.clients.claim();
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const u = new URL(c.url);
    await c.navigate(NUEVA + u.pathname.replace(/^\/omni(\/index\.html)?\/?/, '') + u.search + u.hash).catch(() => {});
  }
})()));
