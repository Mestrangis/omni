// Lista de porras por estado y clasificacion general.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { mensaje } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { avatar, nombreDe, miniatura } from '../../core/gente.js';
import * as cache from '../../core/cache.js';
import { volver } from '../../app.js';
import { cada } from '../../core/vida.js';
import * as datos from './datos.js';
import { cabecera, icono, sello, plazo, enumerar } from './piezas.js';

const PESTANAS = [['abiertas', 'Abiertas'], ['cerradas', 'Por resolver'], ['resueltas', 'Resueltas']];
const DE = { abiertas: ['abierta'], cerradas: ['cerrada'], resueltas: ['resuelta', 'cancelada'] };
let pestana = 'abiertas';

export function montar(raiz) {
  let vivo = true, fallo = false;
  function dibujar() {
    if (!vivo) return;
    const l = datos.todas();
    const cuenta = (k) => l?.filter((p) => DE[k].includes(datos.estado(p))).length ?? 0;
    const ver = l?.filter((p) => DE[pestana].includes(datos.estado(p))) ?? [];
    pintar(raiz, html`<div class="pagina po">
      <header class="cabecera"><a class="cuadrado" href="#/" aria-label="Volver">${comun('atras', 20)}</a><h1>Porras</h1>
        <a class="cuadrado" href="#/porras/clasificacion" aria-label="Clasificación">${icono('copa', 20)}</a>
        <a class="cuadrado po-nueva" href="#/porras/nueva" aria-label="Nueva porra">${comun('mas', 20)}</a></header>
      <nav class="po-tabs" aria-label="Estado">${PESTANAS.map(([id, n]) => html`<button data-tab="${id}" aria-pressed="${String(pestana === id)}">${n}<span>${cuenta(id)}</span></button>`)}</nav>
      <div class="po-lista">${ver.map(tarjeta)}
        ${l && !ver.length && html`<div class="panel vacio">${!l.length ? html`<b>Aún no hay porras</b><br>Abre la primera con el botón +: una pregunta, una fecha límite y a apostar.`
          : pestana === 'abiertas' ? 'No hay ninguna abierta ahora mismo.' : pestana === 'cerradas' ? 'Ninguna espera resultado.' : 'Todavía no se ha resuelto ninguna.'}</div>`}
        ${!l && html`<p class="vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando…'}</p>`}</div></div>`);
  }
  const tarjeta = (p) => {
    const e = datos.estado(p), mia = datos.miApuesta(p.id);
    return html`<a class="panel po-tarjeta" href="#/porras/${p.id}">
      ${p.imagen_url && html`<img src="${miniatura(p.imagen_url, 640)}" alt="" loading="lazy">`}
      <div class="po-cuerpo"><div class="po-arriba">${sello(e)}${p.visibilidad === 'personas' && html`<span class="po-priv">${comun('persona', 13)}Privada</span>`}</div>
        <b class="po-pregunta">${p.pregunta}</b>
        <small>${e === 'abierta' ? plazo(p.cierre) : e === 'cerrada' ? `Esperando a que ${nombreDe(p.creador)} ponga el resultado`
          : e === 'cancelada' ? 'Cancelada' : !p.ganadores.length ? 'Nadie acertó' : `${p.ganadores.length === 1 ? 'Ganó' : 'Ganaron'} ${enumerar(p.ganadores.map(nombreDe))}`}</small>
        <div class="po-pie">${avatar(p.creador, 22)}<span>${p.apuestas === 1 ? '1 apuesta' : `${p.apuestas} apuestas`}</span>
          ${e === 'abierta' && html`<span class="po-mia${mia ? ' si' : ''}">${mia ? html`${comun('hecho', 14)}Has apostado` : 'Sin apostar'}</span>`}</div></div></a>`;
  };
  const pulsar = (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) { pestana = b.dataset.tab; dibujar(); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache().then(dibujar);
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  const t = cada(60e3, dibujar); // solo para los plazos ("cierra en 3 min")
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(() => {})];
  return () => { vivo = false; t(); raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}

export function montarClasificacion(raiz) {
  let l = null, fallo = null, vivo = true;
  function dibujar() {
    if (!vivo) return;
    let puesto = 0;
    const filas = (l ?? []).map((r, i) => {
      if (i === 0 || r.victorias !== l[i - 1].victorias) puesto = i + 1;
      return { ...r, puesto };
    });
    pintar(raiz, html`<div class="pagina po">${cabecera('Clasificación')}
      <p class="suave">Victorias en todas las porras resueltas. Si hay empate, ganan todos los empatados. Solo honor.</p>
      <div class="panel">${filas.map((r) => html`<div class="fila po-clas${r.puesto === 1 && r.victorias > 0 ? ' primero' : ''}"><span class="po-puesto">${r.puesto}</span>${avatar(r.usuario, 36)}
          <span class="crece"><b>${nombreDe(r.usuario)}</b><small>${r.jugadas === 1 ? '1 porra jugada' : `${r.jugadas} porras jugadas`}</small></span>
          <span class="po-vict"><b>${r.victorias}</b><small>${r.victorias === 1 ? 'victoria' : 'victorias'}</small></span></div>`)}
        ${l && !l.length && html`<p class="vacio">Cuando se resuelva la primera porra, aquí saldrá quién va ganando.</p>`}
        ${!l && html`<p class="vacio">${fallo ?? 'Cargando…'}</p>`}</div></div>`);
  }
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/porras'); };
  raiz.addEventListener('click', pulsar);
  cache.leer('porras-clas').then((g) => { if (g && !l) { l = g; dibujar(); } });
  const cargar = () => datos.clasificacion().then((r) => { l = r; fallo = null; cache.guardar('porras-clas', r); dibujar(); }).catch((x) => { fallo = mensaje(x); dibujar(); });
  dibujar(); cargar();
  const q = [gentes.alCambiar(dibujar), datos.enDirecto(cargar)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
