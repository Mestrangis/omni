// Portada de Juegos: los dos juegos, salas a las que te invitan, unirse con codigo y los botes.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { nombreDe, alCambiar } from '../../core/gente.js';
import { volver } from '../../app.js';
import * as novedades from '../../core/novedades.js';
import { botonVolver } from '../../core/volver.js';
import * as datos from './datos.js';
import { icono, caraDe } from './piezas.js';

export function montar(raiz) {
  let vivo = true, inv = [], mias = [], tot = null, ocupado = false;
  function dibujar() {
    if (!vivo) return;
    const fuera = inv, dentro = mias.filter((s) => !fuera.includes(s));
    pintar(raiz, html`<div class="pagina az jg">
      <header class="az-cab">${botonVolver()}<h1>Juegos</h1></header>
      <p class="az-texto">Para cuando la conversación decae.</p>
      ${[...fuera, ...dentro].map((s) => html`<a class="jg-aviso" href="#/juegos/sala/${s.id}">${caraDe(s.creador, 40, { p: 2 })}
        <span class="crece"><b>${fuera.includes(s) ? `${nombreDe(s.creador)} te espera en una sala` : 'Sigues en una sala'}${novedades.marca(s.id)}</b><small>¿Quién es más probable que…? · ${s.dentro.length} dentro · código ${s.codigo}</small></span>
        <span class="jg-entrar">${fuera.includes(s) ? 'Entrar' : 'Volver'}</span></a>`)}
      <a class="az-tarjeta jg-juego" href="#/juegos/quien-soy"><span class="jg-ico">${icono('pregunta', 34)}</span>
        <span><b>¿Quién soy?</b><small>Saca una palabra del bote y enséñala. Un solo móvil.</small></span></a>
      <a class="az-tarjeta jg-juego" href="#/juegos/sala"><span class="jg-ico">${icono('sala', 34)}</span>
        <span><b>¿Quién es más probable que…?</b><small>Cada uno vota desde su móvil y se ve quién se lleva los votos.</small></span></a>
      <form class="jg-codigo" data-codigo><input class="az-campo" name="c" maxlength="4" placeholder="Código de sala" autocomplete="off" autocapitalize="characters" aria-label="Código de sala">
        <button class="az-btn linea" ${ocupado ? 'disabled' : ''}>${icono('unir', 18)}<span>Unirse</span></button></form>
      <section class="az-sec" style="gap:10px"><h2 class="az-etq">Los botes</h2><div class="az-filas">
        <a href="#/juegos/bote/palabras"><span class="jg-ico chico">${icono('bote', 20)}</span><span class="crece"><b>Palabras</b><small>Para «¿Quién soy?» · ${tot ? `${tot.palabras} en el bote` : '…'}</small></span>${icono('sigue', 14)}</a>
        <a href="#/juegos/bote/preguntas"><span class="jg-ico chico">${icono('bote', 20)}</span><span class="crece"><b>Preguntas</b><small>Para las salas · ${tot ? `${tot.preguntas} en el bote` : '…'}</small></span>${icono('sigue', 14)}</a>
      </div><p class="az-texto">Cualquiera mete cosas; cada uno solo ve lo suyo y el total.</p></section></div>`);
  }
  async function cargar() {
    try {
      const [s, t] = await Promise.all([datos.salas(), datos.totales()]);
      mias = s; inv = s.filter((x) => !x.dentro.includes(miId())); tot = t;
      dibujar();
    } catch (e) { if (vivo) aviso(mensaje(e)); }
  }
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/'); };
  const enviar = async (e) => {
    e.preventDefault();
    const c = e.target.c.value.trim().toUpperCase();
    if (c.length !== 4 || ocupado) return aviso('El código tiene cuatro letras.');
    ocupado = true;
    try { const id = await datos.entrar({ codigo: c }); location.hash = `#/juegos/sala/${id}`; } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', enviar);
  dibujar();
  cargar();
  const bajas = [datos.enDirecto(cargar), alCambiar(dibujar), novedades.alCambiar(dibujar)];
  return () => { vivo = false; bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', enviar); };
}
