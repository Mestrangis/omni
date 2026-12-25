// Notificaciones push: se lleva de la cola lo que toca y lo manda a OneSignal. La llama la base de datos (pg_net) con su
// propia clave; el resto son los ajustes del admin. La clave de OneSignal se guarda en "secretos" y no sale nunca de aqui.
import { createClient } from 'npm:@supabase/supabase-js@2';

const primera = (json?: string) => (json ? (Object.values(JSON.parse(json))[0] as string) : undefined);
const SECRETA = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? primera(Deno.env.get('SUPABASE_SECRET_KEYS'))!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SECRETA, { auth: { persistSession: false, autoRefreshToken: false } });
const API = 'https://api.onesignal.com/notifications';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
class Aviso extends Error {}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function ajustes() {
  const { data, error } = await admin.from('secretos').select('onesignal_app, onesignal_clave, push_web, push_secreto').single();
  if (error) throw error;
  return data;
}
const estado = async () => {
  const a = await ajustes();
  const { count } = await admin.from('push_dispositivos').select('id', { count: 'exact', head: true });
  return { hay: !!a.onesignal_clave, app: a.onesignal_app, dispositivos: count ?? 0 };
};

type Mensaje = { ids: string[]; titulo: string; texto: string; ruta: string; origen: string | null; tipo: string; dispositivos: string[] };
// deno-lint-ignore no-explicit-any
async function mandar(a: any, m: Mensaje) {
  let bien = false, fuera: string[] = [];
  try {
    const r = await fetch(API, {
      method: 'POST', signal: AbortSignal.timeout(12_000),
      headers: { 'Content-Type': 'application/json', Authorization: `Key ${a.onesignal_clave}` },
      body: JSON.stringify({
        app_id: a.onesignal_app, target_channel: 'push', include_subscription_ids: m.dispositivos, idempotency_key: m.ids[0],
        headings: { en: m.titulo, es: m.titulo }, contents: { en: m.texto, es: m.texto }, data: { ruta: m.ruta, origen: m.origen },
        web_url: a.push_web + m.ruta, chrome_web_icon: `${a.push_web}icons/putedex-192.png`, chrome_web_badge: `${a.push_web}icons/aviso-96.png`,
        existing_android_channel_id: 'avisos', small_icon: 'ic_stat_onesignal_default', android_accent_color: 'FFC2362B', priority: 10,
        // Los de La caza caducan enseguida: uno que llega tarde ya no sirve.
        ttl: m.tipo === 'juegos-caza' ? 60 : 172800,
      }),
    });
    const d = await r.json().catch(() => ({}));
    bien = r.ok;
    if (Array.isArray(d.errors?.invalid_subscription_ids)) fuera = d.errors.invalid_subscription_ids;
    // Sin nadie suscrito no se crea el mensaje: esos dispositivos ya no valen (se vuelven a apuntar solos al abrir la app).
    else if (r.ok && !d.id) fuera = m.dispositivos;
    if (!r.ok) console.error('onesignal', r.status, JSON.stringify(d.errors ?? d).slice(0, 300));
  } catch (e) { console.error('onesignal', String(e)); }
  const { error } = await admin.rpc('push_hecho', { ids: m.ids, bien, fuera });
  if (error) console.error(error);
  return bien;
}
async function enviar() {
  const a = await ajustes();
  if (!a.onesignal_clave) return { enviados: 0 };
  let enviados = 0;
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    const { data, error } = await admin.rpc('push_tomar');
    if (error) throw error;
    if (!data.length) break;
    for (let i = 0; i < data.length; i += 10) enviados += (await Promise.all(data.slice(i, i + 10).map((m: Mensaje) => mandar(a, m)))).filter(Boolean).length;
  }
  await avisarWidgets(a);
  return { enviados };
}
// Los widgets de Android: un mensaje sin titulo ni texto, que no se ve y solo les dice que pidan sus datos (Avisos.java).
// deno-lint-ignore no-explicit-any
async function avisarWidgets(a: any) {
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    const { data, error } = await admin.rpc('widgets_tomar');
    if (error) return console.error(error);
    if (data.dispositivos.length) {
      try {
        const r = await fetch(API, {
          method: 'POST', signal: AbortSignal.timeout(12_000),
          headers: { 'Content-Type': 'application/json', Authorization: `Key ${a.onesignal_clave}` },
          body: JSON.stringify({ app_id: a.onesignal_app, target_channel: 'push', include_subscription_ids: data.dispositivos, content_available: true,
            data: { widgets: '1' }, collapse_id: 'widgets', priority: 5, ttl: 900 }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) console.error('widgets', r.status, JSON.stringify(d.errors ?? d).slice(0, 300));
      } catch (e) { console.error('widgets', String(e)); }
    }
    // Se le acaba de avisar y ya hay algo mas: se espera a que le vuelva a tocar.
    if (!data.esperan) return;
    if (!vuelta) await new Promise((f) => setTimeout(f, 10_500));
  }
}
// deno-lint-ignore no-explicit-any
async function configurar(c: any) {
  const a = await ajustes(), app = String(c.app ?? '').trim().toLowerCase(), clave = String(c.clave ?? '').trim() || a.onesignal_clave, web = String(c.web ?? '');
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(app)) throw new Aviso('El App ID no tiene buena pinta. Son letras y números separados por guiones.');
  if (!clave) throw new Aviso('Pega la clave (App API Key).');
  if (!/^[\w-]{30,200}$/.test(clave)) throw new Aviso('Esa clave no tiene buena pinta. Cópiala entera, sin espacios.');
  if (!/^https:\/\/[\w.-]+\/[\w/-]*$/.test(web)) throw new Aviso('La dirección de la web no vale.');
  // Se comprueba antes de guardarla, sin mandar nada.
  const r = await fetch(`${API}?app_id=${app}&limit=1`, { headers: { Authorization: `Key ${clave}` }, signal: AbortSignal.timeout(12_000) });
  await r.body?.cancel();
  if (!r.ok) { console.error('onesignal', r.status); throw new Aviso('OneSignal no acepta esa clave para ese App ID.'); }
  if (a.onesignal_app && a.onesignal_app !== app) await admin.from('push_dispositivos').delete().neq('plataforma', ''); // los de otra app no valen
  const { error } = await admin.from('secretos').update({ onesignal_app: app, onesignal_clave: clave, push_web: web, push_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/push` }).eq('id', 1);
  if (error) throw error;
  return estado();
}
async function soloAdmin(req: Request) {
  const { data } = await admin.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''));
  if (!data.user) throw new Aviso('Vuelve a entrar.');
  const { data: yo } = await admin.from('usuarios').select('activo, es_admin').eq('id', data.user.id).single();
  if (!yo?.activo || !yo.es_admin) throw new Aviso('Solo el admin puede hacer esto.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const c = await req.json().catch(() => ({})), k = req.headers.get('x-push-clave');
    if (c?.accion === 'enviar') return k && k === (await ajustes()).push_secreto ? json(await enviar()) : json({ error: 'No.' }, 403);
    await soloAdmin(req);
    if (c?.accion === 'estado') return json(await estado());
    if (c?.accion === 'configurar') return json(await configurar(c));
    if (c?.accion === 'quitar') {
      const { error } = await admin.from('secretos').update({ onesignal_clave: null }).eq('id', 1);
      if (error) throw error;
      return json(await estado());
    }
    throw new Aviso('Petición desconocida.');
  } catch (e) {
    if (e instanceof Aviso) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Algo ha fallado en el servidor. Prueba otra vez.' }, 500);
  }
});
