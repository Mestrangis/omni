// Piezas comunes: avisos, hojas, confirmaciones, fechas y vibracion.
import { html, crear } from './html.js';

export const nativa = !!window.Capacitor?.isNativePlatform?.();
const plugin = (n) => window.Capacitor.registerPlugin(n);
export const Haptics = nativa ? plugin('Haptics') : null;
export const AppNativa = nativa ? plugin('App') : null;
export const Icono = nativa ? plugin('Icono') : null;
export const Barra = nativa ? plugin('StatusBar') : null;

export function vibrar(ms = 15) {
  if (Haptics) Haptics.vibrate({ duration: ms }).catch(() => {});
  else navigator.vibrate?.(ms);
}

let tAviso;
// Con boton ("Deshacer"), dura mas: alPulsar() se llama una vez.
export function aviso(texto, { boton, alPulsar } = {}) {
  document.querySelector('.aviso')?.remove();
  const el = crear(html`<div class="aviso${boton ? ' con-boton' : ''}" role="status">${boton ? html`<span>${texto}</span><button type="button">${boton}</button>` : texto}</div>`);
  el.querySelector('button')?.addEventListener('click', () => { el.remove(); alPulsar(); });
  document.body.append(el);
  clearTimeout(tAviso);
  tAviso = setTimeout(() => el.remove(), boton ? 8000 : 3800);
}

// Capas abiertas encima de la pantalla: el boton atras de Android cierra la ultima.
const capas = [];
export function abrirCapa(el, alCerrar) {
  const antes = document.activeElement;
  const capa = {
    el,
    cerrar() {
      const i = capas.indexOf(capa);
      if (i < 0) return;
      capas.splice(i, 1);
      el.remove();
      antes?.focus?.({ preventScroll: true });
      alCerrar?.();
    },
  };
  capas.push(capa);
  document.body.append(el);
  return capa;
}
export const cerrarUltima = () => { const c = capas.at(-1); c?.cerrar(); return !!c; };
export const cerrarCapas = () => { while (cerrarUltima()); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarUltima(); });

// Hoja inferior con opciones. Devuelve el id elegido o null.
// "alPulsar" de una opcion se llama dentro del mismo toque (p. ej. para abrir el selector de archivos en iPhone).
export function elegir({ titulo, texto, opciones, oscura = false }) {
  return new Promise((ok) => {
    let elegido = null;
    const el = crear(html`<div class="velo${oscura ? ' oscura' : ''}"><section class="hoja" role="dialog" aria-modal="true" aria-label="${titulo}">
      <h2>${titulo}</h2>${texto && html`<p>${texto}</p>`}
      ${opciones.map((o) => html`<button class="boton ${o.clase ?? 'secundario'}" data-id="${o.id}">${o.icono}${o.nombre}</button>`)}
      <button class="boton fantasma" data-cerrar>Cancelar</button></section></div>`);
    const capa = abrirCapa(el, () => ok(elegido));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]');
      if (b) { elegido = b.dataset.id; opciones.find((o) => o.id === elegido)?.alPulsar?.(); }
      if (b || e.target === el || e.target.closest('[data-cerrar]')) capa.cerrar();
    });
    el.querySelector('button').focus({ preventScroll: true });
  });
}
export const confirmar = async (titulo, texto, si, { peligro = true, oscura = false } = {}) =>
  (await elegir({ titulo, texto, oscura, opciones: [{ id: 'si', nombre: si, clase: peligro ? 'peligro' : 'principal' }] })) === 'si';

// Pide uno o varios datos en una hoja. "alEnviar" puede lanzar un Error: se muestra y la hoja sigue abierta.
export function pedirDatos({ titulo, texto, campos, boton = 'Guardar', alEnviar }) {
  return new Promise((ok) => {
    let hecho = false;
    const el = crear(html`<div class="velo"><form class="hoja" role="dialog" aria-modal="true" aria-label="${titulo}">
      <h2>${titulo}</h2>${texto && html`<p>${texto}</p>`}
      ${campos.map((c) => campo(c))}
      <p class="error" role="alert" hidden></p>
      <button class="boton principal">${boton}</button>
      <button type="button" class="boton fantasma" data-cerrar>Cancelar</button></form></div>`);
    const capa = abrirCapa(el, () => ok(hecho));
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-cerrar]')) capa.cerrar(); });
    const form = el.querySelector('form');
    enviar(form, async (d) => { await alEnviar(d); hecho = true; capa.cerrar(); });
    form.querySelector('input').focus();
  });
}

export const campo = (c) => html`<label class="campo"><span>${c.nombre}</span>
  <input name="${c.id}" type="${c.tipo ?? 'text'}" value="${c.valor ?? ''}" placeholder="${c.ejemplo ?? ''}"
    ${c.codigo ? CODIGO : ''} autocomplete="${c.auto ?? 'off'}" maxlength="${c.max ?? 60}" ${c.opcional ? '' : OBLIGATORIO}>
  ${c.ayuda && html`<small>${c.ayuda}</small>`}</label>`;
import { crudo } from './html.js';
const CODIGO = crudo('inputmode="numeric" pattern="[0-9]{4}" title="Cuatro cifras" class="codigo"');
const OBLIGATORIO = crudo('required');

// Envio de formulario con boton bloqueado y errores a la vista.
export function enviar(form, f) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = form.querySelector('button:not([type=button])'), err = form.querySelector('.error');
    if (b.disabled) return;
    b.disabled = true;
    err.hidden = true;
    try { await f(Object.fromEntries(new FormData(form))); }
    catch (x) { err.textContent = (await import('./nube.js')).mensaje(x); err.hidden = false; }
    finally { b.disabled = false; }
  });
}

export const hora = (f) => new Date(f).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const dia0 = (f) => { const d = new Date(f); d.setHours(0, 0, 0, 0); return d; };
export const diaCorto = (f) => new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short',
  year: new Date(f).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }).replace('.', '');
export function fecha(f) {
  const dif = Math.round((dia0(Date.now()) - dia0(f)) / 864e5);
  return `${dif === 0 ? 'Hoy' : dif === 1 ? 'Ayer' : diaCorto(f)}, ${hora(f)}`;
}
export function hace(f) {
  const s = (Date.now() - new Date(f)) / 1000;
  if (s < 60) return 'ahora';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  const d = Math.round((dia0(Date.now()) - dia0(f)) / 864e5);
  return d === 1 ? `ayer, ${hora(f)}` : d < 7 ? `hace ${d} días` : diaCorto(f);
}
export const dias = (n) => (n === 1 ? '1 día' : `${n.toLocaleString('es-ES')} días`);
