// Desempate: una rueda con las opciones empatadas. Lo que sale lo ha elegido ya el servidor; aqui solo se ve girar.
import { html, crear, pintar } from '../../core/html.js';
import { abrirCapa, vibrar } from '../../core/ui.js';
import { icono } from './piezas.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
// ops: [{ id, t, c }]. pedir(): guarda el desempate y dice quien gana.
export async function girar(ops, pedir) {
  const n = ops.length, g = 360 / n;
  const el = crear(html`<div class="velo en-velo en-sorteo"><section role="dialog" aria-modal="true" aria-label="Desempate"><span class="en-aguja" aria-hidden="true"></span>
    <div class="en-rueda" style="background:conic-gradient(${ops.map((o, i) => `${o.c} ${i * g}deg ${(i + 1) * g}deg`).join(', ')})">${ops.map((o, i) => html`<span style="transform:rotate(${(i + 0.5) * g}deg)"><b>${o.t}</b></span>`)}</div>
    <p role="status">Girando…</p><button type="button" class="en-boton sol" hidden>Vale</button></section></div>`);
  const rueda = el.querySelector('.en-rueda'), p = el.querySelector('p'), b = el.querySelector('button');
  let cerrada = false;
  const fin = new Promise((ok) => { const capa = abrirCapa(el, () => { cerrada = true; ok(); }); b.onclick = () => capa.cerrar(); pedir().then(gira, (e) => { capa.cerrar(); throw e; }).catch((e) => ok(Promise.reject(e))); });
  async function gira(id) {
    const i = ops.findIndex((o) => o.id === id), hasta = 360 * 6 - (i + 0.5) * g + (Math.random() - 0.5) * g * 0.6;
    if (!quieto.matches) {
      const a = rueda.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${hasta}deg)` }], { duration: 4200, easing: 'cubic-bezier(.12,.7,.08,1)', fill: 'forwards' });
      await Promise.race([a.finished.catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]);
    }
    rueda.style.transform = `rotate(${hasta}deg)`;
    if (cerrada) return;
    vibrar(40);
    pintar(p, html`${icono('corona', 22)}<b>${ops[i].t}</b>`); p.classList.add('ya'); b.hidden = false; b.focus({ preventScroll: true });
  }
  return fin;
}
