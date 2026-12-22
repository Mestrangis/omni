// Lo comun de los botes (palabras, preguntas y las frases de Bingo): meter con aviso de repetidas y buscar parecidas.
import { aviso, elegir } from '../../core/ui.js';
import { anadir } from './datos.js';

// Mete algo y, si hay algo parecido, pregunta si es lo mismo. Devuelve si se ha anadido; null si se cancela.
export async function meterEnBote(bote, t, { tono = null, oscura = true, forzar = false, extra = null } = {}) {
  const r = await anadir(bote, t, tono, forzar, extra);
  if (r.estado === 'anadida') return true;
  if (r.estado === 'repetida') { aviso('Ya estaba en el bote.'); return false; }
  const que = await elegir({ titulo: `¿Es la misma que «${r.texto}»?`, texto: 'Ya hay algo muy parecido en el bote.', oscura,
    opciones: [{ id: 'si', nombre: 'Sí, es la misma', clase: 'secundario' }, { id: 'no', nombre: 'No, añádela', clase: 'principal' }] });
  if (que === 'no') return meterEnBote(bote, t, { tono, oscura, forzar: true, extra });
  if (que === 'si') { aviso('Pues ya estaba en el bote.'); return false; }
  return null;
}

// Lo mismo que juegos_normal y juegos_parecidas en la base de datos.
export const normal = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  .split(' ').map((p) => p.replace(/^(.{2,})ces$/, '$1z').replace(/^(.{2,}[lnrdj])es$/, '$1').replace(/^(.{3,})s$/, '$1')).join(' ');
function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 9;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
const limite = (n) => (n <= 5 ? 1 : n <= 14 ? 2 : 3);
// Posibles repetidas de una lista de { n: texto normalizado }, como mucho 30.
export function parejas(l) {
  const p = [];
  for (let i = 0; i < l.length && p.length < 30; i++) for (let j = i + 1; j < l.length; j++) if (distancia(l[i].n, l[j].n) <= limite(Math.min(l[i].n.length, l[j].n.length))) p.push([l[i], l[j]]);
  return p;
}
