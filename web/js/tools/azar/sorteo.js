// ¿Quien paga? / ¿Quien va?: se van eliminando uno a uno hasta que queda el elegido.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { vibrar } from '../../core/ui.js';
import * as gentes from '../../core/gente.js';
import { avatar } from '../../core/gente.js';
import { volver } from '../../app.js';
import { cabecera, jugadores, barajar, botonPublicar, publicar, tinta } from './piezas.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const TEXTOS = {
  paga: { titulo: '¿Quién paga?', verbo: 'Paga', empezar: 'A ver quién paga', publica: (n, k) => `ha sorteado quién paga entre ${k}: paga ${n}` },
  va: { titulo: '¿Quién va?', verbo: 'Va', empezar: 'A ver quién va', publica: (n, k) => `ha sorteado quién va entre ${k}: va ${n}` },
};

export function montar(raiz, modo) {
  const T = TEXTOS[modo], j = jugadores();
  let fase = 'elegir', ronda = null, publicado = false, vivo = true, tm = 0;

  function dibujar() {
    if (!vivo) return;
    if (fase === 'elegir') {
      const n = j.lista().length;
      return pintar(raiz, html`<div class="pagina az">${cabecera(T.titulo)}
        <p class="suave">Marca quién entra en el sorteo. Por defecto, los que están hoy.</p>
        ${j.pintar()}
        <button class="boton principal" data-empezar ${n < 2 ? 'disabled' : ''}>${n < 2 ? 'Hacen falta al menos dos' : `${T.empezar} (${n})`}</button></div>`);
    }
    const fin = fase === 'fin', g = ronda.orden.at(-1);
    pintar(raiz, html`<div class="pagina az">${cabecera(T.titulo)}
      <div class="az-final${fin ? ' listo' : ''}" aria-live="polite">${fin ? html`${ponerCara(g, 96)}<span class="etiqueta">${T.verbo}</span><b>${g.texto}</b>` : html`<span class="suave">Quedan ${ronda.orden.length - ronda.fuera.size}</span>`}</div>
      <div class="az-cuadro">${ronda.lista.map((p) => html`<div class="az-ficha${ronda.fuera.has(p.id) ? ' fuera' : ''}${fin && p.id === g.id ? ' elegido' : ''}" data-id="${p.id}">${ponerCara(p, 52)}<span>${p.texto}</span></div>`)}</div>
      ${fin && html`<div class="az-acciones"><button class="boton principal" data-otra>${comun('reiniciar', 18)}Otra vez</button>${botonPublicar(publicado)}
        <button class="boton secundario" data-cambiar>Cambiar quién juega</button></div>`}</div>`);
  }
  const ponerCara = (p, t) => p.persona ? avatar(p.persona, t, true)
    : html`<span class="avatar vivo" aria-hidden="true" style="width:${t}px;height:${t}px;font-size:${Math.round(t * 0.4)}px;background:${p.color};color:${tinta(p.color)}">${[...p.texto][0]?.toLocaleUpperCase('es')}</span>`;

  function empezar() {
    const lista = j.lista();
    if (lista.length < 2) return;
    ronda = { lista, orden: barajar(lista), fuera: new Set() };
    fase = 'jugando'; publicado = false;
    dibujar();
    const n = lista.length, paso = quieto.matches ? 220 : Math.max(380, Math.min(900, 5200 / n));
    const siguiente = (k) => {
      if (!vivo) return;
      if (k >= n - 1) { fase = 'fin'; vibrar(70); return dibujar(); }
      const p = ronda.orden[k];
      ronda.fuera.add(p.id);
      vibrar(12);
      raiz.querySelector(`.az-ficha[data-id="${CSS.escape(p.id)}"]`)?.classList.add('fuera');
      const quedan = raiz.querySelector('.az-final .suave');
      if (quedan) quedan.textContent = `Quedan ${n - ronda.fuera.size}`;
      // Los dos ultimos, con mas suspense.
      tm = setTimeout(() => siguiente(k + 1), k >= n - 3 ? paso * 1.8 : paso);
    };
    tm = setTimeout(() => siguiente(0), quieto.matches ? 200 : 700);
  }

  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/azar');
    if (fase === 'jugando') return;
    if (fase === 'elegir' && j.pulsar(e)) return dibujar();
    if (t('[data-empezar]') || t('[data-otra]')) return empezar();
    if (t('[data-cambiar]')) { fase = 'elegir'; return dibujar(); }
    if (t('[data-publicar]')) {
      const nombres = ronda.lista.length;
      publicado = await publicar(t('[data-publicar]'), modo, T.publica(ronda.orden.at(-1).texto, `${nombres} personas`)) || publicado;
    }
  };
  const anadir = (e) => { if (e.target.matches('[data-anade]')) { e.preventDefault(); if (j.anadir(e.target)) { dibujar(); raiz.querySelector('[data-anade] input')?.focus(); } } };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', anadir);
  dibujar();
  const q = gentes.alCambiar(() => fase === 'elegir' && dibujar());
  return () => { vivo = false; clearTimeout(tm); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', anadir); q(); };
}
