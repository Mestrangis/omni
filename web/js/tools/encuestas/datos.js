// Datos de Encuestas: copia local, votos al momento (y pendientes si no hay red) y avisos en directo.
// El servidor solo manda lo que cada cual puede ver: aqui no llega nunca un resultado tapado ni quien ha votado en una anonima.
import { sb, pedir, miId, mensaje, relevado } from '../../core/nube.js';
import * as copia from '../../core/copia.js';
import { aviso } from '../../core/ui.js';
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';
import { falta } from '../../core/calma.js';

const DE_SERIE = 30;
let lista = null, hayMas = false, cuantas = DE_SERIE, desfase = 0, pedida = null;
const oyentes = new Set();
const emitir = () => { programar(); oyentes.forEach((f) => f()); };
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

// Mis votos sin confirmar: { [encuesta]: [opciones] }. Aguantan aunque se cierre la app.
const clave = () => `encuestas-votos-${miId()}`;
const leer = () => { try { return JSON.parse(localStorage.getItem(clave())) ?? {}; } catch { return {}; } };
let pend = null, de = null;
const pendientes = () => { if (de !== miId()) { de = miId(); pend = leer(); } return pend; };
const apuntar = () => { try { localStorage.setItem(clave(), JSON.stringify(pend)); } catch { /* sin espacio */ } };

const ahora = () => Date.now() + desfase;
export const cerrada = (e) => e.cerrada || (!!e.cierra_en && new Date(e.cierra_en) <= ahora());
export const gestiona = (e) => e.creador === miId();
export const pendiente = (id) => !!pendientes()[id];
export const mias = (e) => e.mias ?? [];

// Como queda con lo que acabo de tocar, sin esperar al servidor.
function conLoMio(e) {
  const mio = pendientes()[e.id];
  if (!mio || cerrada(e)) return e;
  const yo = miId(), antes = mias(e), si = mio.filter((id) => e.opciones.some((o) => o.id === id));
  const n = e.n + (si.length > 0) - (antes.length > 0);
  if (!e.ve || (e.ver === 'votar' && !si.length)) return { ...e, mias: si, n, ve: false, falta: e.falta ?? 'votar', faltan: undefined, opciones: e.opciones.map(({ n: _, q, ...o }) => o) };
  return { ...e, mias: si, n, faltan: e.faltan?.filter((u) => u !== yo).concat(si.length ? [] : [yo]),
    opciones: e.opciones.map((o) => { const a = antes.includes(o.id), b = si.includes(o.id);
      return a === b ? o : { ...o, n: o.n + (b ? 1 : -1), ...(o.q && { q: b ? [...o.q, yo] : o.q.filter((u) => u !== yo) }) }; }) };
}
export const todas = () => lista?.map(conLoMio) ?? null;
export const una = (id) => { const e = lista?.find((x) => x.id === id); return e ? conLoMio(e) : null; };
export const mas = () => hayMas;
export const verMas = () => { cuantas += 50; return refrescar(); };
export const sinVotar = (l = todas() ?? []) => l.filter((e) => !cerrada(e) && !mias(e).length);

const K = () => (cuantas === DE_SERIE ? 'encuestas' : `encuestas-${cuantas}`); // con "Ver mas", otra copia, solo en la memoria
const guardar = () => copia.guardar('encuestas', { lista: lista.slice(0, DE_SERIE), hayMas: hayMas || lista.length > DE_SERIE });
const tocada = () => { copia.tocada('encuestas'); copia.tocada(K()); };
const aMano = () => { tocada(); guardar(); }; // ha cambiado por su cuenta: la proxima vez, entera
// Pone una encuesta mas nueva que la que hay. Los avisos en directo no dicen que he votado yo.
function poner(e) {
  const i = lista?.findIndex((x) => x.id === e.id) ?? -1, a = lista?.[i];
  if (a && (e.v < a.v || (e.v === a.v && !e.mias))) return;
  if (!e.mias) {
    const yo = miId(), q = e.ve && !e.anonima;
    e = { ...e, mias: q ? e.opciones.filter((o) => o.q?.includes(yo)).map((o) => o.id) : mias(a ?? {}).filter((id) => e.opciones.some((o) => o.id === id)) };
  }
  lista = i < 0 ? [e, ...(lista ?? [])] : lista.with ? lista.with(i, e) : lista.map((x, j) => (j === i ? e : x));
  aMano(); emitir();
}
export function quitar(id) { if (!lista?.some((e) => e.id === id)) return; lista = lista.filter((e) => e.id !== id); aMano(); emitir(); }

