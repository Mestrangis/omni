// Datos de Contadores: cache local, sumas optimistas y cambios en directo.
import { Widgets } from '../../core/widgets.js';
import { sb, pedir, miId, escuchar, mensaje } from '../../core/nube.js';
import * as copia from '../../core/copia.js';
import { yo, nombreDe, persona, refrescar as refrescarGente } from '../../core/gente.js';
import { aviso } from '../../core/ui.js';
import { temaDe } from './temas.js';
import * as cola from './cola.js';

let orden = [], ordenando = 0, vez = 0; // mi orden (ids), cuantos guardados van de camino y cuantas veces ha cambiado
let lista = null, miembros = [], participantes = [], sigo = [], estados = {}, cargando = null, fila = Promise.resolve();
// id -> { contador, delta, para, ahora } aun sin confirmar. Mis +1 no estan aqui: van en cola.js (para y ahora: en competiciones, de quien es y si cuenta en el periodo en curso)
const pendientes = new Map();
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

// Los widgets de Android se actualizan con lo que ya sabe la app (sin pedir nada a la red).
let avisoWidgets = 0;
function avisarWidgets() {
  if (!Widgets || !lista) return;
  clearTimeout(avisoWidgets);
  avisoWidgets = setTimeout(() => {
    const campos = ['id', 'titulo', 'tipo', 'valor', 'desde', 'hasta', 'imagen_url', 'color_fondo', 'color_numero', 'tipografia', 'creador', 'visibilidad', 'grupo_permiso'];
    Widgets.contadores({ lista: lista.map((c) => ({ ...Object.fromEntries(campos.map((k) => [k, c[k] ?? null])), ...colores(c), ...paraWidget(c) })) }).catch(() => {});
  }, 400);
}

// En mi orden; los que aun no he colocado, arriba (vienen del mas nuevo al mas antiguo).
function colocar() {
  if (!lista) return;
  const sitio = new Map(orden.map((id, i) => [id, i])), de = (c) => sitio.get(c.id) ?? -1;
  lista = lista.map((c, i) => [c, i]).sort(([a, i], [b, j]) => de(a) - de(b) || i - j).map(([c]) => c);
}
// ids: los que se ven, en su orden nuevo. Los que no se ven (por el filtro o archivados) se quedan donde estaban.
export async function ordenar(ids) {
  const van = new Set(ids), nuevos = [...ids];
  orden = lista.map((c) => (van.has(c.id) ? nuevos.shift() : c.id));
  colocar();
  copia.tocada('contadores');
  copia.guardar('contadores', { lista, miembros, participantes, sigo, estados, orden });
  emitir(); avisarWidgets();
  ordenando++; vez++;
  let mal = null;
  try { await pedir(sb.rpc('contadores_ordenar', { nuevo: orden })); } catch (e) { mal = e; }
  ordenando--;
  if (mal) { aviso(mensaje(mal)); refrescar().catch(console.warn); }
}
export const todos = () => lista;
export const uno = (id) => lista?.find((c) => c.id === id) ?? null;
export const miembrosDe = (id) => miembros.filter((m) => m.contador_id === id);
export function valorDe(c) {
  if (c.tipo === 'competicion') return cuentaDe(c, miId());
  let v = c.valor;
  for (const p of pendientes.values()) if (p.contador === c.id) v += p.delta;
  v += cola.sumas(c.id).length;
  return Math.max(0, v);
}

