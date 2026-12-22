// Copia de seguridad diaria. Solo contesta al repositorio privado de las copias, que se identifica con el pase temporal (OIDC)
// que firma GitHub en cada ejecucion: no hay ninguna clave guardada. Lo que sale va cifrado; la clave que lo abre no esta aqui.
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5';

const REPO = '1507802661', PUBLICA = 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEA0xH6MC4mYtJM1ntgC6tBUYZSlkOyRc84g71OPEfJcArKIo2AI2q80qIEevY9O0Fq+yQx+v0EKrK9dAaBBrpg4lowcXHhFqv8l/HtgqqybGaw/3IpLcbc4tT7Lgscc3jBrRx27juVW2jeQ9/6c7NEy3ZXje+/eJ9biFiqX1YpZIfE4mAkuEZIcvoMy9HYbxv7OEUy3Ih2Fym43uxsavzKaNbiYtmnn5fpjT4jv0mPuKvyuF8PpwhuitiFUgHVELibBMFVxXXLu7/rqECy8XDlGFkm88dOH/mLNtC6H/qcHEkDGFrGlj1xNn6Lro590jQPft/vwQGv6sXFhdE0I7nuz/bC2cIjz5MQGdHHzHyXWD3vyBT/+9VFVMyB7ITTDAVCGo+Noh4ybAMl0skt1/5iyHsSVsVJv04pallMLv+PK9m38wba4lplf0oxldfmK6OMsvn4wq/H6oDx2zGMVy6pqwcgMEiiVQJlKboRl6/fSZt0ZMc5yP+awQeNikkF5UjNfxYn7Q878lzYB2iHq6WFLcF/MaL31eUWPKF0FDgTVBnrEdzpFE7u/j683zerV0yJ2muK2vii1Qjg7ZWW4XG7AuHMIlaM253v3Tf70v0+kDgLOe+xKY/tCJcT6XpbXTLTJEeuuE7NvkPonGYfikGoK1Jx26SUfD3DKW1/Ni6Hk3MCAwEAAQ==';
const EMISOR = 'https://token.actions.githubusercontent.com', JWKS = createRemoteJWKSet(new URL(`${EMISOR}/.well-known/jwks`));
const primera = (json?: string) => (json ? (Object.values(JSON.parse(json))[0] as string) : undefined);
const SECRETA = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? primera(Deno.env.get('SUPABASE_SECRET_KEYS'))!;
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function rpc(f: string, cuerpo: unknown) {
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${f}`, {
    method: 'POST', headers: { apikey: SECRETA, Authorization: `Bearer ${SECRETA}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${f}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r;
}
async function permitido(req: Request) {
  try {
    const { payload: p } = await jwtVerify(req.headers.get('x-pase') ?? '', JWKS, { issuer: EMISOR, audience: 'putedex-copias' });
    return p.repository_id === REPO && p.ref === 'refs/heads/main' && ['schedule', 'workflow_dispatch'].includes(String(p.event_name));
  } catch { return false; }
}
// Mismo formato que lee scripts/copias.mjs.
async function hacer() {
  const r = await rpc('copia_datos', {});
  const claro = new Uint8Array(await new Response(r.body!.pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const publica = await crypto.subtle.importKey('spki', Uint8Array.from(atob(PUBLICA), (c) => c.charCodeAt(0)), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const clave = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
  const cerrada = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publica, clave));
  const aes = await crypto.subtle.importKey('raw', clave, 'AES-GCM', false, ['encrypt']);
  const datos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, claro));
  const b = new Uint8Array(19 + cerrada.length + datos.length);
  b.set(new TextEncoder().encode('PTDX1'));
  new DataView(b.buffer).setUint16(5, cerrada.length);
  b.set(cerrada, 7); b.set(iv, 7 + cerrada.length); b.set(datos, 19 + cerrada.length);
  return new Response(b, { headers: { 'Content-Type': 'application/octet-stream', 'x-suma': hex(await crypto.subtle.digest('SHA-256', b)) } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' || !(await permitido(req))) return json({ error: 'No.' }, 403);
  try {
    const c = await req.json().catch(() => ({}));
    if (c.accion === 'hacer') return await hacer();
    if (c.accion === 'anotar') { await rpc('copia_anotar', { ok: c.ok === true, archivo: c.archivo ?? null, bytes: c.bytes ?? null, filas: null, detalle: c.detalle ?? null }); return json({ ok: true }); }
    return json({ error: 'Petición desconocida.' }, 400);
  } catch (e) {
    console.error('copia', String(e));
    return json({ error: 'No se ha podido.' }, 500);
  }
});
