// Nueva partida: nombre, jugadores y tamano del carton. Al crearla, cada uno escribe el suyo.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { hueco } from '../../core/lista.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';
import * as datos from './datos.js';
import { cabecera, cara } from './piezas.js';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
function nombreDeHoy() {
  const d = new Date(), h = d.getHours();
  if (h < 6) d.setDate(d.getDate() - 1); // de madrugada sigue siendo la noche de ayer
  return `${DIAS[d.getDay()]} ${h < 6 || h >= 20 ? 'noche' : h < 14 ? 'mañana' : 'tarde'}`;
}
export function montar(raiz) {
  let vivo = true, ocupado = false;
  const s = { nombre: nombreDeHoy(), si: new Set([miId()]), lado: 4, diagonales: false };
  const gentes = selector({ personas: () => gente.gente().filter((p) => p.activo).map((p) => p.id), si: s.si, fijo: (u) => u === miId(), cara: (u) => cara(u, 52), cambia: () => dibujar() });
  pintar(raiz, html`<div class="pagina bg">${cabecera('Nueva partida')}
    <input class="bg-campo titulo" name="nombre" maxlength="40" autocomplete="off" value="${s.nombre}" aria-label="Nombre de la partida" placeholder="Nombre de la partida">
    <section class="bg-sec"><h2 data-h="cuantos"></h2><div data-h="gente"></div></section>
    <section class="bg-sec"><h2>Tamaño del cartón</h2><div data-h="lado"></div></section>
    <footer data-h="pie"></footer></div>`);
  const h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
  const interruptor = (k, nombre) => html`<button type="button" role="switch" class="bg-inter" data-cambia="${k}" aria-checked="${String(s[k])}" aria-label="${nombre}"></button>`;
  function dibujar() {
    if (!vivo) return;
    h.cuantos(`Jugadores · ${s.si.size}`);
    h.gente(gentes.pintar());
    h.lado(html`<div class="bg-lados" role="radiogroup" aria-label="Tamaño del cartón">${[4, 5].map((l) => html`<button type="button" role="radio" data-lado="${l}" aria-checked="${String(s.lado === l)}"><i style="--l:${l}">${Array.from({ length: l * l }, () => html`<u></u>`)}</i>${l}×${l}</button>`)}</div>
      <div class="bg-ajuste"><span class="crece">Las diagonales también son línea</span>${interruptor('diagonales', 'Las diagonales también son línea')}</div>`);
    h.pie(html`<p class="bg-texto">${s.si.size < 2 ? 'Elige con quién juegas.' : `Cada uno escribe su cartón: ${s.lado ** 2} cosas que cree que van a pasar. Si no se os ocurren, hay ideas.`}</p>
      <button type="button" class="bg-boton" data-crear ${ocupado || s.si.size < 2 ? 'disabled' : ''}>${ocupado ? 'Creando…' : 'Crear partida'}</button>`);
  }
  async function crear() {
    ocupado = true;
    dibujar();
    try {
      const id = await datos.crear({ nombre: s.nombre.trim() || nombreDeHoy(), jugadores: [...s.si], lado: s.lado, diagonales: s.diagonales });
      if (vivo) reemplazar(`#/bingo/${id}`);
    } catch (e) { aviso(mensaje(e)); ocupado = false; dibujar(); }
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/bingo');
    if (gentes.pulsar(e)) return;
    const t = e.target.closest('button')?.dataset;
    if (!t) return;
    if ('crear' in t) return crear();
    if (t.lado) s.lado = +t.lado;
    if (t.cambia) s[t.cambia] = !s[t.cambia];
    dibujar();
  };
  const escribir = (e) => { if (e.target.name === 'nombre') s.nombre = e.target.value; };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('input', escribir);
  dibujar();
  const baja = gente.alCambiar(dibujar);
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); };
}
