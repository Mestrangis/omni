// Los +1 que aun no han llegado al servidor. Cada uno se guarda en el movil antes de mandarlo y no se borra hasta que el
// servidor lo confirma: aguanta sin cobertura y con la app cerrada, y se manda al abrirla, al volver o al recuperar la red.
// Lo mismo con su comentario y su foto. El servidor (contador_sumar) recibe cuanto hace que se pulso, para que cuente a su
// hora, y el id, para no apuntarlo dos veces. Va en su propia base: vaciar la cache no lo toca.
//
// Cada uno: { id, usuario, contador, titulo, pulsado (ms), estado, texto, foto: { datos, tipo }, foto_url, intentado, fallo }
//   estado: 'suma' (por mandar), 'puesta' (ya esta; falta el comentario o la foto), 'quitar' (se deshizo cuando quiza ya
//   habia llegado) o 'caducada' (mas de 48 horas: hay que decidir que se hace con el).
// Los widgets de Android usan este mismo contrato (Cola.java). Ademas, los que esperan aqui se le pasan a ella: si la app se
// cierra, los manda al volver la conexion. Con el mismo id, da igual que lleguen por los dos lados.
import { sb, pedir, miId, mensaje } from '../../core/nube.js';
import { comoMucho } from '../../core/espera.js';
import { alCambiarPlano, enPrimerPlano } from '../../core/vida.js';
import { falta, retraso } from '../../core/calma.js';
import { aviso, elegir, fecha } from '../../core/ui.js';
import { Widgets } from '../../core/widgets.js';

