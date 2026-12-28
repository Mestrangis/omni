// Cliente de Supabase, funcion de acceso y avisos en directo.
import { SUPABASE_URL, SUPABASE_CLAVE } from '../config.js';
import { enPrimerPlano, alCambiarPlano } from './vida.js';
import { anotar } from './red.js';
import * as calma from './calma.js';
import * as actividad from './actividad.js';

const GUARDA = 'omni-sesion';
// En la app de Android la sesion vive tambien en el almacen cifrado nativo, compartido con el widget de
// Contadores: asi los dos usan siempre el ultimo token y ninguno se queda con uno ya rotado.
// localStorage se mantiene como copia para leer el id al instante (miId).
const Sesion = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.registerPlugin('Sesion') : null;
const almacen = Sesion && {
  async getItem(k) {
    try {
      const { valor } = await Sesion.leer({ clave: k });
      if (valor != null) { if (localStorage.getItem(k) !== valor) localStorage.setItem(k, valor); return valor; }
    } catch { /* sin almacen nativo: se usa la copia */ }
    const l = localStorage.getItem(k);
    if (l != null) Sesion.poner({ clave: k, valor: l }).catch(() => {});
    return l;
  },
  async setItem(k, v) { localStorage.setItem(k, v); await Sesion.poner({ clave: k, valor: v }).catch(() => {}); },
  async removeItem(k) { localStorage.removeItem(k); await Sesion.poner({ clave: k, valor: null }).catch(() => {}); },
};
if (Sesion && SUPABASE_URL) Sesion.configurar({ url: SUPABASE_URL, anon: SUPABASE_CLAVE }).catch(() => {});
// Una peticion que no contesta no puede dejar una pantalla esperando para siempre.
// De paso se sabe si hay red: una respuesta, aunque sea un error, dice que si.
const conLimite = async (url, o = {}) => {
  // La libreria insiste con la sesion cada pocas decimas: si la base esta atascada, que espere.
  if (calma.falta() && String(url).includes('grant_type=refresh_token')) await calma.duerme(Math.min(calma.falta(), 10e3));
  const corte = o.signal ? null : new AbortController(), t = corte && setTimeout(() => corte.abort(new DOMException('timed out', 'TimeoutError')), 25000);
  const fin = actividad.apuntar({ ...actividad.clase(url, o.method), cortar: corte && (() => corte.abort()) });
  try { const r = await fetch(url, corte ? { ...o, signal: corte.signal } : o); anotar(true); calma.anotar(r.status < 500 && r.status !== 429); return r; }
  catch (e) { clearTimeout(t); if (e?.name === 'TypeError') anotar(false); if (e?.name !== 'AbortError') calma.anotar(false); throw e; }
  finally { fin(); }
};
export const sb = window.supabase.createClient(SUPABASE_URL || 'http://localhost', SUPABASE_CLAVE || 'sin-configurar', {
  global: { fetch: conLimite },
  db: { retry: false }, // de serie repite cada lectura fallida a los 1, 2 y 4 s, todos los moviles igual
  realtime: { reconnectAfterMs: (n) => calma.retraso(n, 1000, 30e3) },
  auth: { storageKey: GUARDA, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, ...(almacen ? { storage: almacen } : {}) },
});

// Sin red y con la sesion caducada, signOut no termina: se quita a mano.
export async function olvidarSesion() { if (almacen) await almacen.removeItem(GUARDA); else localStorage.removeItem(GUARDA); }

// Sincrono, para pintar al instante aunque no haya red.
export function miId() {
  try { return JSON.parse(localStorage.getItem(GUARDA))?.user?.id ?? null; } catch { return null; }
}

// Llama a una funcion del servidor. Los errores llegan ya escritos para ensenarlos.
export const funcion = (nombre, accion, datos) => actividad.seguir(llamar(nombre, accion, datos), nombre, accion === 'estado' ? 'lee' : /^(sugerir|famoso|limpiar)$/.test(accion) ? 'callada' : 'hace'); // la IA ya cuenta por donde va
async function llamar(nombre, accion, datos = {}) {
  let r;
  const { data } = await sb.auth.getSession();
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/${nombre}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', apikey: SUPABASE_CLAVE,
        Authorization: `Bearer ${data.session?.access_token ?? SUPABASE_CLAVE}`,
      },
      body: JSON.stringify({ accion, ...datos }),
    });
  } catch { throw new Error('No hay conexión. Prueba otra vez.'); }
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(cuerpo.error ?? 'Algo ha fallado. Prueba otra vez.');
  return cuerpo;
}
export async function acceso(accion, datos = {}) {
  const cuerpo = await funcion('acceso', accion, datos);
  if (cuerpo.sesion) {
    const { error } = await sb.auth.setSession(cuerpo.sesion);
    if (error) throw error;
  }
  return cuerpo;
}

// Lanza el error de una consulta en vez de devolverlo.
export async function pedir(consulta) {
  const { data, error } = await consulta;
  if (error) throw error;
  return data;
}

// Texto para el usuario a partir de cualquier error (red, sesion, permisos o el mensaje de la base de datos).
export function mensaje(e) {
  const m = e?.message ?? '';
  if (!navigator.onLine || /fetch|network|load failed|timed? ?out|abort/i.test(m)) return 'No hay conexión. Prueba otra vez.';
  if (e?.code === 'PGRST301' || e?.code === 'PGRST303' || /jwt|token.*(expired|invalid)|refresh token/i.test(m)) {
    sb.auth.refreshSession().catch(() => {});
    return 'La sesión ha caducado. Prueba otra vez; si sigue, sal y vuelve a entrar.';
  }
  if (e?.code === '42501') return 'No tienes permiso para hacer esto.';
  if (/^[\x00-\x7F]*$/.test(m) && /error|invalid|violat|duplicate|null value|syntax/i.test(m)) return 'Algo ha fallado. Prueba otra vez.';
  return m || 'Algo ha fallado. Prueba otra vez.';
}

