// El mapa de La caza: calles de OpenFreeMap (OpenStreetMap) con MapLibre, en oscuro y con mucho contraste para leerlo andando de noche.
// Los circulos y los puntos se dibujan encima, en una capa propia: van con el mapa, se animan sin tirones y siguen ahi aunque las
// calles no carguen. Sin WebGL se ve lo mismo sin calles.
// Condiciones (https://openfreemap.org/tos): sin cuenta ni clave; la zona se descarga cuando empieza una partida, como mucho 4 a la vez.
import { crudo, html } from '../../core/html.js';
import { MAPA } from '../../core/guardadas.js';
import { GRADO, RAD, mueve } from './caza-geo.js';

const SITIO = 'https://tiles.openfreemap.org', LETRAS = ['Noto Sans Bold', 'Noto Sans Regular'], RANGOS = ['0-255', '256-511', '8192-8447'];
export const CREDITO = html`<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>`;

// ---------- Lo descargado: en su propia cache, que se borra al cerrar sesion
let caja = null;
const abrir = () => (caja ??= (async () => ('caches' in window ? await caches.open(MAPA) : null))().catch(() => null));
let libres = 4; const cola = [];
const turno = () => (libres > 0 ? (libres--, Promise.resolve()) : new Promise((ok) => cola.push(ok)));
const suelta = () => { const s = cola.shift(); if (s) s(); else libres++; };
async function pedir(url, senal) {
  await turno();
  try { return await fetch(url, { signal: senal ?? (AbortSignal.timeout ? AbortSignal.timeout(20e3) : undefined) }); } finally { suelta(); }
}
// Donde estan ahora las teselas: cambia cada semana, por eso se guardan por su numero y no por su direccion.
let molde = null;
async function plantilla() {
  if (molde) return molde;
  const c = await abrir(), k = `${SITIO}/planet`;
  try { const r = await pedir(k); if (!r.ok) throw new Error(r.status); molde = (await r.clone().json()).tiles[0]; c?.put(k, r).catch(() => {}); }
  catch (e) { const ya = await c?.match(k); if (!ya) throw e; return (await ya.json()).tiles[0]; }
  return molde;
}
const claveTesela = (z, x, y) => `${SITIO}/guardada/${z}/${x}/${y}`, claveLetra = (f, r) => `${SITIO}/fonts/${encodeURIComponent(f)}/${r}.pbf`;
async function traer(clave, url, senal) {
  const c = await abrir(), ya = await c?.match(clave).catch(() => null);
  if (ya) return ya.arrayBuffer();
  const r = await pedir(await url(), senal);
  if (r.status === 404 || r.status === 204) return new ArrayBuffer(0);
  if (!r.ok) throw new Error(`mapa ${r.status}`);
  const b = await r.arrayBuffer();
  c?.put(clave, new Response(b)).catch(() => {});
  return b;
}
const tesela = (z, x, y, s) => traer(claveTesela(z, x, y), async () => (await plantilla()).replace('{z}', z).replace('{x}', x).replace('{y}', y), s);
const letra = (f, r, s) => traer(claveLetra(f, r), async () => claveLetra(f, r), s);

// La zona entera, con algo de margen. avanza(hechas, total). Devuelve cuantas han faltado.
export async function bajarZona({ lat, lng, r }, avanza = () => {}) {
  const m = r * 1.15 + 150, a = mueve({ lat, lng }, -m, m), b = mueve({ lat, lng }, m, -m), l = [];
  for (const f of LETRAS) for (const g of RANGOS) l.push(() => letra(f, g));
  for (let z = 10; z <= 14; z++) {
    const n = 2 ** z, X = (o) => Math.floor((o + 180) / 360 * n), Y = (t) => Math.floor((1 - Math.asinh(Math.tan(t * RAD)) / Math.PI) / 2 * n);
    for (let x = X(a.lng); x <= X(b.lng); x++) for (let y = Y(a.lat); y <= Y(b.lat); y++) l.push(() => tesela(z, x, y));
  }
  // Se quita lo mas antiguo si ya hay mucho guardado de otras zonas.
  try { const c = await abrir(), k = await c?.keys() ?? []; for (const x of k.slice(0, Math.max(0, k.length - 400))) await c.delete(x); } catch { /* da igual */ }
  let hechas = 0, faltan = 0;
  await Promise.all(l.map((f) => f().catch(() => { faltan++; }).then(() => avanza(++hechas, l.length))));
  return faltan;
}

