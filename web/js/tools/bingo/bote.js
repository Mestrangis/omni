// Bote de frases de Bingo, sobre el motor de botes de Juegos. Cada uno ve las suyas y el total.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { porLotes } from '../../core/lista.js';
import { volver } from '../../app.js';
import { pila } from '../../core/rutas.js';
import { totales, quitar } from '../juegos/datos.js';
import { meterEnBote } from '../juegos/motor.js';
import * as datos from './datos.js';
import { icono, cabecera } from './piezas.js';

const MAX = 40, AYUDA = `Algo que pueda pasar una noche. Máximo ${MAX} letras.`;
export function montar(raiz) {
  const origen = pila.at(-2) === '#/bingo/nueva' ? '#/bingo/nueva' : '#/bingo';
  let vivo = true, l = null, tot = null, ocupado = false;
  pintar(raiz, html`<div class="pagina bg">${cabecera('Bote de frases')}
    <form class="bg-meter"><input class="bg-campo" name="t" maxlength="${MAX}" autocomplete="off" placeholder="Escribe una frase nueva…" aria-label="Frase nueva"><button class="bg-boton" aria-label="Meter en el bote">${icono('mas', 20)}</button>
      <small data-quedan>${AYUDA}</small></form>
    <section class="bg-sec"><h2></h2><div class="bg-frases"></div><p class="bg-texto"></p></section></div>`);
  const $ = (s) => raiz.querySelector(s);
  const barra = (e) => html`<span class="bg-veces"><i><u style="width:${e.noches ? Math.round((e.pasadas / e.noches) * 100) : 0}%"></u></i>${e.noches ? `pasó ${e.pasadas} de ${e.noches} ${e.noches === 1 ? 'noche' : 'noches'}` : 'aún no ha salido'}</span>`;
  const lista = porLotes($('.bg-frases'), { lote: 30, paso: 15, plantilla: (e) => html`<div class="bg-frase"><span class="crece"><b>${e.texto}</b>${barra(e)}</span>
    <button type="button" class="bg-cuadro" data-quitar="${e.id}" aria-label="Quitar ${e.texto}">${icono('papelera', 16)}</button></div>` });
  function dibujar() {
    if (!vivo) return;
    $('section h2').textContent = `Las que has metido tú${l ? ` · ${l.length}` : ''}`;
    lista.poner(l ?? []);
    $('section > p').textContent = !l ? 'Cargando…' : `${l.length ? '' : 'Ninguna todavía. '}${tot ? `Hay ${tot.bingo} en el bote entre todos. ` : ''}Los demás no ven las tuyas hasta que salen en un cartón.`;
  }
  const cargar = async () => {
    try {
      const [f, t] = await Promise.all([datos.frases(), totales()]);
      l = f; tot = t;
      dibujar();
    } catch (e) { if (vivo) aviso(mensaje(e)); }
  };
  const contar = () => { const i = $('[name=t]'); $('[data-quedan]').textContent = i.value ? `Quedan ${MAX - i.value.length} letras.` : AYUDA; };
  const enviar = async (e) => {
    e.preventDefault();
    const i = e.target.t, t = i.value.trim();
    if (!t || ocupado) return;
    ocupado = true;
    try {
      const ha = await meterEnBote('bingo', t);
      if (ha) aviso('Frase al bote.');
      if (ha !== null && vivo) { i.value = ''; contar(); }
      await cargar();
    } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; if (vivo) i.focus(); }
  };
  const escribir = (e) => {
    if (e.target.name === 't') contar();
  };
  const borrar = async (x) => {
    if (!(await confirmar('Quitar del bote', `«${x.texto}» no volverá a salir. Las partidas ya repartidas no cambian.`, 'Quitar', { oscura: true }))) return;
    await quitar(x.id);
    await cargar();
  };
  const pulsar = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const t = b.dataset;
    try {
      if ('volver' in t) return volver(origen);
      if (t.quitar) return await borrar(l.find((x) => x.id === t.quitar));
    } catch (y) { aviso(mensaje(y)); }
  };
  raiz.addEventListener('submit', enviar);
  raiz.addEventListener('input', escribir);
  raiz.addEventListener('click', pulsar);
  dibujar();
  cargar();
  return () => { vivo = false; lista.fin(); raiz.removeEventListener('submit', enviar); raiz.removeEventListener('input', escribir); raiz.removeEventListener('click', pulsar); };
}
