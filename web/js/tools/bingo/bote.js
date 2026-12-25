// Ideas para el carton: sucesos que propone "Dame una idea". Las ve todo el grupo, cualquiera mete y cada uno quita las suyas;
// el admin las corrige o las quita en Moderacion.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { porLotes } from '../../core/lista.js';
import { volver } from '../../app.js';
import { yo } from '../../core/gente.js';
import { quitar } from '../juegos/datos.js';
import { meterEnBote } from '../juegos/motor.js';
import * as datos from './datos.js';
import { icono, cabecera } from './piezas.js';
import { esperar } from '../../core/espera.js';

const MAX = 40, AYUDA = `Algo que pueda pasar una noche. Máximo ${MAX} letras.`;
export function montar(raiz) {
  let vivo = true, l = null, ocupado = false;
  pintar(raiz, html`<div class="pagina bg">${cabecera('Ideas')}
    <form class="bg-meter"><input class="bg-campo" name="t" maxlength="${MAX}" autocomplete="off" placeholder="Escribe un suceso…" aria-label="Suceso nuevo"><button class="bg-boton" aria-label="Añadir a las ideas">${icono('mas', 20)}</button>
      <small data-quedan>${AYUDA}</small></form>
    <section class="bg-sec"><h2></h2><div class="bg-frases"></div><p class="bg-texto"></p>${yo()?.es_admin && html`<a class="bg-enlace" href="#/admin/moderacion/bingo">Corregir o quitar las de los demás</a>`}</section></div>`);
  const $ = (s) => raiz.querySelector(s);
  const barra = (e) => html`<span class="bg-veces"><i><u style="width:${e.noches ? Math.round((e.pasadas / e.noches) * 100) : 0}%"></u></i>${e.noches ? `pasó ${e.pasadas} de ${e.noches} ${e.noches === 1 ? 'noche' : 'noches'}` : 'aún no se ha jugado'}</span>`;
  const lista = porLotes($('.bg-frases'), { lote: 30, paso: 15, plantilla: (e) => html`<div class="bg-frase"><span class="crece"><b>${e.texto}</b>${barra(e)}</span>
    ${e.autor === miId() && html`<button type="button" class="bg-cuadro" data-quitar="${e.id}" aria-label="Quitar ${e.texto}">${icono('papelera', 16)}</button>`}</div>` });
  function dibujar() {
    if (!vivo) return;
    $('section h2').textContent = `En el bote${l ? ` · ${l.length}` : ''}`;
    lista.poner(l ?? []);
    pintar($('section > p'), !l ? esperar('poco') : l.length ? 'Puedes quitar las tuyas.' : 'No hay ninguna todavía. Se puede jugar igual: cada uno escribe su cartón.');
  }
  datos.frasesGuardadas().then((g) => { if (!l && g) { l = g; dibujar(); } });
  const cargar = async () => {
    try {
      l = await datos.frases();
      dibujar();
    } catch (e) { if (vivo) aviso(mensaje(e)); }
  };
  const contar = () => { const i = $('[name=t]'); $('[data-quedan]').textContent = i.value ? `Quedan ${MAX - i.value.length} letras.` : AYUDA; };
  const enviar = async (e) => {
    e.preventDefault();
    const i = e.target.t, t = i.value.trim();
    if (ocupado) return;
    if (!t) { aviso('Está vacío: escribe algo antes.'); return i.focus(); }
    ocupado = true;
    try {
      const ha = await meterEnBote('bingo', t);
      if (ha) aviso('Idea añadida.');
      if (ha !== null && vivo) { i.value = ''; contar(); }
      await cargar();
    } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; if (vivo) i.focus(); }
  };
  const escribir = (e) => {
    if (e.target.name === 't') contar();
  };
  const borrar = async (x) => {
    if (!(await confirmar('Quitar la idea', `«${x.texto}» no se volverá a proponer. Los cartones que ya la tienen no cambian.`, 'Quitar', { oscura: true }))) return;
    await quitar(x.id);
    await cargar();
  };
  const pulsar = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const t = b.dataset;
    try {
      if ('volver' in t) return volver('#/bingo');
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
