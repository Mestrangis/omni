// Al acabar una ronda: "No mola" sobre lo que ha salido del bote y "Anadir una" sin salir de la partida.
// Con dos personas (o el admin solo) deja de salir y queda apartado en su bote.
import { html, crear, pintar } from '../../core/html.js';
import { aviso, abrirCapa } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as datos from './datos.js';
import { meterEnBote } from './motor.js';
import { dibujo } from '../../core/iconos.js';
import { BOTES } from './contenido.js';

const PULGAR = 'M7 3h9.2a2 2 0 0 1 1.9 1.4l2.5 7.4a2 2 0 0 1-1.9 2.7H14l.9 4.2a2.2 2.2 0 0 1-4 1.7L7 14.2zM2.5 3H5v11.2H2.5z', MAS = 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z';
const dicho = new Map(); // lo que he dicho de cada cosa: 'apuntado' o 'apartada'
const texto = { apuntado: 'Apuntado: no mola', apartada: 'Apartada' };
const boton = (id) => html`<button type="button" data-nomola="${id}" aria-pressed="${String(dicho.has(id))}" ${dicho.get(id) === 'apartada' ? html`disabled` : ''}>${dibujo(PULGAR, 15)}${texto[dicho.get(id)] ?? 'No mola'}</button>`;
// id: lo que ha salido. juego: con que estilo se abre la hoja ('' para los de siempre).
export const noMola = (bote, id, juego = '') => (id ? html`<div class="jg-nomola">${boton(id)}<button type="button" data-anadeuna="${bote}" data-juego="${juego}">${dibujo(MAS, 13)}Añadir una</button></div>` : '');

document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-nomola]'), a = e.target.closest?.('[data-anadeuna]');
  if (a) return anadir(a.dataset.anadeuna, a.dataset.juego);
  if (!b || b.disabled) return;
  const id = b.dataset.nomola;
  b.disabled = true;
  try {
    const r = await datos.noMola(id);
    if (r === 'quitado') dicho.delete(id); else dicho.set(id, r);
    aviso({ apuntado: 'Apuntado. Si alguien más lo dice, deja de salir.', quitado: 'Quitado: puede seguir saliendo.', apartada: 'Apartada: ya no saldrá más.' }[r]);
  } catch (x) { aviso(mensaje(x)); }
  for (const z of document.querySelectorAll(`[data-nomola="${id}"]`)) z.outerHTML = String(boton(id));
});

async function anadir(bote, juego) {
  const B = BOTES[bote], clase = juego ? `jp jp-${juego}` : 'az jg';
  let ocupado = false;
  const el = crear(html`<div class="velo oscura"><form class="hoja jg-otra ${clase}" role="dialog" aria-modal="true" aria-label="Mete ${B.uno}"><h2>Mete ${B.uno}</h2><div class="az-sec" style="gap:12px" data-campos></div>
    ${juego ? html`<button class="jp-boton"><span>Al bote</span></button><button type="button" class="jp-boton suave" data-cerrar><span>Volver a la partida</span></button>` : html`<button class="az-btn oro"><span>Al bote</span></button><button type="button" class="az-btn linea" data-cerrar><span>Volver a la partida</span></button>`}</form></div>`);
  const f = el.querySelector('form'), campos = el.querySelector('[data-campos]');
  pintar(campos, B.campos([]));
  const capa = abrirCapa(el);
  if (bote === 'impostor') datos.totales().then((t) => { const x = B.leer(f); pintar(campos, B.campos(Object.keys(t.categorias ?? {}).sort((p, q) => p.localeCompare(q, 'es')))); B.poner(f, { texto: x.t, extra: x.extra }); }).catch(() => {});
  el.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]'), t = e.target.closest('[data-tono]');
    if (e.target === el || e.target.closest('[data-cerrar]')) return capa.cerrar();
    if (c) f.categoria.value = c.dataset.cat;
    if (t) for (const x of campos.querySelectorAll('[data-tono]')) x.setAttribute('aria-pressed', String(x === t));
    if (e.target.closest('[data-nombre]')) { const i = f.t.selectionStart ?? f.t.value.length; f.t.setRangeText('{nombre}', i, f.t.selectionEnd ?? i, 'end'); f.t.focus(); }
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const x = B.leer(f);
    if (ocupado) return;
    if (!x.t.trim()) return aviso('Falta por rellenar.');
    ocupado = true;
    try { const ha = await meterEnBote(bote, x.t, { extra: x.extra ?? null, tono: x.tono ?? null }); if (ha) { aviso(B.hecho); capa.cerrar(); } } catch (z) { aviso(mensaje(z)); }
    ocupado = false;
  });
}

// Lo apartado de un bote, para el admin: recuperarlo o borrarlo. Al resto no le sale nada.
export function montarApartadas(el, bote, cambia) {
  let l = null, vivo = true;
  const cargar = async () => { try { l = await datos.apartadas(bote); if (vivo) dibujar(); } catch (e) { console.warn(e); } };
  const dibujar = () => pintar(el, l?.length ? html`<h2 class="az-etq">Apartadas · ${l.length}</h2><p class="az-texto">No salen en los juegos. Solo lo ves tú.</p><div class="jg-lista">${l.map((e) => html`<div><span class="crece jg-linea">${BOTES[bote].linea(e)}</span>
    <button type="button" class="az-btn linea jg-recu" data-recupera="${e.id}"><span>Recuperar</span></button><button type="button" class="az-btn linea jg-recu" data-borra="${e.id}"><span>Borrar</span></button></div>`)}</div>` : '');
  const pulsar = async (e) => {
    const r = e.target.closest('[data-recupera]'), b = e.target.closest('[data-borra]');
    if (!r && !b) return;
    e.stopPropagation();
    if (b && !(await (await import('../../core/ui.js')).confirmar('Borrar del bote', 'Se borra para siempre.', 'Borrar', { oscura: true }))) return;
    try { if (r) { await datos.recuperar(r.dataset.recupera); dicho.delete(r.dataset.recupera); aviso('Vuelve a estar en el bote.'); } else { await datos.borrarApartada(b.dataset.borra); aviso('Borrada.'); } await cargar(); cambia(); } catch (x) { aviso(mensaje(x)); }
  };
  el.addEventListener('click', pulsar);
  cargar();
  return () => { vivo = false; el.removeEventListener('click', pulsar); };
}