// Competiciones -----------------------------------------------------------
export const esCompeticion = (c) => c?.tipo === 'competicion';
export const participantesDe = (id) => participantes.filter((p) => p.contador_id === id);
export const participa = (c, u = miId()) => participantes.some((p) => p.contador_id === c.id && p.usuario_id === u);
export function estadoDe(c) {
  const e = estados[c.id];
  if (!e?.actual) return e ?? null;
  // Sin cobertura no llega el estado nuevo: al acabar la noche, o al empezar otra, se pasa aqui.
  const a = e.actual, dia = 864e5, pasan = Math.floor((Date.now() - new Date(a.desde)) / dia), h = +new Date(a.hasta) + Math.max(0, pasan) * dia;
  if (pasan > 0) {
    const clave = new Date(`${a.clave}T12:00:00Z`);
    clave.setUTCDate(clave.getUTCDate() + pasan);
    estados[c.id] = { ...e, participantes: e.participantes.map((p) => ({ ...p, actual: 0 })),
      actual: { clave: clave.toISOString().slice(0, 10), desde: new Date(+new Date(a.desde) + pasan * dia).toISOString(), hasta: new Date(h).toISOString(), en_curso: Date.now() < h } };
  } else if (a.en_curso && Date.now() >= h) estados[c.id] = { ...e, actual: { ...a, en_curso: false } };
  return estados[c.id];
}
const enElPeriodo = (c, t) => { const a = estadoDe(c)?.actual; return !!a && t >= new Date(a.desde) && t < new Date(a.hasta); };
// 'actual' (el periodo en curso) o 'total' (el historico); por defecto, lo que toca ahora.
export const vistaDe = (c) => (c.periodo !== 'ninguno' && estadoDe(c)?.actual?.en_curso ? 'actual' : 'total');
export const nombrePeriodo = (c, mayus = false) => {
  const t = c.periodo === 'dia' ? 'hoy' : 'esta noche';
  return mayus ? t[0].toUpperCase() + t.slice(1) : t;
};
// Cuentas de cada participante en una vista, con las sumas aun sin confirmar, de mayor a menor.
export function cuentas(c, vista = vistaDe(c)) {
  const est = estadoDe(c);
  const m = new Map(participantesDe(c.id).map((p) => [p.usuario_id, { usuario: p.usuario_id, n: 0, unido: p.unido_en }]));
  for (const p of est?.participantes ?? []) if (m.has(p.usuario)) m.get(p.usuario).n = vista === 'actual' ? p.actual : p.total;
  for (const p of pendientes.values()) {
    if (p.contador !== c.id || !m.has(p.para) || (vista === 'actual' && !p.ahora)) continue;
    m.get(p.para).n = Math.max(0, m.get(p.para).n + p.delta);
  }
  const yo = m.get(miId());
  if (yo) yo.n += cola.sumas(c.id).filter((x) => vista !== 'actual' || enElPeriodo(c, x.pulsado)).length;
  return [...m.values()].sort((a, b) => b.n - a.n || new Date(a.unido) - new Date(b.unido));
}
export const cuentaDe = (c, u, vista) => cuentas(c, vista).find((x) => x.usuario === u)?.n ?? 0;
export const lider = (c, vista) => { const l = cuentas(c, vista)[0]; return l && l.n > 0 ? l : null; };
// El widget es una imagen fija: del tema se lleva los colores.
const colores = (c) => { const t = temaDe(c); return t ? { color_fondo: t.fondo, color_numero: t.numero } : {}; };
function paraWidget(c) {
  if (!esCompeticion(c)) return {};
  const vista = vistaDe(c), l = lider(c, vista);
  return { valor: cuentaDe(c, miId(), vista), participo: participa(c), vista, clave: estadoDe(c)?.actual?.clave ?? null,
    lider_nombre: l ? nombreDe(l.usuario) : null, lider_valor: l?.n ?? 0, lider_soy_yo: l?.usuario === miId() };
}
export async function unirme(c) {
  await pedir(sb.from('contador_participantes').insert({ contador_id: c.id, usuario_id: miId() }));
  await refrescar();
}
export async function salir(c) {
  await pedir(sb.from('contador_participantes').delete().eq('contador_id', c.id).eq('usuario_id', miId()));
  await refrescar();
}
// Corregir: se quita el ultimo +1 de esa persona (en el periodo en curso si se mira ese periodo).
export async function quitarUltima(c, u = miId(), vista = vistaDe(c)) {
  const sinMandar = u === miId() && cola.sumas(c.id).filter((x) => vista !== 'actual' || enElPeriodo(c, x.pulsado)).at(-1);
  if (sinMandar) return deshacer(c, { id: sinMandar.id, delta: 1, para: u });
  let q = sb.from('contador_entradas').select('id, periodo, para').eq('contador_id', c.id).eq('para', u).eq('tipo', 'suma');
  if (vista === 'actual') q = q.eq('periodo', estadoDe(c)?.actual?.clave);
  const [e] = await pedir(q.order('creado_en', { ascending: false }).limit(1));
  if (!e) { aviso(vista === 'actual' ? `No hay ningún +1 ${nombrePeriodo(c)}.` : 'No hay ningún +1 que quitar.'); return null; }
  return deshacer(c, { id: e.id, delta: 1, para: u, periodo: e.periodo });
}
function ajustarEstado(c, para, periodo, d) {
  const p = estadoDe(c)?.participantes.find((x) => x.usuario === para);
  if (!p) return;
  p.total += d;
  if (periodo && periodo === estadoDe(c).actual?.clave) p.actual += d;
}
export const esMio = (c) => c.creador === miId();
// La campana: avisarme cuando sumen. Si no la he tocado, solo en los que he creado yo (igual que en el servidor).
export const sigue = (c) => sigo.find((s) => s.contador_id === c.id)?.sigue ?? esMio(c);
export async function seguir(c, si) {
  await pedir(sb.rpc('contador_seguir', { c: c.id, si }));
  sigo = [...sigo.filter((s) => s.contador_id !== c.id), { contador_id: c.id, sigue: si }];
  copia.tocada('contadores');
  copia.guardar('contadores', { lista, miembros, participantes, sigo, estados, orden });
  emitir();
}
export const gestiona = (c) => esMio(c);
export const puedeSumar = (c) => (c.tipo === 'competicion' ? participa(c) : gestiona(c) || (c.visibilidad === 'grupo' && c.grupo_permiso === 'sumar')
  || (c.visibilidad === 'personas' && miembrosDe(c.id).some((m) => m.usuario_id === miId() && m.permiso === 'sumar')));

