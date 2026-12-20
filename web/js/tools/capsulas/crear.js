// Capsula nueva: mensaje, fotos y predicciones (lo que se quiera de los tres), para quien y cuando se abre.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente } from '../../core/gente.js';
import { hueco } from '../../core/lista.js';
import { selector } from '../../core/selector.js';
import { fotoEditada, subir } from '../../core/imagenes.js';
import { reemplazar } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, cielo, cabecera, cara, clave, sumar, dia as decirDia, pantalla } from './piezas.js';

const PLAZOS = [[6, '6 meses'], [12, '1 año'], [24, '2 años'], [60, '5 años']], MAX_FOTOS = 10, MAX_PRED = 10;
// Lo que se esta escribiendo aguanta en la memoria si se sale sin querer. Al sellarla se borra: no queda copia en el movil.
let b = null;
const vacio = () => ({ con: new Set(['mensaje']), mensaje: '', fotos: [], predicciones: [''], todos: true, quien: new Set([miId()]), plazo: 12, dia: '' });
const soltarFotos = () => b?.fotos.forEach((f) => URL.revokeObjectURL(f.ver));
// 256 bits al azar: la direccion de la foto no se puede adivinar.
const secreto = () => `capsula-${[...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('')}`;

export function montar(raiz, { ancho = false } = {}) {
  b ??= vacio();
  let ocupado = '', vivo = true;
  const sel = selector({ personas: () => gente().filter((p) => p.activo).map((p) => p.id), si: () => b.quien, cambia: () => dibujar(), cara: (u) => cara(u, 48) });
  pintar(raiz, html`<div class="${ancho ? 'cp-hoja' : 'pagina cp cp-hoja'} cp-crear">${!ancho && cielo}${cabecera('Nueva cápsula')}
    <div data-h="tipos"></div>
    <label class="cp-papel" data-con="mensaje"><textarea name="mensaje" maxlength="1000" rows="5" aria-label="Mensaje" placeholder="Querido grupo del futuro…">${b.mensaje}</textarea><small data-h="van"></small></label>
    <div data-con="fotos" data-h="fotos"></div><div data-con="prediccion" data-h="pred" class="cp-preds"></div>
    <section class="cp-sec"><h2>Para quién</h2><div data-h="para"></div></section>
    <section class="cp-sec"><h2>Se abre</h2><div data-h="plazos"></div><label class="cp-dia"><span data-h="dia"></span><small data-h="tope"></small><input type="date" name="dia" aria-label="Día en que se abre"></label></section>
    <footer data-h="pie"></footer></div>`);
  const h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
  const dia = () => (b.plazo ? sumar(clave(), b.plazo) : b.dia);
  const lleva = (k) => b.con.has(k);
  const frases = () => (lleva('prediccion') ? b.predicciones.map((x) => x.trim()).filter(Boolean) : []);
  const hay = () => (lleva('mensaje') && b.mensaje.trim()) || (lleva('fotos') && b.fotos.length) || frases().length;
  const contar = () => h.van(`${b.mensaje.length} / 1000`);
  function pie() {
    h.pie(html`<p class="cp-texto">Hasta esa fecha nadie verá el contenido, ni tú. Solo que existe.</p><button type="button" class="cp-boton" data-sellar ${ocupado || !hay() || !dia() || (!b.todos && !b.quien.size) ? 'disabled' : ''}>${ocupado || 'Sellar cápsula'}</button>`);
  }
  function dibujar() {
    if (!vivo) return;
    const tope = datos.maxAnos(), hoy = clave();
    if (b.plazo > tope * 12) b.plazo = 12;
    h.tipos(html`<div class="cp-tipos" role="group" aria-label="Qué lleva dentro">${[['mensaje', 'Mensaje'], ['fotos', 'Fotos'], ['prediccion', 'Predicción']].map(([k, n]) => html`<button type="button" data-tipo="${k}" aria-pressed="${String(lleva(k))}">${icono(k, 15)}${n}</button>`)}</div>`);
    for (const el of raiz.querySelectorAll('[data-con]')) el.hidden = !lleva(el.dataset.con);
    contar();
    h.fotos(html`<div class="cp-subir">${b.fotos.map((f, i) => html`<span><img src="${f.ver}" alt="Foto ${i + 1}"><button type="button" data-quita="${i}" aria-label="Quitar la foto ${i + 1}">${icono('cerrar', 12)}</button></span>`)}${b.fotos.length < MAX_FOTOS && html`<button type="button" class="otra" data-foto>${icono('camara', 20)}Foto</button>`}</div>`);
    h.para(html`<div class="cp-seg" role="radiogroup" aria-label="Para quién">${[[true, 'Todo el grupo'], [false, 'Elegir personas']].map(([v, n]) => html`<button type="button" role="radio" data-todos="${String(v)}" aria-checked="${String(v === b.todos)}">${n}</button>`)}</div>${!b.todos && sel.pintar()}`);
    h.plazos(html`<div class="cp-plazos" role="radiogroup" aria-label="Cuándo se abre">${PLAZOS.filter(([m]) => m <= tope * 12).map(([m, n]) => html`<button type="button" role="radio" data-plazo="${m}" aria-checked="${String(m === b.plazo)}">${n}</button>`)}<button type="button" role="radio" data-plazo="0" aria-checked="${String(!b.plazo)}">Fecha…</button></div>`);
    const d = dia(), campo = raiz.querySelector('[name=dia]');
    campo.min = sumarDia(hoy); campo.max = sumar(hoy, tope * 12); if (campo.value !== d) campo.value = d;
    h.dia(d ? d.split('-').reverse().join(' · ') : 'Elige un día');
    h.tope(`Máximo: ${tope === 1 ? '1 año' : `${tope} años`}`);
    pie();
  }
  const sumarDia = (k) => { const x = new Date(`${k}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  // Aparte, para no perder el foco mientras se escribe.
  const predicciones = () => h.pred(html`${b.predicciones.map((t, i) => html`<div class="cp-pred">${icono('prediccion')}<input name="p${i}" maxlength="140" autocomplete="off" aria-label="Predicción ${i + 1}" placeholder="${i ? 'Otra predicción' : 'Seguiremos quedando los viernes'}" value="${t}">${b.predicciones.length > 1 && html`<button type="button" data-fuera="${i}" aria-label="Quitar la predicción ${i + 1}">${icono('cerrar', 12)}</button>`}</div>`)}
    ${b.predicciones.length < MAX_PRED && html`<button type="button" class="cp-nada" data-otra>Añadir otra</button>`}<p class="cp-texto">Frases de sí o no. Al abrirla, votaréis si se cumplieron.</p>`);
  async function sellar() {
    const d = dia();
    if (!(await confirmar('Sellar la cápsula', `Se abrirá el ${decirDia(`${d}T12:00:00Z`)}. Hasta entonces nadie podrá leerla, tampoco tú, y no se puede editar.`, 'Sellar', { peligro: false }))) return;
    const este = b, fotos = lleva('fotos') ? b.fotos : [], datosDe = { mensaje: lleva('mensaje') ? b.mensaje : '', predicciones: frases(), para: b.todos ? null : [...b.quien], dia: d };
    ocupado = 'Sellando…'; pie();
    try {
      for (const [i, f] of fotos.entries()) { if (!f.url) { ocupado = `Subiendo foto ${i + 1} de ${fotos.length}…`; if (vivo) pie(); f.url = await subir(f.blob, null, secreto()); } }
      ocupado = 'Sellando…'; if (vivo) pie();
      const id = await datos.crear({ ...datosDe, fotos: fotos.map((f) => f.url) });
      if (b === este) { soltarFotos(); b = null; }
      aviso('Cápsula sellada.');
      if (vivo) { vivo = false; reemplazar(`#/capsulas/${id}`); }
    } catch (e) { ocupado = ''; aviso(mensaje(e)); if (vivo) pie(); }
  }
  const pulsar = async (e) => {
    if (ocupado) return;
    if (!b.todos && sel.pulsar(e)) return;
    const t = e.target.closest('button')?.dataset;
    if (!t) return;
    if ('sellar' in t) return sellar();
    if (t.tipo) { if (!b.con.delete(t.tipo)) b.con.add(t.tipo); dibujar(); if (lleva(t.tipo) && t.tipo !== 'fotos') raiz.querySelector(`[data-con=${t.tipo}] :is(textarea, input)`)?.focus(); return; }
    if ('foto' in t) {
      try { const blob = await fotoEditada('capsula'); if (blob instanceof Blob) { const w = b ?? (b = vacio()); w.fotos.push({ blob, ver: URL.createObjectURL(blob) }); } } catch (x) { aviso(mensaje(x)); }
    }
    if (t.quita) URL.revokeObjectURL(b.fotos.splice(+t.quita, 1)[0].ver);
    if ('otra' in t) { b.predicciones.push(''); predicciones(); raiz.querySelector(`[name=p${b.predicciones.length - 1}]`).focus(); }
    if (t.fuera) { b.predicciones.splice(+t.fuera, 1); predicciones(); }
    if (t.todos) b.todos = t.todos === 'true';
    if (t.plazo) { const antes = dia(); b.plazo = +t.plazo; if (!b.plazo) { b.dia ||= antes; dibujar(); const c = raiz.querySelector('[name=dia]'); try { c.showPicker(); } catch { c.focus(); } } }
    dibujar();
  };
  const escribir = (e) => {
    const { name: n, value: v } = e.target;
    if (n === 'mensaje') { b.mensaje = v; contar(); return pie(); }
    if (n === 'dia') { b.plazo = 0; b.dia = v; return dibujar(); }
    if (/^p\d+$/.test(n)) { b.predicciones[+n.slice(1)] = v; pie(); }
  };
  const abrirDia = (e) => { if (e.target.name === 'dia') try { e.target.showPicker(); } catch { /* se abre solo */ } };
  raiz.addEventListener('input', escribir); raiz.addEventListener('click', abrirDia);
  predicciones();
  const fin = pantalla(raiz, dibujar, pulsar, () => volver('#/capsulas'));
  return () => { vivo = false; fin(); raiz.removeEventListener('input', escribir); raiz.removeEventListener('click', abrirDia); };
}
