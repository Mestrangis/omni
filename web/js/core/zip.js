// Los archivos de un .zip, descomprimidos aqui mismo. Cada uno con su ruta dentro del zip, como si fuera una carpeta.
const MAX = 60e6, TOTAL = 1e9;
const roto = () => new Error('No se ha podido abrir ese .zip. Descomprímelo y suelta la carpeta.');
export const esZip = (f) => /\.zip$/i.test(f.name) || /zip-compressed|\/zip$/.test(f.type);
async function inflar(b) {
  if (typeof DecompressionStream === 'undefined') throw roto();
  return new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
}
// { archivos, ilegibles }: lo que no se puede leer (con clave, danado o enorme) no estropea el resto.
export async function abrirZip(zip) {
  const leer = async (de, n) => new DataView(await zip.slice(de, de + n).arrayBuffer());
  const colaDe = Math.max(0, zip.size - 65557), cola = await leer(colaDe, 65557);
  let f = cola.byteLength - 22;
  while (f >= 0 && cola.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw roto();
  const cuantos = cola.getUint16(f + 10, true), tam = cola.getUint32(f + 12, true), de = cola.getUint32(f + 16, true);
  if (de === 0xffffffff || cuantos === 0xffff || de + tam > zip.size) throw roto();
  const d = await leer(de, tam), archivos = [], ilegibles = [];
  let total = 0;
  for (let i = 0, p = 0; i < cuantos && p + 46 <= d.byteLength; i++) {
    if (d.getUint32(p, true) !== 0x02014b50) throw roto();
    const marcas = d.getUint16(p + 8, true), modo = d.getUint16(p + 10, true), dentro = d.getUint32(p + 20, true), fuera = d.getUint32(p + 24, true), largo = d.getUint16(p + 28, true), sitio = d.getUint32(p + 42, true);
    const bytes = new Uint8Array(d.buffer, p + 46, largo);
    let ruta;
    try { ruta = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { ruta = new TextDecoder('latin1').decode(bytes); }
    p += 46 + largo + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    ruta = ruta.replace(/\\/g, '/');
    const nombre = ruta.split('/').pop();
    if (!nombre || nombre[0] === '.' || ruta.startsWith('__MACOSX/')) continue;
    if ((marcas & 1) || (modo !== 0 && modo !== 8) || fuera > MAX || (total += fuera) > TOTAL) { ilegibles.push(nombre); continue; }
    try {
      const c = await leer(sitio, 30), inicio = sitio + 30 + c.getUint16(26, true) + c.getUint16(28, true), b = zip.slice(inicio, inicio + dentro);
      const datos = modo ? await inflar(b) : b;
      if (datos.size !== fuera) throw roto();
      archivos.push(Object.assign(new File([datos], nombre), { ruta: `/${ruta}` }));
    } catch (e) { console.warn(ruta, e); ilegibles.push(nombre); }
  }
  return { archivos, ilegibles };
}
