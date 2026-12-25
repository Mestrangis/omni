// Ultimos avisos (#/avisos): donde se leen los del admin y lo que se ha guardado mientras estaba el "no molestar".
import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { aviso, fecha } from '../core/ui.js';
import { mensaje } from '../core/nube.js';
import * as avisos from '../core/avisos.js';
import * as copia from '../core/copia.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { baldosa } from '../tools/baldosas.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';
import { esperar } from '../core/espera.js';

export function montar(raiz) {
  let vivo = true, l = null, mal = false;
  const de = (a) => HERRAMIENTAS.find((h) => a.tipo.startsWith(`${h.id}-`));
  const dentro = (a) => html`<span class="push-cara">${de(a) ? baldosa(de(a), 36) : icono('campana', 20)}</span><span class="crece"><b>${a.titulo}</b><span class="push-texto">${a.texto}</span><small>${fecha(a.creado_en)}</small></span>`;
  function dibujar() {
    if (!vivo) return;
    pintar(raiz, html`<div class="pagina">${cabeceraDentro('Notificaciones', 'Últimos avisos')}
      ${!l ? html`<p class="vacio">${mal ? 'No se han podido cargar.' : esperar()}</p>` : !l.length ? html`<p class="vacio">Todavía no tienes ninguno.</p>`
        : html`<div class="panel">${l.map((a) => (de(a) ? html`<a class="fila" href="${a.ruta}">${dentro(a)}${icono('adelante', 16)}</a>` : html`<div class="fila">${dentro(a)}</div>`))}</div>`}</div>`);
  }
  const cargar = () => avisos.ultimos().then((x) => { l = x; copia.guardar('avisos', l); dibujar(); }, (x) => { mal = true; dibujar(); aviso(mensaje(x)); });
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/perfil/notificaciones'); };
  raiz.addEventListener('click', pulsar);
  dibujar();
  copia.leer('avisos').then((g) => { if (g && !l) { l = g; dibujar(); } });
  cargar();
  const baja = avisos.alCambiar(cargar);
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); };
}
