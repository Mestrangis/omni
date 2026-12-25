// Perfil > Icono de la app (#/perfil/icono). En Android lo cambia IconoPlugin; en el iPhone se elige y se vuelve a anadir
// la app a la pantalla de inicio (window.putedexIcono, en index.html); en otros navegadores, solo el de la pestana.
import { html, pintar, crudo } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { mensaje } from '../core/nube.js';
import { aviso, Icono, vibrar } from '../core/ui.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';
import { ICONOS_APP, ESPECIALES, CLASICOS, iconoApp } from '../core/iconos-app.js';

const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const enlace = (id) => `${location.origin}${location.pathname}?icono=${id}#/instalar`;

export function montar(raiz) {
  let actual = Icono ? null : window.putedexIcono.leer(), cambiando = false;
  const instalada = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const nombre = (id) => ICONOS_APP.find((v) => v.id === id)?.nombre ?? 'Oscuro';
  const pasos = (v) => html`<section class="bloque"><h2>Para verlo en tu iPhone</h2>
    <p class="suave">El iPhone no deja que una app cambie su icono: hay que quitarla y volver a añadirla.</p>
    <ol class="panel pasos">
      <li><b>Elige el icono</b><span>Tócalo aquí arriba. Has elegido ${nombre(v)}.</span></li>
      ${instalada && html`<li><b>Copia el enlace</b><span>Lleva el icono que has elegido. Cópialo antes de borrar nada.</span><button type="button" class="boton secundario" data-copiar style="grid-column:2;margin-top:10px">Copiar enlace</button></li>`}
      <li><b>Borra Putedex de la pantalla de inicio</b><span>Mantén pulsado su icono y toca «Eliminar app». Lo que tienes en Putedex no se borra.</span></li>
      <li><b>Vuelve a añadirla</b><span>${instalada ? 'Abre Safari y pega el enlace. Luego toca' : 'En esta misma página, en Safari, toca'} Compartir ${icono('compartir', 17)} y «Añadir a pantalla de inicio».</span></li>
      <li><b>Entra otra vez</b><span>Con tu nombre y tu código. Si tenías las notificaciones activadas, vuelve a activarlas en Perfil.</span></li>
    </ol></section>`;
  const grupo = (titulo, lista, v) => html`<section class="bloque"><h2 id="ic-${titulo}">${titulo}</h2>
    <div class="rejilla-iconos" role="radiogroup" aria-labelledby="ic-${titulo}">${lista.map((o) => html`<button type="button" role="radio" data-icono="${o.id}" aria-checked="${String(o.id === v)}" ${cambiando || actual === null ? 'disabled' : ''}>
      <span class="icono-caja">${crudo(iconoApp(o.id, 72))}${o.id === v && html`<span class="marca-elegido">${icono('hecho', 14)}</span>`}</span><span>${o.nombre}</span></button>`)}</div></section>`;
  function dibujar() {
    const v = actual ?? 'oscuro';
    pintar(raiz, html`<div class="pagina ajustes">${cabeceraDentro('Perfil', 'Icono de la app')}
      <div class="icono-vista">${crudo(iconoApp(v, 64))}<div><b>Putedex</b><span>${nombre(v)}</span><small>${Icono || IPHONE ? 'Así se verá en tu pantalla de inicio.' : 'Así se verá en la pestaña del navegador.'}</small></div></div>
      ${grupo('Especiales', ESPECIALES, v)}
      ${grupo('Clásicos', CLASICOS, v)}
      ${Icono ? html`<p class="suave">En Android cambia al momento, pero la app se cierra: vuelve a abrirla. El icono nuevo puede tardar unos segundos en verse; si el acceso directo desaparece de la pantalla de inicio, vuelve a ponerlo desde la lista de aplicaciones.</p>`
        : IPHONE ? pasos(v) : html`<p class="suave">En este navegador cambia el icono de la pestaña. Para cambiar el de la app, entra en esta pantalla desde el móvil.</p>`}</div>`);
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/perfil');
    if (e.target.closest('[data-copiar]')) {
      try { await navigator.clipboard.writeText(enlace(actual)); aviso('Enlace copiado: pégalo en Safari'); }
      catch { aviso('No se ha podido copiar. Prueba otra vez'); }
      return;
    }
    const b = e.target.closest('[data-icono]');
    if (!b || cambiando || b.dataset.icono === actual) return;
    if (!Icono) { actual = window.putedexIcono.poner(b.dataset.icono); return dibujar(); }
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
