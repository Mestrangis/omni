// Cliente de Supabase, funcion de acceso y avisos en directo.
import { SUPABASE_URL, SUPABASE_CLAVE } from '../config.js';

const GUARDA = 'omni-sesion';
export const sb = window.supabase.createClient(SUPABASE_URL || 'http://localhost', SUPABASE_CLAVE || 'sin-configurar', {
  auth: { storageKey: GUARDA, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

// Sincrono, para pintar al instante aunque no haya red.
export function miId() {
  try { return JSON.parse(localStorage.getItem(GUARDA))?.user?.id ?? null; } catch { return null; }
}

export async function acceso(accion, datos = {}) {
  let r;
  const { data } = await sb.auth.getSession();
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/acceso`, {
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

export const mensaje = (e) =>
  !navigator.onLine || /fetch|network/i.test(e?.message ?? '') ? 'No hay conexión. Prueba otra vez.'
    : e?.code === '42501' ? 'No tienes permiso para hacer esto.'
      : e?.message || 'Algo ha fallado. Prueba otra vez.';

// Llama a f (agrupando rafagas) cuando cambia alguna tabla, al volver a la app o al recuperar la red.
export function escuchar(nombre, tablas, f) {
  let t, primera = true;
  const aviso = () => { clearTimeout(t); t = setTimeout(f, 250); };
  const canal = sb.channel(nombre);
  for (const table of tablas) canal.on('postgres_changes', { event: '*', schema: 'public', table }, aviso);
  canal.subscribe((estado) => {
    if (estado !== 'SUBSCRIBED') return;
    if (!primera) aviso(); // reconexion: puede haberse perdido algo
    primera = false;
  });
  const visible = () => { if (!document.hidden) aviso(); };
  document.addEventListener('visibilitychange', visible);
  window.addEventListener('online', aviso);
  return () => {
    clearTimeout(t);
    document.removeEventListener('visibilitychange', visible);
    window.removeEventListener('online', aviso);
    sb.removeChannel(canal);
  };
}