export const origen = (c) => (c.visibilidad === 'grupo' ? 'grupo' : esMio(c) ? 'mio' : 'compartido');
export function procedencia(c, n = miembrosDe(c.id).length) {
  if (c.visibilidad === 'grupo') return { texto: 'Del grupo', icono: 'grupo' };
  if (c.visibilidad === 'privado') return { texto: 'Tuyo · privado', icono: 'privado' };
  return esMio(c) ? { texto: `Compartido con ${n}`, icono: 'persona' }
    : { texto: `Compartido por ${nombreDe(c.creador)}`, icono: 'persona' };
}
// Contadores fijados en el inicio de cada persona (en su perfil, igual en todos sus dispositivos).
export const fijadosEnInicio = () => yo()?.inicio_contadores ?? [];
export const fijadoEnInicio = (id) => fijadosEnInicio().includes(id);
export async function fijarEnInicio(id, si) {
  const ahora = fijadosEnInicio().filter((x) => x !== id && (!lista || lista.some((c) => c.id === x)));
  if (si && ahora.length >= 12) throw new Error('Como mucho 12 fijados en el inicio.');
  await pedir(sb.from('usuarios').update({ inicio_contadores: si ? [...ahora, id] : ahora }).eq('id', miId()));
  await refrescarGente();
}
export const sujeto = (c) => persona(c.sujeto_usuario)?.nombre ?? c.sujeto_texto ?? null;

export async function cargarCache() {
  await cola.cargar();
  if (lista) return;
  const g = await copia.leer('contadores');
  if (g && !lista) { ({ lista, miembros, participantes = [], sigo = [], estados = {}, orden = [] } = g); emitir(); }
}
export function refrescar(dado) {
  cargando ??= (async () => {
    try {
      const antes = vez, r = await copia.traer('contadores', dado);
      if (r === undefined) return;
      ({ lista, miembros, participantes, sigo } = r); estados = r.estados ?? {};
      if (!ordenando && antes === vez) orden = r.orden ?? []; else copia.tocada('contadores');
      colocar();
      copia.guardar('contadores', { lista, miembros, participantes, sigo, estados, orden });
      copia.podar('contador-', lista.map((c) => c.id));
      emitir();
      avisarWidgets();
    } finally { cargando = null; }
  })();
  return cargando;
}
// Un unico canal para toda la herramienta, abierto mientras alguien mire.
const miradas = new Set();
let parar = null;
export function enDirecto(f) {
  miradas.add(f);
  parar ??= escuchar('marcadores', [], async () => {
    if (cargando) await cargando.catch(() => {}); // esa lectura pudo empezar antes del cambio
    await refrescar().catch(console.warn);
    miradas.forEach((g) => g());
  }, { difusion: true, espera: 800 });
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); parar = null; } };
}

// Todo lo que no es un +1 mio va en fila, detras de los +1 que ya se puedan mandar.
const enFila = (f) => { const r = fila.then(() => cola.mandar()).then(f); fila = r.catch(() => {}); return r; };
// Lo que ha quedado apuntado en el servidor pasa a la cuenta de aqui.
function asentar(e, delta, tipo) {
  copia.tocada('contadores');
  const k = uno(e.contador_id);
  if (k && esCompeticion(k)) { k.valor += delta; ajustarEstado(k, e.para, e.periodo, delta); }
  else if (k) {
    if (tipo === 'suma') k.valor += 1; else if (e.valor !== null) k.valor = e.valor;
    if (tipo === 'reinicio') { k.desde = e.creado_en; k.record_segundos = Math.max(k.record_segundos ?? 0, e.racha_segundos); }
  }
  if (k) k.ultima_en = e.creado_en;
  avisarWidgets();
}
cola.alPoner((e, x) => { asentar(e, 1, 'suma'); if (x.fallo) setTimeout(() => refrescar().catch(console.warn), 300); }); // con retraso ha podido cambiar mas cosas
cola.alCambiar(emitir);