// Llama a f (agrupando rafagas) cuando cambia alguna tabla, al volver a la app o al recuperar la red.
// En segundo plano el canal se cierra; al volver se abre otra vez y se refresca.
// Con difusion, en vez de mirar tablas oye los avisos privados que manda el servidor ("algo ha cambiado"), que ya vienen contados.
// Si no paran de llegar cambios, se avisa como mucho una vez cada tantos ms (cada), y el ultimo no se pierde.
// filtro: solo esas filas (p. ej. `id=eq.${id}`). espera: ms que se agrupan los cambios. importa(cambio): si es que no, no se avisa.
// Con el inicio delante, al volver a la app no pregunta cada canal: lo trae todo junto core/carga.js (relevar).
let relevo = null;
export const relevar = (f) => { relevo = f; };
export const relevado = () => !!relevo?.();
// Con todos abriendo la app o saliendo de una partida a la vez, seis canales por movil encima de las consultas atascan la base.
// Por eso: con el inicio delante se conectan de uno en uno y tras una espera al azar, y al
// irse de una pantalla su canal sigue conectado unos segundos por si se vuelve.
let siguiente = 0;
export function repartir(ms) { siguiente = Math.max(siguiente, Date.now() + ms * (0.3 + Math.random())); }
const enTurno = () => { const ahora = Date.now(), ms = Math.max(0, siguiente - ahora); siguiente = Math.max(siguiente, ahora) + (relevado() ? 300 + Math.random() * 300 : 0); return relevado() ? ms : 0; };
const dormidos = new Map(); // canales sin nadie mirando, a punto de cerrarse
const quitar = (c) => { clearTimeout(c.fin); if (dormidos.get(c.nombre) === c) dormidos.delete(c.nombre); sb.removeChannel(c.canal).catch(() => {}); };
export function escuchar(nombre, tablas, f, { filtro, espera = 250, cada = 2500, difusion = false, importa } = {}) {
  let t = null, c = null, turno = 0, ultimo = -Infinity, oido = -Infinity;
  const aviso = () => { oido = performance.now(); programar(); };
  // Con difusion, el servidor calla un rato tras cada aviso: si el ultimo acaba de llegar, hay que volver a mirar despues.
  const programar = () => { if (t) return; t = setTimeout(() => { t = null; ultimo = performance.now(); if (difusion && ultimo - oido < espera) programar(); f(); }, Math.max(calma.falta() + espera * (1 + Math.random()), ultimo + cada * (1 + Math.random() * 0.3) - performance.now())); }; // con algo de azar, para que no pregunten todos los moviles a la vez
  const oye = (x) => { if (!importa || !x || importa(x)) aviso(); };
  const abrir = () => {
    if (c || turno) return;
    const d = dormidos.get(nombre);
    if (d) { // aun estaba conectado
      clearTimeout(d.fin); dormidos.delete(nombre); c = d; c.oye = oye;
      if (c.algo) aviso();
      return;
    }
    const ms = enTurno();
    if (ms) turno = setTimeout(() => { turno = 0; conectar(); }, ms); else conectar();
  };
  const conectar = () => {
    let primera = true;
    const yo = c = { nombre, oye, algo: false };
    const llega = (x) => { if (yo.oye) yo.oye(x); else yo.algo = true; };
    yo.canal = difusion ? sb.channel(nombre, { config: { private: true } }).on('broadcast', { event: 'cambio' }, () => llega()) : sb.channel(nombre);
    for (const table of tablas) yo.canal.on('postgres_changes', { event: '*', schema: 'public', table, ...(filtro && { filter: filtro }) }, llega);
    yo.canal.subscribe((estado) => {
      if (estado !== 'SUBSCRIBED') return;
      if (!primera) llega(); // reconexion: puede haberse perdido algo
      primera = false;
    });
  };
  const cerrar = (ya) => {
    clearTimeout(turno); turno = 0;
    const d = c;
    c = null;
    if (!d) return;
    d.oye = null; d.algo = false;
    if (ya) return quitar(d);
    dormidos.set(nombre, d);
    d.fin = setTimeout(quitar, 5000 + Math.random() * 10e3, d);
  };
  const plano = (v) => { if (v) { abrir(); if (!relevado()) aviso(); } else { clearTimeout(t); t = null; cerrar(true); } };
  const red = () => { if (enPrimerPlano() && !relevado()) aviso(); };
  if (enPrimerPlano()) abrir();
  const baja = alCambiarPlano(plano);
  window.addEventListener('online', red);
  return () => { clearTimeout(t); baja(); window.removeEventListener('online', red); cerrar(); };
}

alCambiarPlano((v) => { if (!v) [...dormidos.values()].forEach(quitar); });
// Al irse: se corta el socket de Realtime y la renovacion de la sesion. Al volver se reanuda.
alCambiarPlano((v) => {
  if (v) sb.auth.startAutoRefresh().catch(() => {});
  else { sb.auth.stopAutoRefresh().catch(() => {}); setTimeout(() => { if (!enPrimerPlano()) sb.realtime.disconnect(); }, 0); }
});
