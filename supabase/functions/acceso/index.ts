// Acceso con nombre y codigo de 4 cifras.
// La contrasena real de Supabase Auth es un HMAC del codigo con un secreto del servidor:
// asi el codigo solo se puede probar a traves de esta funcion, que limita los intentos.
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const primera = (json?: string) => (json ? (Object.values(JSON.parse(json))[0] as string) : undefined);
const SECRETA = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? primera(Deno.env.get('SUPABASE_SECRET_KEYS'))!;
const PUBLICA = Deno.env.get('SUPABASE_ANON_KEY') ?? primera(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'))!;
const sinSesion = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_BASE, SECRETA, sinSesion);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
class Aviso extends Error {}

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function texto(v: unknown, campo: string, max = 60): string {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Aviso(`Revisa el campo ${campo}.`);
  return v.trim();
}
function codigoValido(v: unknown): string {
  if (typeof v !== 'string' || !/^\d{4}$/.test(v)) throw new Aviso('El código son 4 cifras.');
  return v;
}
async function nuevoCodigo(v: unknown) {
  const c = codigoValido(v);
  if (c === '1234' || /^(\d)\1{3}$/.test(c)) throw new Aviso('Ese código es demasiado fácil. Elige otro.');
  return c;
}

async function contrasena(id: string, codigo: string) {
  const { data, error } = await admin.from('secretos').select('pimienta').single();
  if (error) throw error;
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(data.pimienta),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const firma = await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode(`${id}:${codigo}`));
  return Array.from(new Uint8Array(firma), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function intento(clave: string, max: number, minutos: number) {
  const { data, error } = await admin.rpc('apuntar_intento', { p_clave: clave, p_max: max, p_minutos: minutos });
  if (error) throw error;
  if (data > 0) {
    const min = Math.ceil(data / 60);
    const espera = min >= 60 ? `${Math.ceil(min / 60)} h` : `${min} min`;
    throw new Aviso(`Demasiados intentos. Prueba otra vez en ${espera}.`);
  }
}
const olvidar = (clave: string) => admin.rpc('olvidar_intentos', { p_clave: clave });

async function normal(nombre: string): Promise<string> {
  const { data, error } = await admin.rpc('normalizar_nombre', { t: nombre });
  if (error) throw error;
  return data;
}

async function abrirSesion(email: string, password: string) {
  const { data, error } = await createClient(URL_BASE, PUBLICA, sinSesion).auth.signInWithPassword({ email, password });
  if (error || !data.session) return null;
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}

async function correoDe(id: string) {
  const { data, error } = await admin.auth.admin.getUserById(id);
  if (error || !data.user?.email) throw error ?? new Error('usuario sin correo');
  return data.user.email;
}

async function quienSoy(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const { data } = await admin.auth.getUser(token);
  if (!data.user) throw new Aviso('Vuelve a entrar.');
  const { data: yo } = await admin.from('usuarios').select('*').eq('id', data.user.id).single();
  if (!yo?.activo) throw new Aviso('Tu cuenta está desactivada.');
  return yo;
}

async function comoAdmin(req: Request, objetivo: unknown) {
  const yo = await quienSoy(req);
  if (!yo.es_admin) throw new Aviso('Solo el admin puede hacer esto.');
  const id = texto(objetivo, 'usuario');
  const { data: otro } = await admin.from('usuarios').select('*').eq('id', id).single();
  if (!otro) throw new Aviso('Esa persona ya no existe.');
  return { yo, otro };
}

// deno-lint-ignore no-explicit-any
// Queda en el registro de moderacion. Si no se puede apuntar, lo hecho, hecho esta.
async function apuntar(quien: string, accion: string, otro: { id: string; nombre: string }, ido = false) {
  const { error } = await admin.from('mod_registro').insert({ admin: quien, accion, titulo: otro.nombre, persona: ido ? null : otro.id, persona_nombre: otro.nombre });
  if (error) console.error(error);
}

const acciones: Record<string, (c: any, req: Request, ip: string) => Promise<unknown>> = {
  async entrar(c, _req, ip) {
    const norm = await normal(texto(c.nombre, 'nombre'));
    const codigo = codigoValido(c.codigo);
    await intento(`ip:${ip}`, 40, 15);
    await intento(`nombre:${norm}`, 6, 15);
    const mal = new Aviso('Nombre o código incorrectos.');
    const { data: u } = await admin.from('usuarios').select('id, activo').eq('nombre_norm', norm).maybeSingle();
    if (!u) throw mal;
    const sesion = await abrirSesion(await correoDe(u.id), await contrasena(u.id, codigo));
    if (!u.activo) throw new Aviso('Tu cuenta está desactivada. Habla con el admin.');
    if (!sesion) throw mal;
    await olvidar(`nombre:${norm}`);
    return { sesion };
  },

  async registrar(c, _req, ip) {
    const nombre = texto(c.nombre, 'nombre', 24);
    if (nombre.length < 2) throw new Aviso('El nombre es demasiado corto.');
    const codigo = await nuevoCodigo(c.codigo);
    await intento(`registro:${ip}`, 10, 30);
    const { data: aj, error: ea } = await admin.from('ajustes').select('clave_grupo, registros_abiertos').single();
    if (ea) throw ea;
    if (!aj.registros_abiertos) throw new Aviso('Los registros están cerrados. Habla con el admin.');
    const clave = texto(c.clave, 'clave del grupo');
    if (clave.toLowerCase() !== aj.clave_grupo.trim().toLowerCase()) throw new Aviso('La clave del grupo no es esa.');
    const norm = await normal(nombre);
    const { data: ya } = await admin.from('usuarios').select('id').eq('nombre_norm', norm).maybeSingle();
    if (ya) throw new Aviso('Ya hay alguien con ese nombre.');

    const id = crypto.randomUUID();
    const base = norm.replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'persona';
    const email = `${base}.${id.slice(0, 8)}@usuarios.invalid`;
    const password = await contrasena(id, codigo);
    const { error } = await admin.auth.admin.createUser({ id, email, password, email_confirm: true });
    if (error) throw error;
    const { error: ep } = await admin.rpc('crear_perfil', { p_id: id, p_nombre: nombre });
    if (ep) {
      await admin.auth.admin.deleteUser(id);
      if (ep.code === '23505') throw new Aviso('Ya hay alguien con ese nombre.');
      throw ep;
    }
    return { sesion: await abrirSesion(email, password) };
  },

  async cambiar_codigo(c, req) {
    const yo = await quienSoy(req);
    await intento(`cambio:${yo.id}`, 6, 15);
    const email = await correoDe(yo.id);
    if (!(await abrirSesion(email, await contrasena(yo.id, codigoValido(c.actual))))) {
      throw new Aviso('El código actual no es ese.');
    }
    const password = await contrasena(yo.id, await nuevoCodigo(c.nuevo));
    const { error } = await admin.auth.admin.updateUserById(yo.id, { password });
    if (error) throw error;
    await olvidar(`cambio:${yo.id}`);
    return { sesion: await abrirSesion(email, password) };
  },

  async resetear_codigo(c, req) {
    const { yo, otro } = await comoAdmin(req, c.usuario);
    const password = await contrasena(otro.id, await nuevoCodigo(c.nuevo));
    const { error } = await admin.auth.admin.updateUserById(otro.id, { password });
    if (error) throw error;
    await olvidar(`nombre:${otro.nombre_norm}`);
    await olvidar(`cambio:${otro.id}`);
    await apuntar(yo.id, 'codigo', otro);
    return { ok: true };
  },

  async activar(c, req) {
    const { yo, otro } = await comoAdmin(req, c.usuario);
    if (yo.id === otro.id) throw new Aviso('No puedes desactivarte a ti mismo.');
    const activo = c.activo === true;
    const { error } = await admin.from('usuarios').update({ activo }).eq('id', otro.id);
    if (error) throw error;
    const { error: eb } = await admin.auth.admin.updateUserById(otro.id, { ban_duration: activo ? 'none' : '876000h' });
    if (eb) throw eb;
    await apuntar(yo.id, activo ? 'activar' : 'desactivar', otro);
    return { ok: true };
  },

  async eliminar(c, req) {
    const { yo, otro } = await comoAdmin(req, c.usuario);
    if (yo.id === otro.id) throw new Aviso('No puedes eliminarte a ti mismo.');
    const { error } = await admin.auth.admin.deleteUser(otro.id);
    if (error) throw error;
    await apuntar(yo.id, 'eliminar', otro, true);
    return { ok: true };
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const cuerpo = await req.json().catch(() => ({}));
    const accion = Object.hasOwn(acciones, cuerpo?.accion) ? acciones[cuerpo.accion] : null;
    if (!accion) return json({ error: 'Petición desconocida.' }, 400);
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'sin-ip';
    return json(await accion(cuerpo, req, ip));
  } catch (e) {
    if (e instanceof Aviso) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Algo ha fallado en el servidor. Prueba otra vez.' }, 500);
  }
});