export async function cargarCache() {
  if (lista) return;
  const g = await copia.leer('encuestas');
  if (g && !lista) { ({ lista, hayMas } = g); emitir(); }
}
export function refrescar(dado) {
  pedida ??= (async () => {
    try {
      const antes = Date.now();
      const reloj = ({ t, pedida: p }) => { desfase = t - ((p ?? antes) + Date.now()) / 2; };
      const r = await copia.traer(K(), cuantas === DE_SERIE ? dado : null, reloj);
      if (r === undefined) { Object.keys(pendientes()).forEach(enviar); return; }
      // Lo que haya llegado en directo mientras tanto puede ser mas nuevo.
      const l = r.encuestas.map((e) => { const a = lista?.find((x) => x.id === e.id); if (!(a && a.v > e.v)) return e; tocada(); return a; });
      const cambia = JSON.stringify(l) !== JSON.stringify(lista) || hayMas !== r.mas;
      lista = l; hayMas = r.mas; guardar();
      if (cambia) emitir();
      Object.keys(pendientes()).forEach(enviar);
    } finally { pedida = null; }
  })();
  return pedida;
}
export async function traer(id) {
  const e = await pedir(sb.rpc('encuesta_ver', { e: id }));
  if (e) poner(e); else quitar(id);
  return e;
}

// Votar ---------------------------------------------------------------------------------------------------------------------
const enviando = new Set(), esperas = new Map();
const deRed = (e) => !navigator.onLine || !e?.code || /^(PGRST00|57014|5\d\d$|08|53)/.test(e.code) || /fetch|network|load failed|timed? ?out|abort/i.test(e.message ?? '');
export function votar(id, opciones) { pendientes()[id] = opciones; apuntar(); emitir(); enviar(id); }
async function enviar(id) {
  if (enviando.has(id) || !pendientes()[id]) return;
  clearTimeout(esperas.get(id)); esperas.delete(id);
  enviando.add(id);
  const ops = pend[id];
  let otra = 0;
  try {
    const { pendiente: queda, ...e } = await pedir(sb.rpc('encuesta_votar', { e: id, opciones: ops }));
    if (pend[id] === ops) { delete pend[id]; apuntar(); } else otra = 1;
    poner(e); emitir();
    if (queda) setTimeout(() => avisar(id), 750 + Math.random() * 250);
  } catch (x) {
    if (deRed(x)) { console.warn(x); otra = 4000 + Math.random() * 3000; }
    else {
      if (pend[id] === ops) { delete pend[id]; apuntar(); } else otra = 1;
      aviso(mensaje(x)); emitir(); traer(id).catch(() => {});
    }
  } finally { enviando.delete(id); }
  if (otra) esperas.set(id, setTimeout(() => enviar(id), otra));
}
// Con muchos votos a la vez, el servidor junta varios en un aviso: el ultimo sale con esto.
const avisar = (id, n = 0) => pedir(sb.rpc('encuesta_avisar', { e: id })).then((queda) => { if (queda && n < 4) setTimeout(() => avisar(id, n + 1), 750 + Math.random() * 250); }, console.warn);
addEventListener('online', () => { if (miId()) Object.keys(pendientes()).forEach(enviar); });

export async function anadir(id, o) { const { pendiente: queda, ...e } = await pedir(sb.rpc('encuesta_anadir', { e: id, o })); delete pendientes()[id]; apuntar(); poner(e); if (queda) setTimeout(() => avisar(id), 800); }

