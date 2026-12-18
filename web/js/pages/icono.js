// Perfil > Icono de la app (#/perfil/icono, solo en Android).
import { html, pintar, crudo } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { mensaje } from '../core/nube.js';
import { aviso, Icono, vibrar } from '../core/ui.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';
import { ICONOS_APP, iconoApp } from '../core/iconos-app.js';

export function montar(raiz) {
  let actual = null, cambiando = false;
  const nombre = (id) => ICONOS_APP.find((v) => v.id === id)?.nombre ?? 'Oscuro';
  function dibujar() {
    if (!Icono) {
      pintar(raiz, html`<div class="pagina ajustes">${cabeceraDentro('Perfil', 'Icono de la app')}<p class="suave">El icono solo se puede cambiar en la app de Android.</p></div>`);
      return;
    }
    const v = actual ?? 'oscuro';
    pintar(raiz, html`<div class="pagina ajustes">${cabeceraDentro('Perfil', 'Icono de la app')}
      <div class="icono-vista">${crudo(iconoApp(v, 64))}<div><b>Putedex</b><span>${nombre(v)}</span><small>Así se verá en tu pantalla de inicio.</small></div></div>
      <div class="rejilla-iconos" role="radiogroup" aria-label="Icono de la app">${ICONOS_APP.map((o) => html`<button type="button" role="radio" data-icono="${o.id}" aria-checked="${String(o.id === v)}" ${cambiando || actual === null ? 'disabled' : ''}>
        <span class="icono-caja">${crudo(iconoApp(o.id, 72))}${o.id === v && html`<span class="marca-elegido">${icono('hecho', 14)}</span>`}</span><span>${o.nombre}</span></button>`)}</div>
      <p class="suave">En Android cambia al momento, pero la app se cierra: vuelve a abrirla. El icono nuevo puede tardar unos segundos en verse; si el acceso directo desaparece de la pantalla de inicio, vuelve a ponerlo desde la lista de aplicaciones.</p></div>`);
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/perfil');
    const b = e.target.closest('[data-icono]');
    if (!b || cambiando || b.dataset.icono === actual) return;
    cambiando = true; dibujar();
    try { actual = (await Icono.poner({ nombre: b.dataset.icono })).nombre; vibrar(10); }
    catch (x) { aviso(mensaje(x)); }
    cambiando = false; dibujar();
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  Icono?.leer().then((r) => { actual = r.nombre ?? (r.claro ? 'claro' : 'oscuro'); dibujar(); }, () => { actual = 'oscuro'; dibujar(); });
  return () => raiz.removeEventListener('click', pulsar);
}
