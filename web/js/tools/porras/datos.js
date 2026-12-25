// Datos de Porras: cache local y en directo. Las apuestas de los demas solo llegan cuando la porra ya ha cerrado (RLS).
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as copia from '../../core/copia.js';
import { persona } from '../../core/gente.js';
import { alCambiarPlano } from '../../core/vida.js';

let porras = null, apuestas = [], miembros = [], cargando = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const todas = () => porras;
export const una = (id) => porras?.find((p) => p.id === id) ?? null;
export const apuestasDe = (id) => apuestas.filter((a) => a.porra_id === id);
export const miApuesta = (id) => apuestas.find((a) => a.porra_id === id && a.usuario_id === miId()) ?? null;
export const miembrosDe = (id) => miembros.filter((m) => m.porra_id === id).map((m) => m.usuario_id);
export const gestiona = (p) => p.creador === miId();

// abierta, cerrada (paso la fecha limite, falta el resultado), resuelta o cancelada.
export const estado = (p) => (p.estado === 'abierta' && new Date(p.cierre) <= Date.now() ? 'cerrada' : p.estado);

export async function cargarCache() {
  if (porras) return;
  const g = await copia.leer('porras');
  if (g && !porras) { ({ porras, apuestas, miembros } = g); emitir(); }
}
export function refrescar(dado) {
  cargando ??= (async () => {
    try {
      const r = await copia.traer('porras', dado);
      if (r === undefined) return;
      ({ porras, apuestas, miembros } = r);
      copia.guardar('porras', { porras, apuestas, miembros });
      emitir();
    } finally { cargando = null; }
  })();
  return cargando;
}
const miradas = new Set();
let parar = null, bajaPlano = null, reloj = 0;
const aviso = async () => { await refrescar().catch(console.warn); miradas.forEach((g) => g()); programar(); };
// Al pasar la fecha limite se destapan las apuestas: una sola peticion justo despues del cierre mas cercano.
function programar() {
  clearTimeout(reloj); reloj = 0;
  if (!parar || document.hidden) return;
  const prox = Math.min(...(porras ?? []).filter((p) => p.estado === 'abierta' && new Date(p.cierre) > Date.now()).map((p) => +new Date(p.cierre)));
  if (Number.isFinite(prox) && prox - Date.now() < 2 ** 31 - 1) reloj = setTimeout(aviso, prox - Date.now() + 1500);
}
export function enDirecto(f) {
  miradas.add(f);
  if (!parar) {
    // Cada apuesta actualiza tambien su porra; la tabla de apuestas no se publica para no delatar las que no ves.
    parar = escuchar('porras', ['porras'], aviso);
    bajaPlano = alCambiarPlano(programar);
    programar();
  }
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); bajaPlano?.(); clearTimeout(reloj); parar = null; } };
}

export async function crear(d, gente) {
  const id = await pedir(sb.rpc('porras_crear', gente.length ? { d, miembros: gente } : { d }));
  await refrescar();
  return id;
}
// Solo se manda el campo del tipo de la porra; los demas valen null por defecto.
// En las de fecha tambien vale NUNCA: "no pasara" (o, de resultado, "no ha pasado").
export const NUNCA = 'nunca';
const valor = (p, v) => (v === NUNCA ? { nunca: true } : { [p.tipo]: v });
export const valorDe = (p, a) => (!a ? null : a.nunca ? NUNCA : p.tipo === 'numero' ? Number(a.numero) : a[p.tipo]);
export async function apostar(p, v) { await pedir(sb.rpc('porras_apostar', { p: p.id, ...valor(p, v) })); await refrescar(); }
export async function resolver(p, v) { await pedir(sb.rpc('porras_resolver', { p: p.id, ...valor(p, v) })); await refrescar(); }
export async function cancelar(p) { await pedir(sb.rpc('porras_cancelar', { p: p.id })); await refrescar(); }
// Editar: si cambia el tipo o las opciones y ya hay apuestas, devuelve { estado: 'hay_apuestas', apuestas } sin tocar nada.
export async function editar(id, d, borrarApuestas = false) {
  const r = await pedir(sb.rpc('porras_editar', { p: id, d, borrar_apuestas: borrarApuestas }));
  if (r?.estado === 'guardada') await refrescar();
  return r;
}
export async function borrar(p) { await pedir(sb.rpc('porras_borrar', { p: p.id })); await refrescar(); }

// El numero de boleto: el orden en que se crearon, entre las que ve cada uno (igual que en Inicio).
let numeros = new Map(), deQuien = null;
export function numeroDe(p) {
  if (deQuien !== porras) {
    deQuien = porras;
    numeros = new Map([...(porras ?? [])].sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en)).map((x, i) => [x.id, `Nº ${String(i + 1).padStart(3, '0')}`]));
  }
  return numeros.get(p.id) ?? '';
}