let bd = null;
function almacen(modo, f) {
  bd ??= new Promise((ok, mal) => {
    const p = indexedDB.open('omni-cola', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('sumas', { keyPath: 'id' });
    p.onsuccess = () => ok(p.result);
    p.onerror = () => mal(p.error);
  });
  return bd.then((b) => new Promise((ok, mal) => {
    const t = b.transaction('sumas', modo), p = f(t.objectStore('sumas'));
    t.oncomplete = () => ok(p.result);
    t.onerror = t.onabort = () => mal(t.error);
  }));
}
// Si el navegador no deja guardar, se sigue con lo que hay en la memoria. En fila, para que no se pise lo mas nuevo.
let escribiendo = Promise.resolve();
const escribir = (f) => { escribiendo = escribiendo.then(() => comoMucho(3000, almacen('readwrite', f))).catch((e) => console.warn('cola', e)); return escribiendo; };

const todos = new Map(); // id -> el +1; aqui estan tambien los de otra cuenta que haya entrado en este movil
const esperan = new Map(); // id -> { ok, mal } de quien lo ha apuntado en esta visita
const oyentes = new Set(), puestas = new Set(), acabadas = new Set();
const emitir = () => oyentes.forEach((f) => f());
const alta = (s) => (f) => { s.add(f); return () => s.delete(f); };
export const alCambiar = alta(oyentes);
export const alPoner = alta(puestas); // f(fila, x): el servidor ya lo tiene
export const alAcabar = alta(acabadas); // f(id): ya estan tambien el comentario y la foto

const mios = () => { const yo = miId(); return [...todos.values()].filter((x) => x.usuario === yo).sort((a, b) => a.pulsado - b.pulsado); };
export const tiene = (id) => todos.has(id);
// Los que cuentan en mi pantalla y todavia no estan en el servidor.
export const sumas = (contador) => mios().filter((x) => x.contador === contador && x.estado === 'suma');
// Los que ademas llevan la marca de "pendiente": sin red o con un intento fallido (con cobertura no da tiempo a verla).
export const pendientes = (contador) => sumas(contador).filter((x) => x.fallo || !navigator.onLine);
export const caducadas = (contador) => mios().filter((x) => x.contador === contador && x.estado === 'caducada');

const guardar = (x) => { pasar(); return escribir((a) => a.put(x)); };
const borrar = (x) => { todos.delete(x.id); pasar(); return escribir((a) => a.delete(x.id)); };

// Con cobertura el +1 llega antes de este segundo y no hay nada que pasarle.
let relojMovil = 0, pasados = '[]';
function pasar(ya = false) {
  if (!Widgets) return;
  clearTimeout(relojMovil);
  if (!ya) { relojMovil = setTimeout(() => pasar(true), 1000); return; }
  const l = mios().filter((x) => x.estado === 'suma'), lista = l.map((x) => ({ id: x.id, contador: x.contador, pulsado: x.pulsado, nota: x.texto })), s = JSON.stringify(lista);
  if (s === pasados) return;
  pasados = s;
  for (const x of l) if (!x.intentado) { x.intentado = true; escribir((a) => a.put(x)); } // desde ahora puede haber llegado por el otro lado
  Widgets.pendientes({ lista }).catch(() => {});
}
// Los +1 de los widgets que han pasado mas de 48 horas sin enviarse: se deciden aqui, como los demas.
async function recoger() {
  const r = await Widgets?.caducadas().catch(() => null);
  for (const x of r?.lista ?? []) {
    if (todos.has(x.id)) continue;
    const n = { id: x.id, usuario: x.usuario, contador: x.contador, titulo: '', pulsado: x.pulsado, estado: 'caducada', texto: null, foto: null, foto_url: null, intentado: true, fallo: false };
    todos.set(n.id, n);
    await guardar(n);
  }
  if (r?.lista?.length) emitir();
}

// Apunta un +1 mio. guardado: ya esta a salvo en el movil. promesa: el servidor lo tiene (sin cobertura puede tardar horas);
// si se deshace antes, da null.
export function meter(c, id) {
  const x = { id, usuario: miId(), contador: c.id, titulo: c.titulo, pulsado: Date.now(), estado: 'suma', texto: null, foto: null, foto_url: null, intentado: false, fallo: false };
  todos.set(id, x);
  const promesa = new Promise((ok, mal) => { esperan.set(id, { ok, mal }); });
  promesa.catch(() => {});
  const guardado = guardar(x);
  guardado.then(mandar);
  emitir();
  return { guardado, promesa };
}
// El comentario y la foto (un Blob) de un +1 recien apuntado, haya llegado o no.
export async function completar(c, id, { texto, foto }) {
  const x = todos.get(id) ?? { id, usuario: miId(), contador: c.id, titulo: c.titulo, pulsado: Date.now(), estado: 'puesta', texto: null, foto: null, foto_url: null, intentado: true, fallo: false };
  if (x.estado === 'quitar') return;
  const datos = foto && { datos: await foto.arrayBuffer(), tipo: foto.type };
  if (texto) x.texto = texto;
  if (datos) { x.foto = datos; x.foto_url = null; x.fotoMal = 0; }
  todos.set(id, x);
  await guardar(x);
  mandar();
}
// Deshacer. Devuelve false si no esta aqui: entonces ya esta en el servidor y se borra como cualquiera.
export async function quitar(id) {
  const x = todos.get(id);
  if (!x || x.estado === 'puesta') { if (x) await borrar(x); return false; }
  if (x.intentado && x.estado === 'suma') { x.estado = 'quitar'; x.foto = null; await guardar(x); mandar(); } else if (x.estado !== 'quitar') await borrar(x);
  esperan.get(id)?.ok(null); esperan.delete(id);
  emitir();
  return true;
}
export async function descartar(id) { const x = todos.get(id); if (x) { await borrar(x); emitir(); } }
export const fotoDe = (x) => x.foto && new Blob([x.foto.datos], { type: x.foto.tipo });

// Mandar ------------------------------------------------------------------------------------------------------------
// Solo se da por perdido lo que el servidor rechaza con uno de estos codigos; todo lo demas es de la red o pasajero.
const RECHAZO = /^(P0001|2[23]\w{3})$/, PLAZO = 'PU048';
let corriendo = null, otra = false, reloj = 0, malas = 0;
export function mandar() {
  if (corriendo) { otra = true; return corriendo; }
  clearTimeout(reloj);
  corriendo = (async () => {
    let bien = true;
    try {
      await cargar();
      do { otra = false; if (mios().some((x) => x.estado !== 'caducada')) bien = await enExclusiva(pasada); } while (otra && bien);
    } catch (e) { bien = false; console.warn('cola', e); } finally { corriendo = null; }
    if (bien) malas = 0;
    else if (enPrimerPlano() && mios().length) reloj = setTimeout(mandar, Math.max(falta(), retraso(++malas, 5000)));
  })();
  return corriendo;
}
// Con dos pestanas abiertas, de una en una.
const enExclusiva = (f) => (navigator.locks ? navigator.locks.request('omni-cola', f) : f());
const falla = (x) => { x.fallo = true; emitir(); return guardar(x); };

// Devuelve false si se ha quedado a medias por la red.
async function pasada() {
  const cola = mios(), yo = miId();
  if (!navigator.onLine) { for (const x of cola) if (x.estado === 'suma' && !x.fallo) await falla(x); return false; }
  const { data } = await sb.auth.getSession();
  if (data.session?.user.id !== yo) { for (const x of cola) if (x.estado === 'suma' && !x.fallo) await falla(x); return false; }
  for (const x of cola) {
    if (!todos.has(x.id)) continue;
    if (x.estado === 'suma' && !(await sumar(x))) return false;
    if (x.estado === 'quitar') {
      try { await pedir(sb.from('contador_entradas').delete().eq('id', x.id)); await borrar(x); emitir(); acabadas.forEach((f) => f(x.id)); } catch { return false; }
    }
  }
  // Los comentarios y las fotos, despues de todos los +1: una foto que no sube no los para.
  for (const x of cola) if (x.estado === 'puesta' && todos.has(x.id) && !(await rematar(x))) return false;
  return true;
}
async function sumar(x) {
  const texto = x.texto;
  x.intentado = true;
  await guardar(x); // si se cierra la app a mitad del envio, al deshacerlo hay que mirar tambien en el servidor
  if (x.estado !== 'suma') return true;
  let fila;
  try { fila = await pedir(sb.rpc('contador_sumar', { c: x.contador, id: x.id, hace: Math.max(0, Math.round(Date.now() - x.pulsado)), nota: texto })); } catch (e) {
    if (x.estado !== 'suma') return true; // se ha deshecho mientras tanto
    if (e?.code === PLAZO) { await caducar(x); return true; }
    if (!RECHAZO.test(e?.code ?? '')) { await falla(x); return false; }
    await borrar(x);
    esperan.get(x.id)?.mal(e); esperan.delete(x.id);
    emitir();
    aviso(`${x.titulo}: el +1 no se ha podido apuntar. ${mensaje(e)}`);
    return true;
  }
  if (x.estado !== 'suma') return true;
  x.estado = 'puesta';
  if (x.texto === texto && (!texto || fila?.texto)) x.texto = null; // si lo mando antes el movil, iba sin el
  puestas.forEach((f) => f(fila, x));
  if (!x.texto && !x.foto) await borrar(x); else await guardar(x);
  esperan.get(x.id)?.ok(fila); esperan.delete(x.id);
  emitir();
  return true;
}
async function rematar(x) {
  const { texto, foto } = x;
  try {
    if (foto && !x.foto_url) { x.foto_url = await (await import('../../core/imagenes.js')).subir(fotoDe(x), () => {}); await guardar(x); }
    const cambios = { ...(texto && { texto }), ...(x.foto_url && { imagen_url: x.foto_url }) };
    if (todos.has(x.id) && Object.keys(cambios).length) await pedir(sb.from('contador_entradas').update(cambios).eq('id', x.id).select('id'));
  } catch (e) {
    const rechazada = RECHAZO.test(e?.code ?? '');
    if (!rechazada && (!navigator.onLine || /conexión/.test(mensaje(e)) || (x.fotoMal = (x.fotoMal ?? 0) + 1) < 5)) { await guardar(x); return false; }
    await borrar(x);
    aviso(`${x.titulo}: el +1 está apuntado, pero ${foto ? 'la foto' : 'el comentario'} no se ha podido guardar. ${mensaje(e)}`);
    acabadas.forEach((f) => f(x.id));
    return true;
  }
  if (x.texto !== texto || x.foto !== foto) { otra = true; return true; } // ha cambiado mientras se mandaba
  await borrar(x);
  if (foto) aviso('Foto guardada.');
  acabadas.forEach((f) => f(x.id));
  return true;
}

// Mas de 48 horas ----------------------------------------------------------------------------------------------------
async function caducar(x) {
  x.estado = 'caducada';
  await guardar(x);
  esperan.get(x.id)?.ok(null); esperan.delete(x.id);
  emitir();
  avisarCaducadas();
}
// La noche (aun con margen) en la que cae.
export const nocheDe = (x, tardias) => (tardias ?? []).find((t) => x.pulsado >= new Date(t.desde) && x.pulsado < new Date(t.hasta) && Date.now() < new Date(t.limite)) ?? null;
let avisando = false;
async function avisarCaducadas() {
  if (avisando) return;
  avisando = true;
  try {
    for (const x of mios().filter((y) => y.estado === 'caducada')) {
      let estado;
      try { estado = await pedir(sb.rpc('competiciones_estado', { ids: [x.contador] })); } catch { return; } // otra vez sera
      if (!x.titulo) x.titulo = (await pedir(sb.from('contadores').select('titulo').eq('id', x.contador)).catch(() => null))?.[0]?.titulo ?? 'Un contador';
      const noche = nocheDe(x, estado?.[x.contador]?.tardias);
      const que = await elegir({ titulo: 'Un +1 sin enviar', texto: `El de «${x.titulo}» (${fecha(x.pulsado)}) ha pasado más de 48 horas sin conexión y ya no se apunta solo.${noche ? ' Todavía se puede anotar a mano.' : ' El plazo para anotarlo a mano también ha terminado.'}`,
        opciones: noche ? [{ id: 'mano', nombre: 'Anotarlo a mano', clase: 'principal' }, { id: 'fuera', nombre: 'Descartarlo', clase: 'peligro' }] : [{ id: 'fuera', nombre: 'Entendido', clase: 'principal' }] });
      if (que === 'fuera' || !noche) await descartar(x.id);
      else if (que === 'mano') { location.hash = `#/contadores/${x.contador}`; return; } // alli sale la noche y la hora ya puestas
    }
  } finally { avisando = false; }
}

// Arranque -----------------------------------------------------------------------------------------------------------
let cargada = null;
export const cargar = () => (cargada ??= comoMucho(3000, almacen('readonly', (a) => a.getAll())).then((l) => {
  for (const x of l ?? []) if (!todos.has(x.id)) todos.set(x.id, x);
  if (l?.length) emitir();
}).catch((e) => { console.warn('cola', e); }));
let arrancada = false;
export async function arrancar() {
  if (arrancada) return mandar();
  arrancada = true;
  addEventListener('online', () => { malas = 0; mandar(); });
  addEventListener('offline', emitir);
  alCambiarPlano((v) => { if (v) { malas = 0; mandar(); recoger().then(() => { if (mios().some((x) => x.estado === 'caducada')) avisarCaducadas(); }); } else { clearTimeout(reloj); pasar(true); } });
  await mandar();
  await recoger();
  if (mios().some((x) => x.estado === 'caducada')) avisarCaducadas();
}
