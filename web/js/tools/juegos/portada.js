// Portada de Juegos: salas a las que te esperan, los siete juegos, unirse con codigo y los botes.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { nombreDe, alCambiar } from '../../core/gente.js';
import { volver } from '../../app.js';
import * as novedades from '../../core/novedades.js';
import * as tema from '../../core/tema.js';
import { botonVolver } from '../../core/volver.js';
import * as datos from './datos.js';
import { JUEGOS } from './nuevos.js';
import { ic, caraDe } from './mesa.js';

// Los dos de siempre, con la gente con la que se puede jugar de verdad.
const TODOS = [
  { id: 'quien', ruta: 'quien-soy', nombre: '¿Quién soy?', linea: 'Adivina quién llevas en la frente', color: '#FFC531', tinta: '#3A2A00', gente: '2 o más personas', unMovil: 'Un solo móvil' },
  { id: 'probable', ruta: 'sala', nombre: '¿Quién es más probable que…?', linea: 'Votad a la vez a quién le pega', color: '#3E7BFA', tinta: '#FFFFFF', gente: '2 o más personas' },
  ...Object.entries(JUEGOS).map(([id, j]) => ({ id, ruta: id, ...j, gente: `${j.min}–${j.max} personas`, nuevo: true, unMovil: j.unMovil && 'Vale con un móvil' })),
];
const BOTES = [['palabras', 'Palabras', '¿Quién soy?'], ['preguntas', 'Preguntas', '¿Quién es más probable que…?'], ...Object.values(JUEGOS).filter((j) => j.bote).map((j) => [j.bote, { diales: 'Diales', temas: 'Temas', contesta: 'Preguntas sobre alguien', impostor: 'Palabras del impostor' }[j.bote], j.nombre])];

export function montar(raiz) {
  let vivo = true, salas = [], tot = null, ocupado = false, codigo = '';
  const yo = miId();
  const pinta = (j, t, g) => html`<span class="jx-ico" style="--c:${j.color};--t:${j.tinta};width:${t}px;height:${t}px">${ic(j.id, g)}</span>`;
  function dibujar() {
    if (!vivo) return;
    const noche = tema.nocheGeneral(), foco = document.activeElement?.name === 'c';
    tema.aplicar(noche ? { id: 'juegos', oscura: '#121316' } : { id: 'juegos', propio: '#F4F4F2' });
    const orden = [...salas].sort((a, b) => a.dentro.includes(yo) - b.dentro.includes(yo));
    pintar(raiz, html`<div class="pagina jx${noche ? ' noche' : ''}"><header class="jp-cab">${botonVolver()}</header>
      <div><h1>Juegos</h1><p class="jx-suave">En persona, cada uno con su móvil</p></div>
      ${orden.map((s) => { const j = TODOS.find((x) => x.id === s.juego) ?? TODOS[1], si = s.dentro.includes(yo); return html`<a class="jx-viva jp-${s.juego}" href="#/juegos/sala/${s.id}"><div>${pinta(j, 44, 25)}<span><small>Sala abierta · ${s.codigo}${novedades.marca(s.id)}</small><b>${si ? `Sigues en ${j.nombre}` : `${nombreDe(s.creador)} te espera en ${j.nombre}`}</b></span></div>
        <div class="abajo"><span class="jp-pila">${s.dentro.slice(0, 7).map((u) => caraDe(u, 32))}</span><em>${si ? 'Volver' : 'Entrar'}</em></div></a>`; })}
      <h2 class="jx-etq">Todos los juegos</h2>
      <div class="jx-lista">${TODOS.map((j) => html`<a class="jx-juego" href="#/juegos/${j.ruta}">${pinta(j, 56, 31)}<span class="crece"><span class="jx-nombre"><b>${j.nombre}</b>${j.nuevo && tot && !tot.vistos.includes(j.id) && html`<i>Nuevo</i>`}</span><small>${j.linea}</small>
        <span class="jx-pildoras"><span>${ic('gente', 14)}${j.gente}</span>${j.unMovil && html`<span class="suave">${ic('movil', 14)}${j.unMovil}</span>`}</span></span></a>`)}</div>
      <h2 class="jx-etq">Unirse a una sala</h2>
      <form class="jx-codigo" data-codigo><input name="c" maxlength="4" value="${codigo}" placeholder="Código" autocomplete="off" autocapitalize="characters" aria-label="Código de sala"><button ${ocupado ? 'disabled' : ''}>Unirse</button></form>
      <h2 class="jx-etq">Los botes</h2>
      <div class="jx-botes">${BOTES.map(([b, n, de]) => html`<a href="#/juegos/bote/${b}"><span class="crece"><b>${n}</b><small>${de}</small></span><strong>${tot ? tot[b] : '…'}</strong>${ic('sigue', 16)}</a>`)}</div>
      <p class="jx-suave">Cualquiera mete cosas; cada cual solo ve lo suyo y el total.</p></div>`);
    if (foco) { const c = raiz.querySelector('[name=c]'); c.focus({ preventScroll: true }); c.setSelectionRange(9, 9); }
  }
  async function cargar() {
    try { const [s, t] = await Promise.all([datos.salas(), datos.totales()]); salas = s; tot = t; dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); }
  }
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/'); };
  const escribir = (e) => { if (e.target.name === 'c') codigo = e.target.value; };
  const enviar = async (e) => {
    e.preventDefault();
    const c = e.target.c.value.trim().toUpperCase();
    if (c.length !== 4 || ocupado) return aviso('El código tiene cuatro letras.');
    ocupado = true;
    try { const id = await datos.entrar({ codigo: c }); location.hash = `#/juegos/sala/${id}`; } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
  };
  raiz.addEventListener('click', pulsar); raiz.addEventListener('submit', enviar); raiz.addEventListener('input', escribir);
  dibujar();
  cargar();
  const bajas = [datos.enDirecto(cargar), alCambiar(dibujar), novedades.alCambiar(dibujar)];
  return () => { vivo = false; bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', enviar); raiz.removeEventListener('input', escribir); };
}