// Apunta una entrada. Las sumas se ven al momento. Mis +1 aguantan sin cobertura (cola.js); "guardado" es que ya estan a salvo.
export function apuntar(c, tipo, extra = {}) {
  const id = crypto.randomUUID();
  const delta = { suma: 1, resta: -1 }[tipo] ?? 0;
  const para = esCompeticion(c) ? extra.para ?? miId() : null;
  if (tipo === 'suma' && (!para || para === miId())) return { id, delta, para, contador: c, ...cola.meter(c, id) };
  if (delta) { pendientes.set(id, { contador: c.id, delta, para, ahora: vistaDe(c) === 'actual' }); emitir(); }
  const promesa = enFila(async () => {
    try {
      const e = await pedir(sb.from('contador_entradas').insert({ id, contador_id: c.id, tipo, ...extra }).select().single());
      asentar(e, delta, tipo);
      return e;
    } catch (e) { aviso(mensaje(e)); throw e; }
    finally { pendientes.delete(id); emitir(); }
  });
  promesa.catch(() => {});
  return { id, delta, promesa, guardado: promesa, para };
}
export async function deshacer(c, { id, delta, para = null, periodo, promesa }) {
  if (await cola.quitar(id)) return; // no habia llegado
  const marca = `quitar-${id}`;
  // En una competicion, una suma recien apuntada cuenta en el periodo en curso.
  const ahora = periodo !== undefined ? !!periodo && periodo === estadoDe(c)?.actual?.clave : vistaDe(c) === 'actual';
  if (delta) { pendientes.set(marca, { contador: c.id, delta: -delta, para, ahora }); emitir(); }
  return enFila(async () => {
    try {
      if (promesa) await promesa.catch(() => {});
      const quitadas = await pedir(sb.from('contador_entradas').delete().eq('id', id).select('id, para, periodo'));
      const k = uno(c.id);
      copia.tocada('contadores');
      if (quitadas.length && k) { k.valor -= delta; if (esCompeticion(k)) ajustarEstado(k, quitadas[0].para, quitadas[0].periodo, -delta); }
      avisarWidgets();
    } catch (e) { aviso(mensaje(e)); throw e; }
    finally { pendientes.delete(marca); emitir(); }
  });
}
// Competiciones: apuntar una olvidada en una noche ya cerrada (el plazo lo mira el servidor). id: el mismo si se reintenta.
export async function anotarTarde(c, { id, noche, minuto, texto, imagen }) {
  await pedir(sb.rpc('contador_anotar_tarde', { c: c.id, noche, minuto, nota: texto, imagen, id }));
  await refrescar();
}
// Las noches en las que aun se puede.
export const tardias = (c) => (participa(c) && !c.archivado ? (estadoDe(c)?.tardias ?? []).filter((t) => Date.now() < new Date(t.limite)) : []);
// "Foto siempre" es del contador, pero cada uno puede apagarsela.
export const sinFoto = (c) => (yo()?.contadores_sin_foto ?? []).includes(c.id);
export const fotoSiempre = (c) => !!c.foto_siempre && !sinFoto(c);
export async function ponerSinFoto(c, si) {
  const ahora = (yo()?.contadores_sin_foto ?? []).filter((x) => x !== c.id && (!lista || lista.some((k) => k.id === x)));
  await pedir(sb.from('usuarios').update({ contadores_sin_foto: si ? [...ahora, c.id] : ahora }).eq('id', miId()));
  await refrescarGente();
}
export const anotar = (id, cambios) => pedir(sb.from('contador_entradas').update(cambios).eq('id', id).select().single());

export async function guardar(d, gente) {
  await pedir(sb.rpc('guardar_contador', { d, miembros: gente }));
  await refrescar();
}
export async function archivar(id, archivado) {
  await pedir(sb.from('contadores').update({ archivado }).eq('id', id));
  await refrescar();
}
export async function eliminar(id) {
  await pedir(sb.from('contadores').delete().eq('id', id));
  copia.tocada('contadores');
  lista = lista?.filter((c) => c.id !== id) ?? null;
  emitir();
  refrescar().catch(console.warn);
}

// Lo de su pantalla, junto: las ultimas entradas (seis) y sus estadisticas o rachas. undefined si no ha cambiado.
export const detalle = (id) => copia.traer(`contador-${id}`);
export const entradas = (id, cuantas) =>
  pedir(sb.from('contador_entradas').select('*').eq('contador_id', id).order('creado_en', { ascending: false }).limit(cuantas));
export const rachas = (id) =>
  pedir(sb.from('contador_entradas').select('*').eq('contador_id', id).eq('tipo', 'reinicio').order('creado_en', { ascending: false }));
export const estadisticas = (id) =>
  pedir(sb.rpc('contador_estadisticas', { c: id, zona: Intl.DateTimeFormat().resolvedOptions().timeZone }));
