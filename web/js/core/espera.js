// Esperas que nunca se quedan en blanco: la rueda mientras llega algo y, si no llega, una salida. Lo demas lo lleva core/rueda.js.
// El arranque lo vigila index.html (window.putedex), que funciona aunque no llegue a cargar ningun modulo.
import { html, crear } from './html.js';

export const LIMITE = 12000;
// El resultado, o undefined si tarda mas de ms.
export const comoMucho = (ms, promesa) => {
  let t;
  return Promise.race([promesa, new Promise((ok) => { t = setTimeout(ok, ms); })]).finally(() => clearTimeout(t));
};
// La rueda, la misma en toda la app: del color de lo que tenga alrededor.
const RUEDA = html`<gira-rueda aria-hidden="true"></gira-rueda>`;
export const rueda = () => crear(RUEDA);
// Dentro de una frase, donde aun falta un dato.
export const ruedita = () => html`<span class="gira-dato" role="status" aria-label="Cargando">${RUEDA}</span>`;
// En el centro, donde todavia no hay nada que ensenar. "entera": la pantalla completa; "poco": en un hueco (un panel, una hoja).
// texto: que se esta esperando, si no basta con la rueda. A los 8 s, o sin conexion, sale lo de dentro (el mismo trozo esta en index.html).
export const esperar = (tam = '', texto = '') => html`<gira-espera class="cargando ${tam}" role="status" aria-label="Cargando">${RUEDA}${texto && html`<b>${texto}</b>`}<gira-dice class="cargando-dice" hidden><span>Está tardando más de lo normal</span><button type="button" onclick="putedex.otraVez()">Reintentar</button></gira-dice></gira-espera>`;
export const esqueleto = () => crear(esperar('entera'));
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
