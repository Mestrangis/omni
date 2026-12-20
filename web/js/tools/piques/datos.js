// Datos de Piques: cache local y en directo. El ranking y los cambios de puntos los calcula la base de datos.
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import { yo } from '../../core/gente.js';
import { porFecha } from './elo.js';

let ultima = '', juegos = null, duelos = [], cargando = null, otra = false;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

// Los duelos se guardan del mas reciente al mas antiguo.
export const todos = () => juegos;
export const juego = (id) => juegos?.find((j) => j.id === id) ?? null;
export const duelo = (id) => duelos.find((d) => d.id === id) ?? null;
export const duelosDe = (j = null) => (j ? duelos.filter((d) => d.juego === j) : duelos);

export async function cargarCache() {
  if (juegos) return;
  const g = await cache.leer('piques');
  if (g && !juegos) { ({ juegos, duelos } = g); emitir(); }
}
// Supabase corta cada respuesta en 1000 filas.
async function todosLosDuelos() {
  const l = [];
  for (let i = 0; ; i += 1000) {
    const q = sb.from('piques_duelos').select('*').order('creado_en').order('id');
    const t = await pedir(i ? q.range(i, i + 999) : q);
    l.push(...t);
    if (t.length < 1000) return l;
  }
}
// Si llega un cambio mientras se esta pidiendo, se vuelve a pedir: lo que viene de camino puede ser de antes.
export function refrescar() {
  if (cargando) { otra = true; return cargando; }
  cargando = (async () => {
    try {
      do {
        otra = false;
        const [j, d] = await Promise.all([pedir(sb.from('piques_juegos').select('*').order('creado_en')), todosLosDuelos()]), s = JSON.stringify([j, d]);
        if (s === ultima) continue;
        ultima = s; juegos = j; duelos = d.sort((x, y) => porFecha(y, x));
        cache.guardar('piques', { juegos, duelos });
        emitir();
      } while (otra);
    } finally { cargando = null; }
  })();
  return cargando;
}
export const enDirecto = () => escuchar('piques', ['piques_juegos'], () => refrescar().catch(console.warn));

export async function guardarJuego(id, d) { const r = await pedir(sb.rpc('piques_juego_guardar', { id, d })); await refrescar(); return r; }
export async function borrarJuego(j) { await pedir(sb.rpc('piques_juego_borrar', { j })); await refrescar(); }
export async function guardarDuelo(id, d) { const r = await pedir(sb.rpc('piques_duelo_guardar', { id, d })); await refrescar(); return r; }
export async function borrarDuelo(id) { await pedir(sb.rpc('piques_duelo_borrar', { id })); await refrescar(); }

export const admin = () => !!yo()?.es_admin;
export const gestiona = (j) => j.creador === miId() || admin();
export const puede = (d) => admin() || (d.autor === miId() && Date.now() - new Date(d.creado_en) < 864e5);

// Un duelo visto por uno de sus jugadores ------------------------------------
export const lado = (d, u) => (d.a.includes(u) ? 'a' : d.b.includes(u) ? 'b' : null);
export const mio = (d, u) => (lado(d, u) === 'a' ? { favor: d.pa, contra: d.pb, cambio: d.da, rivales: d.b, pareja: d.a.filter((x) => x !== u) }
  : { favor: d.pb, contra: d.pa, cambio: d.db, rivales: d.a, pareja: d.b.filter((x) => x !== u) });
export const resultado = (d, u) => { const { favor, contra } = mio(d, u); return favor > contra ? 'V' : favor < contra ? 'D' : 'E'; };
export const suyos = (j, u) => duelos.filter((d) => (!j || d.juego === j) && lado(d, u));
// Victorias seguidas, contando desde la ultima.
export const racha = (l, u) => { const i = l.findIndex((d) => resultado(d, u) !== 'V'); return i < 0 ? l.length : i; };
export function cuenta(l, u) {
  const c = { V: 0, D: 0, E: 0 };
  for (const d of l) c[resultado(d, u)]++;
  return c;
}