// Una opcion: texto y, si los lleva, la persona de la app o la foto. El nombre de una persona es el que tenga ahora.
export function opcion(p, i) {
  const guardado = p.opciones[i] ?? '', d = p.opciones_datos?.[guardado] ?? {}, quien = d.usuario && persona(d.usuario);
  return { guardado, texto: quien?.nombre ?? guardado, usuario: quien ? d.usuario : null, imagen: d.imagen_url ?? null };
}
// Lo que se ve de una respuesta.
export function texto(p, a) {
  if (!a) return '';
  if (a.nunca ?? a.resultado_nunca) return 'Nunca';
  if (p.tipo === 'numero') return Number(a.numero ?? a.resultado_numero).toLocaleString('es-ES', { maximumFractionDigits: 4 });
  if (p.tipo === 'fecha') return new Date(`${a.fecha ?? a.resultado_fecha}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  return opcion(p, a.opcion ?? a.resultado_opcion).texto;
}
export const resultado = (p) => ({ numero: p.resultado_numero, fecha: p.resultado_fecha, opcion: p.resultado_opcion, nunca: p.resultado_nunca });

// Ranking de quien estuvo mas cerca; los empatados comparten puesto. Sin distancia posible (dijo "Nunca" y paso, o al reves): Infinity.
// Medalla (1, 2 o 3): los tres primeros puestos, y en las de opciones solo quien acierta.
export function ranking(p) {
  const r = resultado(p);
  const dist = (a) => p.tipo === 'numero' ? Math.abs(Number(a.numero) - Number(r.numero))
    : p.tipo === 'fecha' ? !!a.nunca !== !!r.nunca ? Infinity : a.nunca ? 0 : Math.round(Math.abs(new Date(a.fecha) - new Date(r.fecha)) / 864e5)
      : a.opcion === r.opcion ? 0 : 1;
  const l = apuestasDe(p.id).map((a) => ({ ...a, dist: dist(a), gana: p.ganadores.includes(a.usuario_id) })).sort((x, y) => (x.dist - y.dist) || 0); // Infinity - Infinity no es un numero
  let puesto = 0;
  l.forEach((a, i) => { if (i === 0 || a.dist !== l[i - 1].dist) puesto = i + 1; a.puesto = puesto; a.medalla = a.gana ? 1 : p.ganadores.length && p.tipo !== 'opcion' && a.dist !== Infinity && puesto <= 3 ? puesto : 0; });
  return l;
}

// Cuadro de honor: aciertos, medallas y racha (victorias seguidas en las ultimas que jugo). Con temporada, solo las que cerraron ese ano.
// La temporada de una porra es el ano, en Espana, en que se cerraron las apuestas, aunque se resuelva despues. La que cierra justo a las
// doce de Nochevieja es del ano que acaba: se aposto entero en el.
const ANO = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Madrid' });
export const temporadaDe = (p) => Number(ANO.format(new Date(p.cierre) - 1));
export const temporadaActual = () => Number(ANO.format(Date.now()));
// Las que ya acabaron y tienen algo que ensenar, la ultima primero.
export const temporadasPasadas = () => [...new Set((porras ?? []).filter((p) => p.estado === 'resuelta').map(temporadaDe))].filter((t) => t < temporadaActual()).sort((a, b) => b - a);
export function honor(temporada = null) {
  const cuando = (p) => new Date(p.resuelta_en ?? p.cierre), gente = new Map();
  const ps = (porras ?? []).filter((p) => p.estado === 'resuelta' && (!temporada || temporadaDe(p) === temporada)).sort((a, b) => cuando(a) - cuando(b));
  for (const p of ps) for (const a of ranking(p)) {
    const g = gente.get(a.usuario_id) ?? { usuario: a.usuario_id, aciertos: 0, jugadas: 0, racha: 0, medallas: [0, 0, 0] };
    gente.set(a.usuario_id, g);
    g.jugadas++;
    if (a.gana) { g.aciertos++; g.racha++; } else g.racha = 0;
    if (a.medalla) g.medallas[a.medalla - 1]++;
  }
  const l = [...gente.values()].sort((a, b) => b.aciertos - a.aciertos || b.medallas[1] - a.medallas[1] || b.medallas[2] - a.medallas[2] || a.jugadas - b.jugadas);
  let puesto = 0;
  l.forEach((g, i) => { if (!i || g.aciertos !== l[i - 1].aciertos) puesto = i + 1; g.puesto = puesto; });
  return { lista: l, resueltas: ps.length };
}
