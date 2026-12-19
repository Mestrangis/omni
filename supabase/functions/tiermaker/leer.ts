// Lee una plantilla publica de TierMaker con una descarga normal. Si la web no la da (pide demostrar que no eres un robot,
// falla o ha cambiado), no se insiste ni se disimula: se dice por que y la app ensena el plan B (guardar la pagina a mano).
export type Plantilla = { titulo: string; tiers: { nombre: string; color: string | null }[]; imagenes: { url: string; nombre: string }[] };
export type Fallo = { plan_b: 'bloqueo' | 'no_existe' | 'error' | 'cambio' } | ({ plan_b: 'sin_imagenes' } & Plantilla);
const MAX = 4_000_000, SITIO = /^(?:www\.)?tiermaker\.com$/;

// De cualquier direccion de una plantilla, la de crearla. null si no lo es.
export function direccion(t: string): string | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(t.trim()) ? t.trim() : `https://${t.trim()}`); } catch { return null; }
  const p = u.pathname.split('/').filter(Boolean), slug = p[0] === 'create' ? p[1] : p[0] === 'categories' ? p[2] : undefined;
  return SITIO.test(u.hostname) && slug && /^[\w-]{3,150}$/.test(slug) ? `https://tiermaker.com/create/${slug}` : null;
}
const texto = (t = '') => t.replace(/<[^>]*>/g, ' ').replace(/&#0?39;|&apos;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const atributo = (e: string, n: string) => texto(e.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find((x) => x !== undefined));

export function extraer(html: string, base: string): Plantilla {
  const titulo = texto(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? html.match(/<title>([\s\S]*?)<\/title>/i)?.[1])
    .replace(/\s*-\s*TierMaker$/i, '').replace(/^Create an? /i, '').replace(/\s+Tier ?List(?:\s+Maker)?$/i, '');
  const tiers = [...html.matchAll(/<div([^>]*\bclass="[^"]*\blabel-holder\b[^"]*"[^>]*)>([\s\S]*?)<\/div>/gi)]
    .map((m) => ({ nombre: texto(m[2]), color: m[1].match(/background(?:-color)?:\s*(#[0-9a-f]{6})/i)?.[1] ?? null })).filter((t) => t.nombre);
  const vistas = new Set<string>(), imagenes: Plantilla['imagenes'] = [];
  for (const [e] of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = atributo(e, 'data-src') || atributo(e, 'src');
    if (!/\/template_images\//.test(src)) continue;
    let u: URL;
    try { u = new URL(src, base); } catch { continue; }
    if (u.protocol !== 'https:' || !SITIO.test(u.hostname) || vistas.has(u.href)) continue;
    vistas.add(u.href);
    imagenes.push({ url: u.href, nombre: (atributo(e, 'alt') || atributo(e, 'title')).slice(0, 200) });
  }
  return { titulo, tiers, imagenes };
}

export async function leer(url: string): Promise<Plantilla | Fallo> {
  let r: Response, html: string;
  try {
    r = await fetch(url, { headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(15_000) });
    if (!SITIO.test(new URL(r.url).hostname) || Number(r.headers.get('content-length') ?? 0) > MAX) { await r.body?.cancel(); return { plan_b: 'error' }; }
    html = (await r.text()).slice(0, MAX);
  } catch (e) { console.warn('tiermaker', e); return { plan_b: 'error' }; }
  if (r.headers.get('cf-mitigated') || r.status === 403 || r.status === 429 || /<title>Just a moment/i.test(html)) return { plan_b: 'bloqueo' };
  if (r.status === 404 || r.status === 410) return { plan_b: 'no_existe' };
  if (!r.ok) { console.warn('tiermaker', r.status); return { plan_b: 'error' }; }
  const p = extraer(html, url);
  if (p.imagenes.length) return p;
  // Lo normal hoy: la pagina trae el titulo y las tiers, pero las imagenes las pone despues su propio codigo.
  return p.titulo && p.tiers.length ? { plan_b: 'sin_imagenes', ...p } : { plan_b: 'cambio' };
}
