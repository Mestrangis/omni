// Dados (de 1 a 6) y moneda, con su animacion.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { vibrar } from '../../core/ui.js';
import { volver } from '../../app.js';
import { cabecera, alAzar } from './piezas.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let cuantos = 2; // se recuerda mientras la app este abierta
const PUNTOS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const cara = (n) => html`<span class="az-cara" data-n="${n}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => html`<i class="${PUNTOS[n].includes(p) ? 'si' : ''}"></i>`)}</span>`;

export function montar(raiz, modo) {
  let valores = Array.from({ length: cuantos }, () => alAzar(6) + 1), tirando = false, tm = 0, moneda = null, giros = 0, vivo = true;

  function dibujar() {
    if (modo === 'moneda') {
      return pintar(raiz, html`<div class="pagina az">${cabecera('Moneda')}
        <div class="az-moneda-zona" data-tirar><div class="az-moneda" style="transform:rotateY(${giros * 180}deg)"><span class="cara">Cara</span><span class="cruz">Cruz</span></div></div>
        <div class="az-resultado" aria-live="polite">${moneda && !tirando ? html`<span class="etiqueta">Ha salido</span><b>${moneda}</b>` : html`<span class="suave">${tirando ? 'En el aire…' : 'Toca para lanzar.'}</span>`}</div>
        <button class="boton principal" data-tirar ${tirando ? 'disabled' : ''}>Lanzar la moneda</button></div>`);
    }
    const total = valores.reduce((a, b) => a + b, 0);
    pintar(raiz, html`<div class="pagina az">${cabecera('Dados')}
      <div class="panel fila"><span class="crece"><b>Dados</b><small>De uno a seis</small></span>
        <div class="az-paso"><button class="cuadrado" data-menos aria-label="Un dado menos" ${cuantos <= 1 || tirando ? 'disabled' : ''}>${comun('menos', 18)}</button><b>${cuantos}</b>
        <button class="cuadrado" data-mas aria-label="Un dado más" ${cuantos >= 6 || tirando ? 'disabled' : ''}>${comun('mas', 18)}</button></div></div>
      <div class="az-dados${tirando ? ' tirando' : ''}" data-tirar role="button" aria-label="Tirar los dados">${valores.map((v, i) => html`<span class="az-dado" style="--i:${i}">${cara(v)}</span>`)}</div>
      <div class="az-resultado" aria-live="polite">${tirando ? html`<span class="suave">Rodando…</span>` : cuantos > 1 ? html`<span class="etiqueta">Total</span><b>${total}</b>` : html`<span class="etiqueta">Ha salido</span><b>${valores[0]}</b>`}</div>
      <button class="boton principal" data-tirar ${tirando ? 'disabled' : ''}>Tirar</button></div>`);
  }

  function tirarDados() {
    tirando = true;
    const final = Array.from({ length: cuantos }, () => alAzar(6) + 1), t0 = performance.now(), dura = quieto.matches ? 250 : 900;
    dibujar();
    const paso = () => {
      if (!vivo) return;
      const t = performance.now() - t0;
      if (t >= dura) { valores = final; tirando = false; vibrar(40); return dibujar(); }
      raiz.querySelectorAll('.az-dado').forEach((d) => { d.innerHTML = String(cara(alAzar(6) + 1)); });
      vibrar(5);
      tm = setTimeout(paso, 70 + t / 8);
    };
    paso();
  }
  function lanzarMoneda() {
    tirando = true;
    const sale = alAzar(2); // 0 cara, 1 cruz
    // Varias vueltas completas y acaba en la cara que toca.
    giros += quieto.matches ? 2 : 10;
    if ((giros % 2) !== sale) giros += 1;
    // Se mueve la moneda que ya esta pintada para que la transicion se vea.
    raiz.querySelector('.az-moneda').style.transform = `rotateY(${giros * 180}deg)`;
    const zona = raiz.querySelector('.az-moneda-zona');
    zona.classList.remove('salta'); void zona.offsetWidth; zona.classList.add('salta');
    raiz.querySelector('[data-tirar]').disabled = true;
    raiz.querySelector('.az-resultado').innerHTML = '<span class="suave">En el aire…</span>';
    vibrar(10);
    tm = setTimeout(() => { if (!vivo) return; moneda = sale ? 'Cruz' : 'Cara'; tirando = false; vibrar(40); dibujar(); }, quieto.matches ? 200 : 1600);
  }

  const pulsar = (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/azar');
    if (tirando) return;
    if (t('[data-menos]')) { cuantos = Math.max(1, cuantos - 1); valores = valores.slice(0, cuantos); return dibujar(); }
    if (t('[data-mas]')) { cuantos = Math.min(6, cuantos + 1); valores.push(alAzar(6) + 1); return dibujar(); }
    if (t('[data-tirar]')) return modo === 'moneda' ? lanzarMoneda() : tirarDados();
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  return () => { vivo = false; clearTimeout(tm); raiz.removeEventListener('click', pulsar); };
}
