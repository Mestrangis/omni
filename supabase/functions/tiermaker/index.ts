// Importar una plantilla de TierMaker: devuelve titulo, tiers e imagenes. Las imagenes las copia Cloudinary desde la app
// (subida remota por direccion, con el preset de siempre), una a una, para ver como va y poder repetir la que falle.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { direccion, leer } from './leer.ts';

const primera = (json?: string) => (json ? (Object.values(JSON.parse(json))[0] as string) : undefined);
const SECRETA = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? primera(Deno.env.get('SUPABASE_SECRET_KEYS'))!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SECRETA, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
class Aviso extends Error {}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { data } = await admin.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''));
    if (!data.user) throw new Aviso('Vuelve a entrar.');
    const { data: yo } = await admin.from('usuarios').select('activo').eq('id', data.user.id).single();
    if (!yo?.activo) throw new Aviso('Tu cuenta está desactivada.');
    const c = await req.json().catch(() => ({})), url = typeof c?.url === 'string' ? direccion(c.url.slice(0, 500)) : null;
    if (c?.accion !== 'importar') throw new Aviso('Petición desconocida.');
    if (!url) throw new Aviso('Pega la dirección de una plantilla, como tiermaker.com/create/nombre-123.');
    return json({ url, ...(await leer(url)) });
  } catch (e) {
    if (e instanceof Aviso) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Algo ha fallado en el servidor. Prueba otra vez.' }, 500);
  }
});
