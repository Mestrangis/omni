// Entrada de la herramienta Capsulas (ver tools/manifiesto.js). Claro u oscuro segun la app; en el PC, lista y capsula a la vez.
import { html, pintar, crear } from '../../core/html.js';
import { diferido } from '../../core/diferido.js';
import { reemplazar } from '../../core/rutas.js';
import { segunAncho } from '../../core/pc.js';
import { pedirDatos, aviso } from '../../core/ui.js';
import { icono } from '../../core/iconos.js';
import { sb, pedir, mensaje } from '../../core/nube.js';

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./capsulas.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

let bajada = 0; // por donde iba la lista del PC
// #/capsulas · /nueva · /<capsula>
export function montar(raiz, [a = '']) {
  if (a && a !== 'nueva' && !/^[0-9a-f-]{36}$/.test(a)) { reemplazar('#/capsulas'); return () => {}; }
  const lista = (el, ancho) => diferido(el, () => import('./lista.js'), (m) => m.montar(el, { ancho, elegida: a }));
  const pieza = (el, ancho) => (a === 'nueva' ? diferido(el, () => import('./crear.js'), (m) => m.montar(el, { ancho })) : diferido(el, () => import('./capsula.js'), (m) => m.montar(el, a || null, { ancho })));
  return segunAncho(raiz, (ancho) => {
    if (!ancho) return a ? pieza(raiz, false) : lista(raiz, false);
    const marco = crear(html`<div class="cp cp-pc"><div class="cp-cielo" aria-hidden="true"></div><div class="cp-izq"></div><div class="cp-der"></div></div>`);
    raiz.append(marco);
    const [izq, der] = [marco.querySelector('.cp-izq'), marco.querySelector('.cp-der')], fin = [lista(izq, true), pieza(der, true)];
    // La lista llega un instante despues: se coloca en cuanto tiene altura.
    const ojo = new MutationObserver(() => { if (izq.scrollHeight > izq.clientHeight) { izq.scrollTop = bajada; ojo.disconnect(); } });
    ojo.observe(izq, { childList: true, subtree: true });
    return () => { bajada = izq.scrollTop; ojo.disconnect(); fin.forEach((f) => f()); };
  });
}

export function montarAdmin(el) {
  let n = null, vivo = true;
  const anos = (x) => (x === 1 ? '1 año' : `${x} años`);
  const dibujar = () => vivo && pintar(el, html`<section class="bloque"><h2 class="etiqueta">Cápsulas</h2><div class="panel"><button type="button" class="fila" data-max ${n === null ? 'disabled' : ''}>${icono('editar', 20)}
    <span class="crece">Tiempo máximo cerrada<small>${n === null ? 'Cargando…' : anos(n)}</small></span>${icono('editar', 16)}</button></div></section>`);
  const pulsar = (e) => e.target.closest('[data-max]') && pedirDatos({ titulo: 'Tiempo máximo', texto: 'Cuántos años puede tardar como mucho en abrirse una cápsula nueva. Las que ya hay no cambian.',
    campos: [{ id: 'anos', nombre: 'Años', valor: n, max: 2, ayuda: 'De 1 a 50.' }],
    alEnviar: async (d) => { const v = Number(d.anos); if (!Number.isInteger(v) || v < 1 || v > 50) throw new Error('Pon de 1 a 50 años.'); await pedir(sb.rpc('capsulas_admin_maximo', { anos: v })); n = v; dibujar(); } });
  el.addEventListener('click', pulsar);
  dibujar();
  pedir(sb.from('capsulas_ajustes').select('max_anos').eq('id', 1).single()).then((x) => { n = x.max_anos; dibujar(); }, (e) => aviso(mensaje(e)));
  return () => { vivo = false; el.removeEventListener('click', pulsar); };
}
