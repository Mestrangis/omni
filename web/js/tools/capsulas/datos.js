// Datos de Capsulas. De las selladas solo llega que existen: la base de datos no suelta lo de dentro hasta que es la fecha y
// esta persona la ha abierto. Lo de dentro tampoco se guarda en la cache del movil.
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';

let g = null, dentro = new Map(), ultima = '', cargando = null, otra = false;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const listo = () => !!g;
export const todas = () => g?.capsulas ?? [];
export const capsula = (id) => todas().find((c) => c.id === id) ?? null;
export const contenido = (id) => dentro.get(id) ?? null;
export const maxAnos = () => g?.max ?? 5;
export const mia = (c) => c.autor === miId();
export const meAvisa = (id) => !g?.mudas.includes(id);
export const abiertaPorMi = (id) => g?.abiertas[id] ?? null; // cuando
// 'sellada', 'lista' (ha llegado el dia y no la he abierto) o 'abierta'
export const estado = (c) => (abiertaPorMi(c.id) ? 'abierta' : new Date(c.abre) > Date.now() ? 'sellada' : 'lista');
export const vota = (c) => !c.para || c.para.includes(miId());

export async function cargarCache() {
  if (g) return;
  const x = await cache.leer('capsulas');
  if (x && !g) { g = x; emitir(); }
}
// Si llega un cambio mientras se esta pidiendo, se vuelve a pedir.
export function refrescar() {
  if (cargando) { otra = true; return cargando; }
  cargando = (async () => {
    try {
      do {
        otra = false;
        const [capsulas, ap, mudas, aj, cont] = await Promise.all([
          pedir(sb.from('capsulas').select('id, autor, para, creado_en, abre, abierta_en, abierta_por').order('abre')),
          pedir(sb.from('capsulas_aperturas').select('capsula, abierta_en')), pedir(sb.from('capsulas_sin_aviso').select('capsula')),
          pedir(sb.from('capsulas_ajustes').select('max_anos').eq('id', 1).single()), pedir(sb.from('capsulas_contenido').select('*'))]);
        const nuevo = { capsulas, abiertas: Object.fromEntries(ap.map((x) => [x.capsula, x.abierta_en])), mudas: mudas.map((x) => x.capsula), max: aj.max_anos };
        const s = JSON.stringify([nuevo, cont]);
        if (s === ultima) continue;
        ultima = s; g = nuevo; dentro = new Map(cont.map((x) => [x.capsula, x]));
        cache.guardar('capsulas', g);
        emitir();
      } while (otra);
    } finally { cargando = null; }
  })();
  return cargando;
}
// En el PC hay dos pantallas a la vez (lista y capsula): comparten el canal.
let usan = 0, cortar = null;
export function enDirecto() {
  if (!usan++) cortar = escuchar('capsulas', ['capsulas'], () => refrescar().catch(console.warn));
  return () => { if (!--usan) { cortar(); cortar = null; } };
}

const hacer = async (f, d) => { const r = await pedir(sb.rpc(f, d)); await refrescar(); return r; };
export const crear = (d) => hacer('capsula_crear', { d });
export const ponerPara = (c, personas) => hacer('capsula_para', { c, personas }); // null: todo el grupo
export const borrar = (c) => hacer('capsula_borrar', { c });
export const abrir = (c) => hacer('capsula_abrir', { c });
export const votar = (c, n, si) => hacer('capsula_votar', { c, n, si });
export const avisarme = (c, si) => hacer('capsula_avisarme', { c, si });

// Resultado de una prediccion: 'si', 'no', 'empate' o null si nadie ha votado.
export function resultado(p) {
  const v = Object.values(p.v), si = v.filter(Boolean).length, no = v.length - si;
  return { si, no, gana: !v.length ? null : si > no ? 'si' : no > si ? 'no' : 'empate' };
}
