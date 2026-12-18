// Hoja para marcar un pago hecho: importe (se puede cambiar) y como se ha pagado.
import { html, crear } from '../../core/html.js';
import { abrirCapa } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { avatar, nombreDe } from '../../core/gente.js';
import * as datos from './datos.js';
import { icono, FLECHA, METODOS } from './piezas.js';

// x: { de, a, importe }. tope: lo maximo que se puede apuntar entre esas dos personas. Al guardarlo llama a hecho().
export function marcarPago(g, x, tope, hecho) {
  const pago = x.de === miId(), otro = nombreDe(pago ? x.a : x.de);
  let metodo = 'bizum', ocupado = false;
  const el = crear(html`<div class="velo cu-velo"><section class="hoja cu-hoja" role="dialog" aria-modal="true" aria-label="Marcar pago hecho"><span class="cu-tirador"></span>
    <div class="cu-entre">${avatar(x.de, 52)}${FLECHA(40)}${avatar(x.a, 52)}</div>
    <p class="cu-quien">${pago ? `Has pagado a ${otro}` : `${otro} te ha pagado`}</p>
    <label class="cu-importe medio"><input inputmode="decimal" autocomplete="off" aria-label="Importe" value="${datos.paraCampo(x.importe)}"><span>\u20ac</span></label>
    <div class="cu-como"><span>¿Cómo?</span><div class="cu-chips" role="radiogroup" aria-label="Cómo se ha pagado">${METODOS.map(([id, n]) => html`<button type="button" role="radio" data-metodo="${id}" aria-checked="${String(id === metodo)}">${n}</button>`)}</div></div>
    <p class="cu-nota">${icono('campana', 16)}<span>${otro} recibe un aviso. Si no es la cantidad exacta, toca el importe para cambiarlo. Aquí solo se apunta: el dinero lo enviáis vosotros.</span></p>
    <p class="cu-error" role="alert" hidden></p>
    <button type="button" class="cu-btn" data-marcar>${icono('hecho', 18)}Marcar como pagado</button></section></div>`);
  const campo = el.querySelector('input'), err = el.querySelector('.cu-error'), capa = abrirCapa(el);
  const ancho = () => { campo.style.width = `${Math.max(1, campo.value.length)}ch`; };
  ancho();
  campo.addEventListener('input', () => { ancho(); err.hidden = true; });
  campo.addEventListener('focus', () => campo.select());
  el.addEventListener('click', async (e) => {
    const t = (q) => e.target.closest(q), mal = (m) => { err.textContent = m; err.hidden = false; };
    if (e.target === el || t('.cu-tirador')) return ocupado || capa.cerrar();
    if (t('[data-metodo]')) {
      metodo = t('[data-metodo]').dataset.metodo;
      return el.querySelectorAll('[data-metodo]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.metodo === metodo)));
    }
    const b = t('[data-marcar]');
    if (!b || ocupado) return;
    const importe = datos.leerEuros(campo.value);
    if (!importe) return mal('Escribe el importe, por ejemplo 23,50.');
    if (importe > tope) return mal(`Como mucho, ${datos.euros(tope)}: es lo que queda pendiente.`);
    ocupado = b.disabled = true;
    try { await datos.pagar(g, { de: x.de, a: x.a, importe, metodo }); capa.cerrar(); hecho(); } catch (z) {
      mal(mensaje(z)); datos.ponerAlDia(g).catch(() => {});
    } finally { ocupado = b.disabled = false; }
  });
}