// ---------- El estilo
const crece = (...p) => ['interpolate', ['exponential', 1.5], ['zoom'], ...p];
const clase = (...c) => ['match', ['get', 'class'], c, true, false];
const linea = (id, filtro, color, ancho, mas = {}) => ({ id, type: 'line', source: 'm', 'source-layer': 'transportation', filter: filtro, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': ancho, ...mas } });
const NOMBRE = ['coalesce', ['get', 'name:es'], ['get', 'name']], HALO = { 'text-halo-color': '#05070C', 'text-halo-width': 2.4 };
const MENOR = clase('minor', 'service', 'busway', 'raceway'), MEDIA = clase('secondary', 'tertiary'), GRANDE = clase('motorway', 'trunk', 'primary'), PIE = clase('path', 'track', 'pedestrian');
const ESTILO = {
  version: 8, glyphs: 'caza://l/{fontstack}/{range}',
  sources: { m: { type: 'vector', tiles: ['caza://t/{z}/{x}/{y}'], minzoom: 0, maxzoom: 14 } },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': '#0D1424' } },
    { id: 'verde', type: 'fill', source: 'm', 'source-layer': 'landcover', filter: clase('grass', 'wood', 'farmland'), paint: { 'fill-color': '#12331F' } },
    { id: 'arena', type: 'fill', source: 'm', 'source-layer': 'landcover', filter: clase('sand'), paint: { 'fill-color': '#3B3622' } },
    { id: 'parque', type: 'fill', source: 'm', 'source-layer': 'park', paint: { 'fill-color': '#14391F' } },
    { id: 'agua', type: 'fill', source: 'm', 'source-layer': 'water', paint: { 'fill-color': '#0A3C66' } },
    { id: 'rio', type: 'line', source: 'm', 'source-layer': 'waterway', paint: { 'line-color': '#0F4F85', 'line-width': crece(12, 1, 18, 8) } },
    { id: 'casas', type: 'fill', source: 'm', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#1C2742', 'fill-outline-color': '#33426B' } },
    linea('tren', clase('rail', 'transit'), '#5D6B90', crece(12, 0.8, 18, 3), { 'line-dasharray': [4, 3] }),
    linea('pie', PIE, '#8E9DC6', crece(13, 0.8, 16, 2.4, 19, 7), { 'line-dasharray': [2, 1.6] }),
    linea('menor-b', MENOR, '#05070C', crece(12, 1.4, 15, 7, 17, 15, 19, 34)),
    linea('media-b', MEDIA, '#05070C', crece(11, 2, 15, 11, 17, 21, 19, 42)),
    linea('grande-b', GRANDE, '#05070C', crece(10, 2.4, 15, 14, 17, 25, 19, 48)),
    linea('menor', MENOR, '#7485B3', crece(12, 0.7, 15, 4.4, 17, 11, 19, 28)),
    linea('media', MEDIA, '#A8B7E0', crece(11, 1, 15, 7.5, 17, 16, 19, 35)),
    linea('grande', GRANDE, '#D5DEF6', crece(10, 1.2, 15, 10, 17, 20, 19, 41)),
    { id: 'calles', type: 'symbol', source: 'm', 'source-layer': 'transportation_name', minzoom: 13, layout: { 'symbol-placement': 'line', 'symbol-spacing': 240, 'text-field': NOMBRE, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 13, 11.5, 15, 14, 17, 17, 19, 21], 'text-max-angle': 38, 'text-padding': 3 }, paint: { 'text-color': '#FFFFFF', ...HALO } },
    { id: 'aguas', type: 'symbol', source: 'm', 'source-layer': 'water_name', layout: { 'text-field': NOMBRE, 'text-font': ['Noto Sans Regular'], 'text-size': 14, 'text-max-width': 7 }, paint: { 'text-color': '#8CC8FF', ...HALO } },
    { id: 'sitios', type: 'symbol', source: 'm', 'source-layer': 'poi', minzoom: 15.4, filter: ['all', ['has', 'name'], ['match', ['get', 'class'], ['park', 'garden', 'stadium', 'town_hall', 'library', 'museum', 'school', 'college', 'hospital', 'railway', 'bus', 'place_of_worship', 'theatre', 'cinema', 'monument', 'castle', 'attraction', 'grocery', 'fuel', 'playground', 'harbor', 'square'], true, false]], layout: { 'text-field': NOMBRE, 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-max-width': 8, 'text-padding': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: { 'text-color': '#A9E8C4', ...HALO } },
    { id: 'barrios', type: 'symbol', source: 'm', 'source-layer': 'place', filter: clase('city', 'town', 'village', 'suburb', 'quarter', 'neighbourhood'), maxzoom: 16.5, layout: { 'text-field': NOMBRE, 'text-font': ['Noto Sans Bold'], 'text-size': 15, 'text-transform': 'uppercase', 'text-letter-spacing': 0.08, 'text-max-width': 8 }, paint: { 'text-color': '#C9D4F2', ...HALO } },
  ],
};

let lib = null;
const cargar = () => (lib ??= import('../../../vendor/maplibre-gl.js').then((m) => {
  m.setWorkerUrl(new URL('../../../vendor/maplibre-gl-worker.js', import.meta.url).href);
  m.addProtocol('caza', async ({ url }, corte) => {
    const [que, ...p] = url.slice('caza://'.length).split('/');
    return { data: que === 't' ? await tesela(...p, corte?.signal) : await letra(decodeURIComponent(p[0]).split(',')[0], p[1], corte?.signal) };
  });
  return m;
}).catch((e) => { lib = null; throw e; }));

// Mientras no esta MapLibre (o si el movil no puede con el), una vista igual sin calles.
function sinCalles(el) {
  let c = { lat: 43.54, lng: -5.66 }, z = 13;
  const Y = (t) => (1 - Math.asinh(Math.tan(t * RAD)) / Math.PI) / 2, n = () => 512 * 2 ** z;
  return {
    zoom: () => z, centro: () => c,
    a: (p) => ({ x: el.clientWidth / 2 + (p.lng - c.lng) / 360 * n(), y: el.clientHeight / 2 + (Y(p.lat) - Y(c.lat)) * n() }),
    de: (x, y) => ({ lng: c.lng + (x - el.clientWidth / 2) / n() * 360, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * (Y(c.lat) + (y - el.clientHeight / 2) / n())))) / RAD }),
    encuadra(a, b, m) {
      const w = Math.max(60, el.clientWidth - m.left - m.right), h = Math.max(60, el.clientHeight - m.top - m.bottom);
      z = Math.min(17.5, Math.log2(Math.min(w / ((b.lng - a.lng) / 360), h / (Y(a.lat) - Y(b.lat))) / 512));
      const y = (Y(a.lat) + Y(b.lat)) / 2 + (m.bottom - m.top) / 2 / n();
      c = { lng: (a.lng + b.lng) / 2 + (m.right - m.left) / 2 / n() * 360, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD };
    },
  };
}
const via = (map) => ({
  zoom: () => map.getZoom(), centro: () => map.getCenter(), a: (p) => map.project([p.lng, p.lat]), de: (x, y) => { const p = map.unproject([x, y]); return { lat: p.lat, lng: p.lng }; },
  encuadra: (a, b, m, ms) => map.fitBounds([[a.lng, a.lat], [b.lng, b.lat]], { padding: m, maxZoom: 17.5, duration: ms, linear: true, essential: true }),
});

