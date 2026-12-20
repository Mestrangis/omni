// Celebraciones: linea a pantalla parcial (se va sola) y bingo a pantalla completa.
import { html, crear } from '../../core/html.js';
import { abrirCapa, vibrar, hora } from '../../core/ui.js';
import { carton, cara, encajar, icono, salpicar, nombres, quien } from './piezas.js';
import { soyYo } from './datos.js';

let abierta = null; // { m: la marca que la provoco, capa }
export const cerrar = () => abierta?.capa.cerrar();
// Si se deshace la marca que dio el premio, la celebracion se retira.
export function revisar(p) {
  if (abierta && !p.premios.some((x) => x.m === abierta.m)) cerrar();
}
function abrir(el, m, ms) {
  cerrar();
  let t = 0;
  const capa = abrirCapa(el, () => { clearTimeout(t); if (abierta?.capa === capa) abierta = null; });
  abierta = { m, capa };
  if (ms) t = setTimeout(() => capa.cerrar(), ms);
  return capa;
}
const puesto = (x) => (x.puesto > 1 ? ` · en ${x.puesto}.º lugar` : '');
const elMio = (premios) => premios.find((y) => soyYo(y.u)) ?? premios[0];

export function linea(p, premios) {
  const x = elMio(premios);
  const el = crear(html`<div class="bg bg-celebra linea" role="status"><div class="bg-salpica">${salpicar(9, ['#B6F23C', '#FFC233', '#FF3D7F', '#4CC3F5', '#FFFFFF'])}</div>
    <div class="bg-celebra-c"><strong>¡LÍNEA!</strong><p>${premios.slice(0, 5).map((y) => cara(y.u, 40, 'lima'))}<span>${nombres(premios)} · ${hora(x.c)}${puesto(x)}</span></p>
      <div class="bg-carton">${carton(p, x.u, { premio: x })}</div><small>Sigue la partida: ahora ${premios.length > 1 ? 'van' : soyYo(x.u) ? 'vas' : 'va'} a por el bingo.</small></div></div>`);
  const capa = abrir(el, x.m, 3200);
  el.addEventListener('click', () => capa.cerrar());
  encajar(el);
  document.fonts.ready.then(() => encajar(el));
  vibrar(400);
}
export function bingo(p, premios) {
  const x = elMio(premios), f = p.marcas.find((m) => m.id === x.m)?.f, n = p.lado ** 2;
  const el = crear(html`<div class="bg bg-celebra bingo" role="dialog" aria-modal="true" aria-label="Bingo"><div class="bg-salpica">${salpicar(20, ['#FFC233', '#FFFFFF', '#B6F23C', '#FF3D7F', '#4CC3F5', '#FF7A1A'])}</div>
    <div class="bg-celebra-c"><em>${p.nombre} · ${hora(x.c)}</em><strong>BINGO</strong><div class="bg-ganan">${premios.slice(0, 3).map((y) => cara(y.u, premios.length > 1 ? 96 : 150, 'oro'))}<i>${icono('copa', 26)}</i></div>
      <b>${premios.length > 1 ? nombres(premios) : quien(x.u)}</b><p>${n} de ${n}${puesto(x)}.${f !== undefined && ` La última fue «${p.frases[f].texto}».`}</p></div>
    <footer><button type="button" data-ver>Ver cartón</button><a href="#/bingo/${p.id}/resumen" data-ver>Resumen</a></footer></div>`);
  const capa = abrir(el, x.m, 0);
  el.addEventListener('click', (e) => { if (e.target.closest('[data-ver]')) capa.cerrar(); });
  vibrar(900);
}
