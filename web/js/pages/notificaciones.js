// Ajustes > Notificaciones (#/perfil/notificaciones): que avisos quiero y el permiso del movil.
import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { aviso } from '../core/ui.js';
import { mensaje } from '../core/nube.js';
import * as avisos from '../core/avisos.js';
import { alCambiarPlano } from '../core/vida.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';

export function montar(raiz) {
  let vivo = true, apagados = null, permiso = null;
  function dibujar() {
    if (!vivo) return;
    pintar(raiz, html`<div class="pagina">${cabeceraDentro('Ajustes', 'Notificaciones')}
      ${permiso && html`<section class="bloque"><h2 class="etiqueta">En este móvil</h2><div class="panel"><button class="fila" data-movil ${permiso === 'si' ? 'disabled' : ''}>${icono('movil', 20)}
        <span class="crece">${permiso === 'si' ? 'Activadas' : 'Activar las notificaciones'}<small>${permiso === 'si' ? 'Con la app cerrada pueden tardar unos 15 minutos o más' : permiso === 'no' ? 'Están bloqueadas: se cambian en los ajustes de Android' : 'Para enterarte con la app cerrada'}</small></span>${permiso !== 'si' && icono('adelante', 16)}</button></div></section>`}
      ${HERRAMIENTAS.map((h) => [h, avisos.TIPOS.filter(([t]) => t.startsWith(`${h.id}-`))]).filter(([, l]) => l.length).map(([h, l]) => html`<section class="bloque"><h2 class="etiqueta">${h.nombre}</h2><div class="panel">${l.map(([t, n, d]) => html`<div class="fila"><span class="crece">${n}<small>${d}</small></span>
        <button type="button" class="interruptor" role="switch" aria-label="${n}" data-tipo="${t}" aria-checked="${String(apagados ? !apagados.includes(t) : true)}" ${apagados ? '' : 'disabled'}></button></div>`)}</div></section>`)}
      <p class="suave">${permiso ? 'Las que apagues no te llegarán en ningún dispositivo.' : 'En la web los avisos se ven al abrir la app. Con la app de Android también llegan al móvil.'}</p></div>`);
  }
  const mirar = async () => { permiso = await avisos.permiso(); dibujar(); };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/perfil/ajustes');
    if (t('[data-movil]')) {
      try { if (permiso === 'no') await avisos.abrirAjustes(); else permiso = await avisos.pedirPermiso(); } catch (x) { aviso(mensaje(x)); }
      return dibujar();
    }
    const b = t('[data-tipo]');
    if (!b || !apagados) return;
    const k = b.dataset.tipo, antes = apagados, encender = apagados.includes(k);
    apagados = encender ? apagados.filter((x) => x !== k) : [...apagados, k];
    dibujar();
    raiz.querySelector(`[data-tipo="${k}"]`)?.focus({ preventScroll: true });
    try { await avisos.ajustar(k, encender); } catch (x) { apagados = antes; aviso(mensaje(x)); dibujar(); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  mirar();
  avisos.apagados().then((l) => { apagados = l; dibujar(); }, (x) => aviso(mensaje(x)));
  const baja = alCambiarPlano((v) => { if (v) mirar(); }); // al volver de los ajustes de Android
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); };
}