// El mapa en una caja propia, que se puede cambiar de sitio en la pagina. tocado(): lo ha movido la persona.
export function crearMapa({ tocado = () => {}, listo = () => {} } = {}) {
  const el = document.createElement('div');
  el.className = 'cz-mapa';
  el.innerHTML = '<div class="cz-calles"></div><svg class="cz-aros" aria-hidden="true"></svg><div class="cz-puntos"></div>';
  const [calles, svg, puntos] = el.children;
  let v = sinCalles(el), map = null, vivo = true, capas = {}, ultimo = null;
  const marcas = new Map();
  const dibuja = () => {
    if (!vivo || !el.clientWidth) return;
    const W = el.clientWidth, H = el.clientHeight, f = (n) => n.toFixed(1), px = (c) => 512 * 2 ** v.zoom() / 360 / (GRADO * Math.cos(c.lat * RAD)) * c.r;
    const aro = (c) => { const p = v.a(c), r = Math.max(1, px(c)); return { x: p.x, y: p.y, r, d: `M${f(p.x - r)} ${f(p.y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z` }; };
    const { circulo, prox, banda, viejos = [], recorrido, blanco } = capas; let h = '';
    if (circulo) {
      const c = aro(circulo), k = blanco ? '#F6F1E4' : '#FFD23A';
      h += `<path fill-rule="evenodd" fill="#020306" fill-opacity=".5" d="M-9 -9H${W + 9}V${H + 9}H-9Z${c.d}"/>`;
      if (banda && prox) h += `<path fill-rule="evenodd" fill="#FF3B4E" fill-opacity="${f(0.55 * banda)}" d="${c.d}${aro(prox).d}"/>`;
      h += `<path d="${c.d}" fill="none" stroke="#05070C" stroke-opacity=".7" stroke-width="9"/><path d="${c.d}" fill="none" stroke="${k}" stroke-opacity=".35" stroke-width="14"/><path d="${c.d}" fill="none" stroke="${k}" stroke-width="4.5"/>`;
    }
    if (prox) h += `<path d="${aro(prox).d}" fill="none" stroke="#05070C" stroke-width="6"/><path d="${aro(prox).d}" fill="none" stroke="#F6F1E4" stroke-width="3" stroke-dasharray="8 7"/>`;
    for (const c of viejos) h += `<path d="${aro(c).d}" fill="none" stroke="#FFD23A" stroke-opacity=".6" stroke-width="2" stroke-dasharray="4 7"/>`;
    if (recorrido?.length) { const d = recorrido.map(([lat, lng], i) => { const p = v.a({ lat, lng }); return `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`; }).join(''); h += `<path d="${d}" fill="none" stroke="#05070C" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#FF3B4E" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`; }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = h;
    for (const [id, m] of marcas) { const p = v.a(m.p); m.el.style.transform = `translate(${f(p.x)}px,${f(p.y)}px)`; m.el.dataset.id = id; }
  };
  function pinta(c) {
    capas = c;
    const van = new Set();
    for (const p of c.puntos ?? []) {
      if (!p?.id) continue;
      van.add(p.id);
      let m = marcas.get(p.id);
      if (!m) { m = { el: document.createElement('div'), h: null }; puntos.append(m.el); marcas.set(p.id, m); }
      const h = String(p.html ?? ''), k = `cz-p ${p.clase ?? ''}`;
      if (m.h !== h) { m.h = h; m.el.innerHTML = h; }
      if (m.el.className !== k) m.el.className = k;
      m.p = p;
    }
    for (const [id, m] of marcas) if (!van.has(id)) { m.el.remove(); marcas.delete(id); }
    dibuja();
  }
  // Mete en lo que dejan libre los paneles todo lo que se le da: puntos o circulos (con r).
  function encuadra(l, m = {}, ms = 500) {
    l = l.filter(Boolean);
    if (!l.length || !el.clientWidth) return;
    ultimo = [l, m];
    if (map && (map.getCanvas().clientWidth !== el.clientWidth || map.getCanvas().clientHeight !== el.clientHeight)) map.resize();
    const q = l.flatMap((p) => { const r = Math.max(p.r ?? 0, l.length > 1 ? 0 : 120); return [mueve(p, -r, -r), mueve(p, r, r)]; });
    let { top = 20, bottom = 20, left = 20, right = 20 } = m; const alto = el.clientHeight, sobra = top + bottom - alto * 0.8;
    if (sobra > 0) { const k = alto * 0.8 / (top + bottom); top *= k; bottom *= k; }
    v.encuadra({ lat: Math.min(...q.map((p) => p.lat)), lng: Math.min(...q.map((p) => p.lng)) }, { lat: Math.max(...q.map((p) => p.lat)), lng: Math.max(...q.map((p) => p.lng)) }, { top, bottom, left, right }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms);
    dibuja();
  }
  const mira = new ResizeObserver(() => { map?.resize(); dibuja(); });
  mira.observe(el);
  cargar().then((m) => {
    if (!vivo) return;
    const c = v.centro();
    map = new m.Map({ container: calles, style: ESTILO, center: [c.lng, c.lat], zoom: v.zoom(), minZoom: 9, maxZoom: 19, maxPitch: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false, fadeDuration: 120, trackResize: false });
    map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
    v = via(map);
    map.on('move', dibuja); map.on('resize', dibuja);
    for (const e of ['dragstart', 'zoomstart']) map.on(e, (x) => { if (x.originalEvent) tocado(); });
    map.on('error', (e) => console.debug('mapa', e.error?.message));
    if (ultimo) encuadra(...ultimo, 0); else dibuja();
    listo(true);
  }).catch((e) => { console.warn('mapa', e); if (vivo) listo(false); });
  const online = () => { try { map?.refreshTiles?.('m'); } catch { /* aun no ha cargado */ } };
  addEventListener('online', online);
  return {
    el, pinta, encuadra, dibuja, a: (p) => v.a(p), de: (x, y) => v.de(x, y), tiene: () => !!ultimo,
    fin() { vivo = false; mira.disconnect(); removeEventListener('online', online); map?.remove(); el.remove(); },
  };
}
export const credito = () => html`<details class="cz-credito" open><summary aria-label="De quién es el mapa">${crudo('i')}</summary><span>${CREDITO}</span></details>`;

