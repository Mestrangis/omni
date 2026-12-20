// Esperas que nunca se quedan en blanco: un esqueleto mientras llega algo y, si no llega, una salida.
// El arranque lo vigila index.html (window.putedex), que funciona aunque no llegue a cargar ningun modulo.
import { html, crear } from './html.js';

export const LIMITE = 12000;
// El resultado, o undefined si tarda mas de ms.
export const comoMucho = (ms, promesa) => {
  let t;
  return Promise.race([promesa, new Promise((ok) => { t = setTimeout(ok, ms); })]).finally(() => clearTimeout(t));
};
export const esqueleto = () => crear(html`<div class="esq" role="status" aria-label="Cargando"><i></i><i></i><i></i><i></i></div>`);
export const fallo = (titulo = 'No se ha podido abrir') => html`<div class="pagina centrada"><h1>${titulo}</h1><p class="suave">Comprueba la conexión y vuelve a intentarlo.</p><button type="button" class="boton principal" onclick="putedex.reintentar()">Reintentar</button></div>`;

// Hojas de estilo de una herramienta: hojas(import.meta.url, './cartas.css'). Si una no llega, se abre sin ella.
const puestas = new Map();
export const hojas = (base, ...archivos) => Promise.all(archivos.map((f) => {
  const url = new URL(f, base).href;
  if (!puestas.has(url)) {
    puestas.set(url, comoMucho(6000, new Promise((ok) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = url;
      l.onload = l.onerror = ok;
      document.head.append(l);
    })));
  }
  return puestas.get(url);
}));
