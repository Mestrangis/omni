import { html, pintar, crudo } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { APK } from '../core/versiones.js';
import { miId } from '../core/nube.js';
import { ICONOS_APP, iconoApp } from '../core/iconos-app.js';
import { logotipo, NOMBRE } from '../core/marca.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';

// El icono elegido, si no es el de siempre (index.html).
const elegido = () => ICONOS_APP.find((v) => v.id !== 'oscuro' && v.id === window.putedexIcono.leer());
const android = () => html`<section class="bloque"><h2>En Android</h2>
  <a class="boton principal" href="${APK}">${icono('bajar', 18)}Descargar app de Android</a>
  <ol class="panel pasos">
    <li><b>Toca «Descargar app de Android»</b><span>Si el navegador avisa de que el archivo puede ser dañino, elige «Descargar de todos modos». Sale con cualquier app que no venga de Google Play.</span></li>
    <li><b>Abre el archivo putedex.apk</b><span>Desde la notificación de la descarga o desde la app Archivos, en Descargas.</span></li>
    <li><b>Permite instalar desde esta fuente</b><span>La primera vez, Android te lleva a Ajustes. Activa «Permitir desde esta fuente» para tu navegador y vuelve atrás.</span></li>
    <li><b>Toca «Instalar»</b><span>Si Play Protect pregunta, elige «Más detalles» y luego «Instalar de todos modos».</span></li>
    <li><b>Entra con tu nombre y tu código</b><span>Solo la primera vez. Las versiones nuevas se instalan encima sin perder nada.</span></li>
  </ol></section>`;
const iphone = () => html`<section class="bloque"><h2>En iPhone</h2>
  ${elegido() && html`<div class="icono-vista">${crudo(iconoApp(elegido().id, 64))}<div><b>${NOMBRE}</b><span>${elegido().nombre}</span><small>Se añadirá con este icono.</small></div></div>`}
  <p class="suave">Se instala desde Safari, sin App Store.</p>
  <ol class="panel pasos">
    <li><b>Abre esta página en Safari</b><span>Tiene que ser Safari. Si la abriste desde WhatsApp o Instagram, toca «Abrir en Safari».</span></li>
    <li><b>Toca Compartir ${icono('compartir', 17)}</b><span>El cuadrado con la flecha hacia arriba. Si no lo ves, está dentro del botón de los tres puntos.</span></li>
    <li><b>Añadir a pantalla de inicio</b><span>Baja en el menú hasta encontrarlo y toca «Añadir». Aparece el icono de ${NOMBRE}.</span></li>
    <li><b>Ábrela desde el icono</b><span>Ya funciona como una app. Entra con tu nombre y tu código.</span></li>
  </ol></section>`;

export function montar(raiz) {
  const esIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  pintar(raiz, html`<div class="pagina">
    ${miId() ? cabeceraDentro('Ajustes', `Instala ${NOMBRE} en otro móvil`) : html`<header class="cabecera"><a class="marca" href="#/" style="flex:1">${logotipo()}</a>
      <a class="boton secundario" style="width:auto;min-height:44px" href="#/">Entrar</a></header>`}
    <div>${!miId() && html`<h1>Instala ${NOMBRE} en tu móvil</h1>`}<p class="suave" style="margin-top:8px">La caja de herramientas del grupo, solo para los de siempre.</p></div>
    ${esIphone ? [iphone(), android()] : [android(), iphone()]}
    <p class="suave">¿Algo no va? Escribe al admin por el grupo.</p>
  </div>`);
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/perfil/ajustes'); };
  raiz.addEventListener('click', pulsar);
  return () => raiz.removeEventListener('click', pulsar);
}
