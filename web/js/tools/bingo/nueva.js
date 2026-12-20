// Nueva partida: nombre, jugadores, tamano del carton y que frases entran. Al crearla se reparten los cartones.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { hueco } from '../../core/lista.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';
import { totales } from '../juegos/datos.js';
import * as datos from './datos.js';
import { icono, cabecera, cara } from './piezas.js';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
function nombreDeHoy() {
  const d = new Date(), h = d.getHours();
  if (h < 6) d.setDate(d.getDate() - 1); // de madrugada sigue siendo la noche de ayer
  return `${DIAS[d.getDay()]} ${h < 6 || h >= 20 ? 'noche' : h < 14 ? 'mañana' : 'tarde'}`;
}
// Lo que se llevaba elegido, por si se va al bote y se vuelve.
let borrador = null;

export function montar(raiz) {
  let vivo = true, frases = null, tot = null, ocupado = false;
  const s = borrador ??= { nombre: nombreDeHoy(), si: new Set([miId()]), lado: 4, diagonales: false, todo: true, quitadas: new Set(), resto: true };
  const gentes = selector({ personas: () => gente.gente().filter((p) => p.activo).map((p) => p.id), si: s.si, fijo: (u) => u === miId(), cara: (u) => cara(u, 52), cambia: () => dibujar() });
  pintar(raiz, html`<div class="pagina bg">${cabecera('Nueva partida')}
    <input class="bg-campo titulo" name="nombre" maxlength="40" autocomplete="off" value="${s.nombre}" aria-label="Nombre de la partida" placeholder="Nombre de la partida">
    <section class="bg-sec"><h2 data-h="cuantos"></h2><div data-h="gente"></div></section>
    <section class="bg-sec"><h2>Tamaño del cartón</h2><div data-h="lado"></div></section>
    <section class="bg-sec"><h2>Frases</h2><div data-h="frases"></div></section>
    <footer data-h="pie"></footer></div>`);
  const h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
  const admin = () => !!gente.yo()?.es_admin;
  const ajenas = () => (admin() || !tot ? 0 : tot.bingo - (frases?.length ?? 0));
  const elegidas = () => frases?.filter((f) => !s.quitadas.has(f.id)) ?? [];
  const entran = () => (s.todo ? tot?.bingo ?? 0 : elegidas().length + (s.resto ? ajenas() : 0));
  const interruptor = (k, nombre) => html`<button type="button" role="switch" class="bg-inter" data-cambia="${k}" aria-checked="${String(s[k])}" aria-label="${nombre}"></button>`;
  function dibujar() {
    if (!vivo) return;
    const hacen = s.lado ** 2, n = entran(), faltan = hacen - n;
    h.cuantos(`Jugadores · ${s.si.size}`);
    h.gente(gentes.pintar());
    h.lado(html`<div class="bg-lados" role="radiogroup" aria-label="Tamaño del cartón">${[4, 5].map((l) => html`<button type="button" role="radio" data-lado="${l}" aria-checked="${String(s.lado === l)}"><i style="--l:${l}">${Array.from({ length: l * l }, () => html`<u></u>`)}</i>${l}×${l}</button>`)}</div>
      <div class="bg-ajuste"><span class="crece">Las diagonales también son línea</span>${interruptor('diagonales', 'Las diagonales también son línea')}</div>`);
    h.frases(html`<div class="bg-seg" role="radiogroup" aria-label="Qué frases entran"><button type="button" role="radio" data-todo="1" aria-checked="${String(s.todo)}">Todo el bote</button><button type="button" role="radio" data-todo="" aria-checked="${String(!s.todo)}">Una selección</button></div>
      <div class="bg-ajuste"><span class="crece">${tot ? `Entran ${n} de ${tot.bingo}` : 'Contando…'}<small>Se reparten al azar; las que salieron hace poco, al fondo del bote.</small></span><a href="#/bingo/bote">Ir al bote</a></div>
      ${!s.todo && html`${ajenas() > 0 && html`<div class="bg-ajuste"><span class="crece">Las de los demás · ${ajenas()}<small>Entran sin que las veas antes.</small></span>${interruptor('resto', 'Meter las frases de los demás')}</div>`}
        ${frases?.length > 0 && html`<div class="bg-ajuste"><span class="crece">${admin() ? 'Todas las frases' : 'Las tuyas'}</span><button type="button" data-todas="1">Todas</button><button type="button" data-todas="">Ninguna</button></div>`}
        <div class="bg-elegir">${frases?.map((f) => html`<button type="button" role="checkbox" aria-checked="${String(!s.quitadas.has(f.id))}" data-frase="${f.id}"><i>${icono('hecho', 14)}</i><b>${f.texto}</b></button>`)}</div>`}`);
    h.pie(html`${tot && faltan > 0 ? html`<p class="bg-texto">Para un cartón de ${s.lado}×${s.lado} hacen falta ${hacen} frases: ${faltan === 1 ? 'falta 1' : `faltan ${faltan}`}.</p>` : s.si.size < 2 ? html`<p class="bg-texto">Elige con quién juegas.</p>` : ''}
      <button type="button" class="bg-boton" data-crear ${ocupado || !tot || faltan > 0 || s.si.size < 2 ? 'disabled' : ''}>${ocupado ? 'Repartiendo…' : 'Repartir cartones'}</button>`);
  }
  async function crear() {
    ocupado = true;
    dibujar();
    try {
      const id = await datos.crear({ nombre: s.nombre.trim() || nombreDeHoy(), jugadores: [...s.si], lado: s.lado, diagonales: s.diagonales,
        elegidas: s.todo ? null : elegidas().map((f) => f.id), resto: s.todo || s.resto });
      borrador = null;
      if (vivo) reemplazar(`#/bingo/${id}`);
    } catch (e) { aviso(mensaje(e)); ocupado = false; dibujar(); }
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) { borrador = null; return volver('#/bingo'); }
    if (gentes.pulsar(e)) return;
    const t = e.target.closest('button')?.dataset;
    if (!t) return;
    if ('crear' in t) return crear();
    if (t.lado) s.lado = +t.lado;
    if (t.cambia) s[t.cambia] = !s[t.cambia];
    if ('todo' in t) s.todo = !!t.todo;
    if ('todas' in t) s.quitadas = new Set(t.todas ? [] : frases.map((f) => f.id));
    if (t.frase && !s.quitadas.delete(t.frase)) s.quitadas.add(t.frase);
    dibujar();
  };
  const escribir = (e) => { if (e.target.name === 'nombre') s.nombre = e.target.value; };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('input', escribir);
  dibujar();
  Promise.all([datos.frases(), totales()]).then(([f, t]) => { frases = f; tot = t; dibujar(); }, (e) => { if (vivo) aviso(mensaje(e)); });
  const baja = gente.alCambiar(dibujar);
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); };
}