// Como se llama un sitio: la calle o el lugar con nombre mas cercano, hasta a 150 m. Los nombres de las calles pequenas solo vienen
// en el mapa de cerca, asi que se mira en uno aparte, de un momento y fuera de la vista.
export async function nombreDe(p) {
  const m = await cargar(), el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:-999px;top:0;width:200px;height:200px;visibility:hidden'; document.body.append(el);
  const map = new m.Map({ container: el, style: ESTILO, center: [p.lng, p.lat], zoom: 15, interactive: false, attributionControl: false, trackResize: false });
  try {
    await new Promise((ok) => { map.once('idle', ok); setTimeout(ok, 8e3); });
    const X = (q) => (q[0] - p.lng) * GRADO * Math.cos(p.lat * RAD), Y = (q) => (q[1] - p.lat) * GRADO; let mejor = '', d = 150;
    for (const [capa, extra] of [['transportation_name', 0], ['poi', 12]]) for (const x of map.querySourceFeatures('m', { sourceLayer: capa })) {
      if (!x.properties.name) continue;
      const g = x.geometry, l = { Point: () => [[g.coordinates, g.coordinates]], LineString: () => [g.coordinates], MultiLineString: () => g.coordinates }[g.type]?.() ?? [];
      for (const t of l) for (let i = 1; i < t.length; i++) {
        const ax = X(t[i - 1]), ay = Y(t[i - 1]), dx = X(t[i]) - ax, dy = Y(t[i]) - ay, k = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const e = Math.hypot(ax + k * dx, ay + k * dy) + extra; if (e < d) { d = e; mejor = x.properties.name; }
      }
    }
    return mejor.slice(0, 60);
  } finally { map.remove(); el.remove(); }
}
