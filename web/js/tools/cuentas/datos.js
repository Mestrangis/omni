// Datos de Cuentas: cache local y en directo. Solo llegan los grupos en los que estoy (lo filtra el servidor). Importes en centimos.
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import { yo } from '../../core/gente.js';
import { comoSaldar } from './saldar.js';

let grupos = null, ultima = '', cargando = null;
const detalles = new Map(), oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const todos = () => grupos;
export const uno = (id) => grupos?.find((g) => g.id === id) ?? null;
export const detalle = (id) => detalles.get(id) ?? null;
export const gasto = (id, k) => detalle(id)?.gastos.find((x) => x.id === k) ?? null;

export async function cargarCache(id) {
  if (!grupos) { const g = await cache.leer('cuentas'); if (g && !grupos) { grupos = g; emitir(); } }
  if (id && !detalles.has(id)) { const d = await cache.leer(`cuentas-${id}`); if (d && !detalles.has(id)) { detalles.set(id, d); emitir(); } }
}
export function refrescar() {
  cargando ??= pedir(sb.rpc('cuentas_resumen')).then((l) => {
    const s = JSON.stringify(l);
    if (s === ultima) return;
    ultima = s; grupos = l;
    cache.guardar('cuentas', l);
    emitir();
  }).finally(() => { cargando = null; });
  return cargando;
}
export async function refrescarDetalle(id) {
  const d = await pedir(sb.rpc('cuentas_detalle', { g: id }));
  if (JSON.stringify(d) === JSON.stringify(detalles.get(id) ?? null)) return;
  if (d) detalles.set(id, d); else detalles.delete(id); // ya no existe o ya no estoy
  cache.guardar(`cuentas-${id}`, d ?? undefined);
  emitir();
}
const todo = (id) => Promise.all([refrescar(), id && refrescarDetalle(id)]);
export { todo as ponerAlDia };
// Cada cambio de dentro toca su grupo, asi que basta con escuchar esa tabla.
export const enDirecto = (id) => escuchar('cuentas', ['cuentas_grupos'], () => todo(id).catch(console.warn));

export const saldoDe = (g, u = miId()) => g.saldos.find((s) => s.usuario === u) ?? { pagado: 0, debe: 0, enviado: 0, recibido: 0, saldo: 0 };
export const saldado = (g) => g.gastos > 0 && g.saldos.every((s) => !s.saldo);
export const transferencias = (g) => comoSaldar(g.saldos);
export const gestiona = (g) => g.creador === miId() || !g.creador || !!yo()?.es_admin;
export const mio = (x) => (x.creador ?? x.por) === miId() || !!yo()?.es_admin; // un gasto o un pago

const llamar = async (f, d, id) => { const r = await pedir(sb.rpc(f, d)); await todo(id).catch(console.warn); return r; };
export const guardarGrupo = (d) => llamar('cuentas_grupo_guardar', { d });
export const borrarGrupo = (g) => llamar('cuentas_grupo_borrar', { g });
export const guardarGasto = (g, d) => llamar('cuentas_gasto_guardar', { g, d }, g);
export const borrarGasto = (g, p) => llamar('cuentas_gasto_borrar', { p }, g);
export const pagar = (g, t) => llamar('cuentas_pagar', { g, ...t }, g);
export const archivar = (g, si) => llamar('cuentas_archivar', { g, si });
export const borrarPago = (g, p) => llamar('cuentas_pago_borrar', { p }, g);

// Dinero -------------------------------------------------------------------
const FORMATO = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true });
export const cifra = (c) => FORMATO.format(c / 100);
export const euros = (c) => `${cifra(c)} \u20ac`;
// "1.234,5", "12.50" o "12" -> centimos, sin pasar por decimales. null si no es un importe.
export function leerEuros(t) {
  let s = String(t ?? '').replace(/[\s\u20ac]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const m = /^(\d{1,7})(?:\.(\d{0,2}))?$/.exec(s);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}
export const paraCampo = (c) => (c == null ? '' : `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`);

const dd = (n) => String(n).padStart(2, '0');
export const diaDe = (f) => { const d = new Date(f); return `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`; };
export function diaLargo(dia) {
  if (dia === diaDe(Date.now())) return 'Hoy';
  if (dia === diaDe(Date.now() - 864e5)) return 'Ayer';
  const d = new Date(`${dia}T12:00`);
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'long', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
