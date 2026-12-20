// La publicacion (scripts/sellar.mjs) rellena VERSION y ARCHIVOS. Sin sellar no guarda nada.
const VERSION = 'desarrollo';
const ARCHIVOS = [];
const CASCO = `omni-${VERSION}`, FOTOS = 'omni-fotos', MAX_FOTOS = 800;

// ARCHIVOS: [ruta, huella]. Se guardan como ruta?v=huella; lo que ya estaba en la version anterior se copia sin descargar.
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CASCO);
    await Promise.all(ARCHIVOS.map(async ([a, h]) => {
      const clave = `${a}?v=${h}`, ya = await caches.match(clave);
      if (ya) return c.put(clave, ya);
      const r = await fetch(new Request(a, { cache: 'reload' }));
      if (!r.ok) throw new Error(`${a}: ${r.status}`);
      return c.put(clave, r);
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CASCO && k !== FOTOS) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || VERSION === 'desarrollo') return;
  const url = new URL(e.request.url);
  // Las de las cartas (fetch desde js/tools/cartas/fotos.js) se guardan alli, en la misma cache.
  if (url.hostname === 'res.cloudinary.com' && !e.request.destination) return;
  if (url.hostname === 'res.cloudinary.com') return e.respondWith(foto(e.request));
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const de = (x) => caches.match(x, { cacheName: CASCO, ignoreSearch: true });
    // Si la cache falla o no contesta, la red: nunca una peticion sin respuesta.
    const guardado = (async () => await de(e.request) ?? (e.request.mode === 'navigate' && url.href.split(/[?#]/)[0] === self.registration.scope ? de('./') : null))();
    const r = await Promise.race([guardado.catch(() => null), new Promise((ok) => setTimeout(ok, 3000))]);
    return r ?? fetch(e.request);
  })());
});
async function foto(pet) {
  const c = await caches.open(FOTOS);
  const ya = await c.match(pet, { ignoreVary: true });
  // Una foto guardada desde un <img> normal (opaca) no sirve para un canvas, que la pide con CORS.
  if (ya && !(pet.mode === 'cors' && ya.type === 'opaque')) return ya;
  const r = await fetch(pet);
  if (r.ok || r.type === 'opaque') {
    c.put(pet, r.clone()).then(async () => {
      const k = await c.keys();
      for (const viejo of k.slice(0, Math.max(0, k.length - MAX_FOTOS))) c.delete(viejo);
    }).catch(() => {});
  }
  return r;
}
