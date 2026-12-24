// Cliente de Supabase, funcion de acceso y avisos en directo.
import { SUPABASE_URL, SUPABASE_CLAVE } from '../config.js';
import { enPrimerPlano, alCambiarPlano } from './vida.js';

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
const conLimite = (url, o = {}) => fetch(url, o.signal || !AbortSignal.timeout ? o : { ...o, signal: AbortSignal.timeout(25000) });
export const sb = window.supabase.createClient(SUPABASE_URL || 'http://localhost', SUPABASE_CLAVE || 'sin-configurar', {
  global: { fetch: conLimite },
  auth: { storageKey: GUARDA, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, ...(almacen ? { storage: almacen } : {}) },
});

// Sincrono, para pintar al instante aunque no haya red.
export function miId() {
  try { return JSON.parse(localStorage.getItem(GUARDA))?.user?.id ?? null; } catch { return null; }
}

// Llama a una funcion del servidor. Los errores llegan ya escritos para ensenarlos.
export async function funcion(nombre, accion, datos = {}) {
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
// filtro: solo esas filas (p. ej. `id=eq.${id}`). espera: ms que se agrupan los cambios.
export function escuchar(nombre, tablas, f, { filtro, espera = 250, difusion = false } = {}) {
  let t = null, canal = null, primera = true;
  const aviso = () => { if (difusion && t) return; clearTimeout(t); t = setTimeout(() => { t = null; f(); }, espera * (1 + Math.random())); }; // con algo de azar, para que no pregunten todos los moviles a la vez
  const abrir = () => {
    if (canal) return;
    primera = true;
    canal = difusion ? sb.channel(nombre, { config: { private: true } }).on('broadcast', { event: 'cambio' }, aviso) : sb.channel(nombre);
    for (const table of tablas) canal.on('postgres_changes', { event: '*', schema: 'public', table, ...(filtro && { filter: filtro }) }, aviso);
    canal.subscribe((estado) => {
      if (estado !== 'SUBSCRIBED') return;
      if (!primera) aviso(); // reconexion: puede haberse perdido algo
      primera = false;
    });
  };
  const cerrar = () => { if (canal) { sb.removeChannel(canal).catch(() => {}); canal = null; } };
  const plano = (v) => { if (v) { abrir(); aviso(); } else { clearTimeout(t); t = null; cerrar(); } };
  const red = () => { if (enPrimerPlano()) aviso(); };
  if (enPrimerPlano()) abrir();
  const baja = alCambiarPlano(plano);
  window.addEventListener('online', red);
  return () => { clearTimeout(t); baja(); window.removeEventListener('online', red); cerrar(); };
}

// Al irse: se corta el socket de Realtime y la renovacion de la sesion. Al volver se reanuda.
alCambiarPlano((v) => {
  if (v) sb.auth.startAutoRefresh().catch(() => {});
  else { sb.auth.stopAutoRefresh().catch(() => {}); setTimeout(() => { if (!enPrimerPlano()) sb.realtime.disconnect(); }, 0); }
});
