// Botes de palabras y preguntas: meter cosas (con aviso de repetidas), ver lo tuyo.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, cabecera, tono as etiquetaTono, ajustar } from './piezas.js';
import { meterEnBote } from './motor.js';
import { limpia, faltaAlgo } from './contenido.js';
import { montarApartadas } from './nomola.js';
import { esperar } from '../../core/espera.js';

const NOMBRE = { palabras: 'Palabras', preguntas: 'Preguntas' };
const seg = (bote) => html`<div class="az-seg" role="tablist">${['palabras', 'preguntas'].map((b) => html`<a href="#/juegos/bote/${b}" data-pestana="#/juegos/bote" ${b === bote ? html`aria-current="page"` : ''}>${NOMBRE[b]}</a>`)}</div>`;

export function montar(raiz, bote) {
  let vivo = true, tot = null, mias = null, tono = 'suave', ocupado = false, texto = '';
  const pregunta = bote === 'preguntas';
  // La pagina y, debajo, lo apartado (solo el admin): cada parte se pinta por su cuenta.
  pintar(raiz, html`<div class="pagina az jg"><div class="jg-parte" data-hoja></div><section class="az-sec" style="gap:8px" data-apartadas></section></div>`);
  const hoja = raiz.querySelector('[data-hoja]');
  function dibujar() {
    if (!vivo) return;
    const n = tot?.[bote];
    pintar(hoja, html`${cabecera('Los botes')}
      ${seg(bote)}
      <div class="jg-total"><b class="az-dsp">${n ?? '…'}</b><span>${pregunta ? 'preguntas' : 'palabras'} en el bote</span>
        ${pregunta && tot && html`<div class="jg-tonos">${Object.keys(datos.TONOS).map((t) => html`<span>${etiquetaTono(t)} ${tot.tonos?.[t] ?? 0}</span>`)}</div>`}</div>
      <form class="az-sec jg-meter" data-meter>
        <h2 class="az-etq">${pregunta ? 'Mete una pregunta' : 'Mete una palabra'}</h2>
        ${pregunta && html`<p class="jg-prefijo">¿Quién es más probable que…</p>`}
        <input class="az-campo" name="t" maxlength="160" autocomplete="off" value="${texto}" placeholder="${pregunta ? 'acabe casándose en Las Vegas' : 'Un personaje, una cosa, un famoso…'}" aria-label="${pregunta ? 'Pregunta' : 'Palabra'}">
        ${pregunta && html`<div class="az-seg" role="radiogroup" aria-label="Tono">${Object.entries(datos.TONOS).map(([k, v]) => html`<button type="button" data-tono="${k}" aria-pressed="${String(k === tono)}">${v}</button>`)}</div>`}
        <button class="az-btn oro" ${ocupado ? 'disabled' : ''}>${icono('mas', 20)}<span>Al bote</span></button></form>
      <section class="az-sec" style="gap:8px"><h2 class="az-etq">Lo que has metido tú${mias ? ` · ${mias.length}` : ''}</h2>
        ${!mias ? html`<p class="az-texto">${esperar('poco')}</p>` : !mias.length ? html`<p class="az-texto">Nada todavía. Los demás tampoco verán lo tuyo: solo el total.</p>`
          : html`<div class="jg-lista">${mias.map((e) => html`<div><span class="crece">${pregunta ? `…${e.texto}` : e.texto}${e.tono && html` ${etiquetaTono(e.tono)}`}${e.apartada_en && html`<small>Apartada: no sale</small>`}</span>
            <button type="button" class="az-cuadro" data-quitar="${e.id}" aria-label="Quitar ${e.texto}">${icono('papelera', 16)}</button></div>`)}</div>`}</section>`);
    ajustar(raiz);
  }
  const cargar = async () => {
    try { [tot, mias] = await Promise.all([datos.totales(), datos.mias(bote)]); dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); }
  };
  Promise.all([datos.totalesGuardados(), datos.miasGuardadas(bote)]).then(([t, m]) => { if (!mias && t && m) { tot = t; mias = m; dibujar(); } });
  async function meter(t) {
    const ha = await meterEnBote(bote, t, { tono: pregunta ? tono : null });
    if (ha) aviso(pregunta ? 'Pregunta al bote.' : 'Palabra al bote.');
    if (ha !== null) texto = '';
  }
  const enviar = async (e) => {
    e.preventDefault();
    if (ocupado || faltaAlgo(e.target)) return;
    const t = e.target.t.value.trim();
    texto = t; ocupado = true; dibujar();
    try { await meter(limpia(t)); }
    catch (x) { aviso(mensaje(x)); }
    finally { ocupado = false; await cargar(); raiz.querySelector('[name=t]')?.focus(); }
  };
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/juegos');
    const t = e.target.closest('[data-tono]');
    if (t) { texto = raiz.querySelector('[name=t]').value; tono = t.dataset.tono; return dibujar(); }
    const q = e.target.closest('[data-quitar]');
    if (q && (await confirmar('Quitar del bote', 'Deja de poder salir en los juegos.', 'Quitar', { oscura: true }))) {
      try { await datos.quitar(q.dataset.quitar); await cargar(); } catch (x) { aviso(mensaje(x)); }
    }
  };
  raiz.addEventListener('submit', enviar);
  raiz.addEventListener('click', pulsar);
  dibujar();
  cargar();
  const baja = montarApartadas(raiz.querySelector('[data-apartadas]'), bote, cargar);
  return () => { vivo = false; baja(); raiz.removeEventListener('submit', enviar); raiz.removeEventListener('click', pulsar); };
}
