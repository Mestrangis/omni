// La publicacion (scripts/sellar.mjs) rellena VERSION y ARCHIVOS. Sin sellar no guarda nada.
const VERSION = 'desarrollo';
const ARCHIVOS = [];
const CASCO = `omni-${VERSION}`, FOTOS = 'omni-fotos', MAX_FOTOS = 250;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CASCO)
    .then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
  if (url.hostname === 'res.cloudinary.com') return e.respondWith(foto(e.request));
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CASCO);
    const r = await c.match(e.request, { ignoreSearch: true })
      ?? (e.request.mode === 'navigate' && url.href.split(/[?#]/)[0] === self.registration.scope ? await c.match('./') : null);
    return r ?? fetch(e.request);
  })());
});
async function foto(pet) {
  const c = await caches.open(FOTOS);
  const ya = await c.match(pet);
  if (ya) return ya;
  const r = await fetch(pet);
  if (r.ok || r.type === 'opaque') {
    c.put(pet, r.clone()).then(async () => {
      const k = await c.keys();
      for (const viejo of k.slice(0, Math.max(0, k.length - MAX_FOTOS))) c.delete(viejo);
    }).catch(() => {});
  }
  return r;
}