// Crear y gestionar ---------------------------------------------------------------------------------------------------------
export async function crear(d, gente) { const id = await pedir(sb.rpc('encuesta_crear', { d, miembros: gente })); await traer(id).catch(() => {}); return id; }
export async function editar(id, d, gente, seguro = false) { const r = await pedir(sb.rpc('encuesta_editar', { e: id, d, miembros: gente, seguro })); if (r.estado === 'guardada') await traer(id).catch(() => {}); return r; }
const y = (f) => async (id) => poner(await pedir(sb.rpc(f, { e: id })));
export const cerrar = y('encuesta_cerrar'), reabrir = y('encuesta_reabrir'), desempatar = y('encuesta_desempatar');
export async function borrar(id) { await pedir(sb.rpc('encuesta_borrar', { e: id })); quitar(id); }

// En directo ----------------------------------------------------------------------------------------------------------------
const canal = (tema, f, estado) => {
  const c = sb.channel(tema, { config: { private: true } }).on('broadcast', { event: 'cambio' }, (x) => f(x.payload ?? {})).subscribe((e) => estado(e === 'SUBSCRIBED'));
  return () => sb.removeChannel(c).catch(() => {});
};
// Al llegar la hora de cierre se destapan los resultados: se pide justo despues.
let reloj = 0;
const mirando = new Set();
function programar() {
  clearTimeout(reloj);
  if (!mirando.size || !enPrimerPlano()) return;
  const prox = Math.min(...(lista ?? []).filter((e) => !e.cerrada && e.cierra_en).map((e) => new Date(e.cierra_en) - ahora()));
  if (prox < 864e5) reloj = setTimeout(() => refrescar().catch(console.warn), Math.max(400, prox) + 300 + Math.random() * 900);
}
// Solo con la app delante; al volver se pone al dia. abrir() devuelve la forma de cortar.
function mirar(abrir, alDia) {
  let cortar = null, vivo = true;
  const plano = (si) => { if (si && !cortar) { cortar = abrir(); alDia(); } if (!si) { cortar?.(); cortar = null; } programar(); };
  mirando.add(plano);
  plano(enPrimerPlano());
  const baja = alCambiarPlano(plano), red = () => alDia();
  addEventListener('online', red);
  return () => { if (!vivo) return; vivo = false; baja(); removeEventListener('online', red); plano(false); mirando.delete(plano); programar(); };
}
// Las listas: solo se sabe que algo ha cambiado, y se vuelve a pedir juntando varios avisos.
export function enDirecto() {
  let t = 0;
  const ya = () => refrescar().catch(console.warn), pronto = () => { t ||= setTimeout(() => { t = 0; ya(); }, 600 + Math.random() * 1200); };
  const fin = mirar(() => { let antes = false; return canal('encuestas', pronto, (si) => { if (si && antes) pronto(); antes = true; }); }, () => { if (!relevado()) ya(); });
  return () => { clearTimeout(t); fin(); };
}
// Una encuesta abierta en pantalla: los avisos traen los votos. estado(si) dice si esta en directo.
export function seguir(id, estado) {
  let t = 0, tema = '', cortar = null, vivo = true, encendido = false, r = 0, va = false;
  const ya = () => traer(id).catch((e) => { console.warn(e); return una(id); }), pronto = () => { t ||= setTimeout(() => { t = 0; ya(); }, 150 + Math.random() * 700); };
  const abrir = () => {
    const e = una(id), nuevo = e ? `encuesta:${id}:${e.canal}` : '';
    if (nuevo === tema || !vivo || !encendido) return;
    cortar?.(); cortar = null; tema = nuevo;
    if (!nuevo) return;
    let antes = false;
    cortar = canal(nuevo, (p) => {
      if (p.borrada) return quitar(id);
      if (!p.opciones) return pronto();
      // Si yo ya veo mas que el resto (he votado), lo mio se pide aparte.
      if (!p.ve && una(id)?.ve) pronto(); else poner(p);
    }, (si) => { va = si; estado(si); if (si && antes) pronto(); antes ||= si; });
  };
  const baja = alCambiar(abrir);
  const fin = mirar(() => { encendido = true; abrir(); r = setInterval(() => { if (!va && !falta()) ya(); }, 8000); return () => { encendido = false; clearInterval(r); cortar?.(); cortar = null; tema = ''; va = false; estado(false); }; }, ya);
  return () => { vivo = false; clearTimeout(t); baja(); fin(); };
}
