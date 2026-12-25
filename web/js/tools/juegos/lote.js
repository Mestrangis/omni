// Las palabras de ¿Quien soy? de este movil: un lote guardado aqui, del que se saca al momento y sin conexion.
// El servidor reparte lotes distintos a cada movil. Se repone solo cuando quedan pocas, y entonces se le dice cuales han salido
// ("al fondo del bote"). Las que se borran o apartan del bote desaparecen tambien de aqui.
import { miId } from '../../core/nube.js';
import * as datos from './datos.js';

const clave = () => `juegos-lote-${miId()}`;
const leer = () => { try { const x = JSON.parse(localStorage.getItem(clave())); if (x?.movil && Array.isArray(x.palabras) && Array.isArray(x.usadas)) return x; } catch { /* se empieza de cero */ } return { movil: crypto.randomUUID(), palabras: [], usadas: [], lote: 0, en: 0 }; };
const guardar = (x) => { try { localStorage.setItem(clave(), JSON.stringify(x)); } catch (e) { console.warn(e); } };
const pocas = (x) => x.palabras.length <= Math.max(3, Math.floor(x.lote / 4));

let tarea = null;
// Pone al dia el lote. salidas: las de esta partida, para que no vuelvan a salir.
export function reponer(salidas = []) {
  tarea ??= (async () => {
    const x = leer(), usadas = x.usadas.slice(0, 500);
    const r = await datos.lote(x.movil, x.palabras.slice(0, 200).map((p) => p.id), usadas, salidas);
    // Mientras tanto ha podido salir alguna mas.
    const y = leer(), hechas = new Set(usadas), fuera = new Set(y.usadas);
    guardar({ ...y, usadas: y.usadas.filter((u) => !hechas.has(u)), palabras: r.palabras.filter((p) => !fuera.has(p.id)), lote: r.palabras.length, en: Date.now() });
  })().finally(() => { tarea = null; });
  return tarea;
}
export async function alDia(salidas = []) {
  if (navigator.onLine && pocas(leer())) await reponer(salidas);
}
// Quita las que ya no estan en el bote (o llevan tanto aqui que han vuelto a el).
export async function repasar() {
  const { movil, palabras } = leer();
  if (!palabras.length) return alDia();
  const v = await datos.loteVale(movil);
  if (!v) return;
  const vale = new Set(v), antes = new Set(palabras.map((p) => p.id)), y = leer();
  if (y.movil === movil && y.palabras.some((p) => antes.has(p.id) && !vale.has(p.id))) guardar({ ...y, palabras: y.palabras.filter((p) => !antes.has(p.id) || vale.has(p.id)) });
  return alDia();
}
// Saca una al momento, o null si no queda ninguna guardada.
export function sacar(salidas) {
  const x = leer(), p = x.palabras.find((w) => !salidas.includes(w.id));
  if (!p) return null;
  guardar({ ...x, palabras: x.palabras.filter((w) => w.id !== p.id), usadas: [...x.usadas, p.id] });
  return p;
}
export const quedanPocas = () => pocas(leer());
