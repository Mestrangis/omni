// Fotos de las cartas. La carta se pinta al instante y en el hueco de la foto va un esqueleto o una version diminuta y borrosa;
// la foto buena solo se pide cuando la carta esta cerca de la pantalla, y entra con un fundido.
// Lo descargado se guarda en el dispositivo (Cache API, tambien en el APK, que no tiene service worker).
import { html } from '../../core/html.js';
import { miniatura } from '../../core/gente.js';
import * as cache from '../../core/cache.js';
import { FOTOS, conPeso, sinTamano } from '../../core/guardadas.js'; // la misma cache que usa sw.js
import { alQuitarFotos } from '../../core/copia.js';

const nuestra = (u) => u.startsWith('https://res.cloudinary.com/');

// Guardadas ------------------------------------------------------------------
let almacen;
const abrir = () => (almacen ??= (async () => ('caches' in window ? caches.open(FOTOS) : null))().catch(() => null));
async function descargar(url, prisa) {
  const r = await fetch(url, { mode: 'cors', credentials: 'omit', priority: prisa ? 'high' : 'low', headers: { Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' } });
  if (!r.ok) throw new Error(`Foto: ${r.status}`);
  return r;
}
const guardada = async (url) => { const r = await (await abrir())?.match(url, { ignoreVary: true }); return r && r.type !== 'opaque' ? r : null; };
const guardar = async (url, r) => { try { await (await abrir())?.put(url, await conPeso(r)); } catch { /* sin espacio */ } };

// url -> direccion local (blob:). Las ultimas se quedan en memoria: al volver a pintarlas salen a la primera.
const listas = new Map(), pidiendo = new Map();
const EN_MEMORIA = 200;
function apuntar(url, blob) {
  const local = URL.createObjectURL(blob);
  listas.set(url, local);
  if (listas.size > EN_MEMORIA) { const [k, v] = listas.entries().next().value; listas.delete(k); URL.revokeObjectURL(v); }
  return local;
}
export function traer(url) {
  if (listas.has(url)) return Promise.resolve(listas.get(url));
  if (!nuestra(url)) return Promise.resolve(url);
  if (!pidiendo.has(url)) {
    pidiendo.set(url, (async () => {
      try {
        let r = await guardada(url);
        if (!r) { r = await descargar(url, true); guardar(url, r.clone()); }
        return apuntar(url, await r.blob());
      } catch { return url; /* que lo intente el propio <img> */ } finally { pidiendo.delete(url); }
    })());
  }
  return pidiendo.get(url);
}

// Las primeras de la lista se piden antes incluso de pintarla.
export const adelantar = (fotos, ancho) => fotos.forEach((f) => f && traer(miniatura(f, ancho)));
abrir(); // que la cache ya este abierta cuando haga falta

// Version diminuta, metida en la base local como texto: no hay que pedirla ni descodificarla aparte.
const diminuta = (foto) => foto.replace('/upload/', '/upload/f_auto,q_auto,e_blur:200,c_limit,w_24/');
let borrosas = {}, porGuardar = 0;
const leidas = cache.leer('cartas-borrosas').then((g) => { borrosas = { ...g, ...borrosas }; });
// Las de cartas que ya no tengo se van tambien de aqui.
alQuitarFotos((van) => {
  borrosas = Object.fromEntries(Object.entries(borrosas).filter(([u]) => !van.has(sinTamano(u))));
  for (const [u, local] of listas) if (van.has(sinTamano(u))) { listas.delete(u); URL.revokeObjectURL(local); }
});
async function borrosa(foto) {
  await leidas;
  if (borrosas[foto]) return borrosas[foto];
  const b = await (await descargar(diminuta(foto), true)).blob();
  const dato = await new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = mal; l.readAsDataURL(b); });
  borrosas[foto] = dato;
  clearTimeout(porGuardar);
  porGuardar = setTimeout(() => cache.guardar('cartas-borrosas', borrosas), 800);
  return dato;
}

// El hueco de la foto --------------------------------------------------------
const CERCA = 700; // px antes de que se vea
// Se mira la carta entera: dentro de un "content-visibility: auto" lo de fuera de pantalla no cuenta como cercano.
const vigiladas = new Map();
const vista = new IntersectionObserver((l) => {
  for (const { target, isIntersecting } of l) if (isIntersecting) { vista.unobserve(target); vigiladas.get(target)?.cargar(); vigiladas.delete(target); }
}, { rootMargin: `${CERCA}px 0px` });

customElements.define('crt-img', class extends HTMLElement {
  connectedCallback() {
    if (this.hecha) return;
    const { u, previa } = this.dataset;
    if (listas.has(u)) return this.poner(listas.get(u), false);
    if (previa) { // carta en grande: mientras, la miniatura de la lista
      if (listas.has(previa)) this.fondo(listas.get(previa)); else this.cargarFondo();
      return this.cargar();
    }
    const foto = this.dataset.foto;
    if (borrosas[foto]) this.fondo(borrosas[foto]);
    this.mira = this.closest('.crt-rejilla > a, .crt-creada') ?? this;
    vigiladas.set(this.mira, this);
    vista.observe(this.mira);
  }
  disconnectedCallback() {
    if (this.mira && vigiladas.get(this.mira) === this) { vista.unobserve(this.mira); vigiladas.delete(this.mira); }
  }
  async cargar() {
    const { u } = this.dataset, t0 = performance.now();
    const llega = traer(u);
    // Si ya estaba guardada, llega enseguida y la borrosa no hace falta.
    if (!this.style.backgroundImage) Promise.race([llega.then(() => true), new Promise((ok) => setTimeout(ok, 40))]).then((ya) => { if (!ya) this.cargarFondo(); });
    const local = await llega;
    this.poner(local, performance.now() - t0 > 60);
  }
  cargarFondo() { if (nuestra(this.dataset.foto)) borrosa(this.dataset.foto).then((d) => { if (!this.hecha) this.fondo(d); }, () => {}); }
  fondo(d) { this.style.backgroundImage = `url("${d}")`; this.classList.add('previa'); }
  async poner(src, fundido) {
    if (this.hecha) return;
    this.hecha = true;
    const i = new Image();
    i.alt = ''; i.draggable = false; i.decoding = 'async'; i.src = src;
    if (fundido) {
      i.className = 'entra';
      await i.decode().catch(() => {});
      i.addEventListener('animationend', () => { i.className = ''; this.acabar(); }, { once: true });
    } else i.addEventListener('load', () => this.acabar(), { once: true });
    i.addEventListener('error', () => { if (i.src !== this.dataset.u) i.src = this.dataset.u; }, { once: true });
    this.replaceChildren(i);
  }
  acabar() { this.classList.add('lista'); this.style.backgroundImage = ''; }
});
// ancho: px reales de la miniatura. previa: ancho de la que se ensena mientras llega una grande.
export const foto = (url, ancho, previa) =>
  html`<crt-img data-foto="${url}" data-u="${miniatura(url, ancho)}"${previa && html` data-previa="${miniatura(url, previa)}"`}></crt-img>`;
