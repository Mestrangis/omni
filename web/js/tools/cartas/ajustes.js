// Ajustes del juego (solo admin) y la parte de Cartas del panel de admin.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { icono } from './carta.js';
import { sub, pasos, hojaPalabra } from './piezas.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';

const REGLAS = [['palabras', 'Palabras por búsqueda', 'Máximo que se puede escribir en el buscador.', 1, 20],
  ['pistas', 'Palabras por tanda', 'Cuántas pistas le salen a cada persona en cada tanda. Una por carta como mucho.', 0, 20],
  ['rotacion', 'Cada cuántas horas cambian', 'Las pistas cambian cada tanto tiempo, contando desde las 12:00. Con 24, cada día a mediodía.', 1, 168, 'h'],
  ['antiguedad', 'Días para entrar en las pistas', 'Salen primero las cartas que llevan creadas este tiempo. Si no hay bastantes, se completa con las más nuevas.', 0, 365, 'd']];
const quedan = (f) => { const n = Math.ceil((new Date(f) - Date.now()) / 864e5); return n === 1 ? 'queda 1 día' : `quedan ${n} días`; };

export function montar(raiz) {
  let a = null, r = null, vivo = true, ocupado = false;
  const hayCambios = () => a && REGLAS.some(([k]) => r[k] !== a.reglas[k]);
  function dibujar() {
    if (!vivo) return;
    if (gente.yo() && !gente.yo().es_admin) return void reemplazar('#/cartas');
    pintar(raiz, html`<div class="pagina crt-pag">${sub('Ajustes del juego', 'Panel de admin')}<p class="suave">Reglas de las cartas para todo el grupo.</p>${!a ? html`<p class="vacio">Cargando…</p>` : html`
      ${REGLAS.map(([k, n, t, min, max, su]) => html`<div class="panel crt-paso-fila"><div><b>${n}</b><small>${t}</small></div>${pasos(k, r[k], min, max, su, n)}</div>`)}
      <button class="boton principal" data-guardar ${hayCambios() && !ocupado ? '' : 'disabled'}>Guardar cambios</button>
      <h2 class="etiqueta" style="margin-top:8px">Castigos activos</h2><div class="panel">${a.castigos.map((c) => html`<div class="fila">${gente.avatar(c.usuario, 36)}<span class="crece"><b>${gente.nombreDe(c.usuario)}</b><small>Sin crear cartas · ${quedan(c.hasta)} · por «${c.palabra}»</small></span><button class="boton secundario" style="width:auto;min-height:44px;font-size:14px" data-levantar="${c.usuario}">Levantar</button></div>`)}
        ${!a.castigos.length && html`<p class="vacio">Nadie está castigado.</p>`}</div>`}</div>`);
  }
  const cargar = async () => {
    try { const n = await datos.admin.estado(); if (!hayCambios()) r = { ...n.reglas }; a = n; dibujar(); } catch (x) { aviso(mensaje(x)); }
  };
  const pulsar = async (e) => {
    const b = e.target.closest('button');
    if (!b || ocupado) return;
    const d = b.dataset;
    if ('volver' in d) return volver('#/admin');
    if (d.mm) {
      const [, , , min, max] = REGLAS.find(([k]) => k === d.mm);
      r[d.mm] = Math.min(max, Math.max(min, r[d.mm] + +d.d));
      dibujar();
      raiz.querySelector(`[data-mm="${d.mm}"][data-d="${d.d}"]`).focus({ preventScroll: true });
      return;
    }
    ocupado = true;
    try {
      if ('guardar' in d) { dibujar(); await datos.admin.ajustes(r); a.reglas = { ...r }; aviso('Guardado.'); }
      if (d.levantar) { await datos.admin.levantar(d.levantar); await cargar(); aviso('Castigo levantado.'); }
    } catch (x) { aviso(mensaje(x)); }
    ocupado = false;
    dibujar();
  };
  raiz.addEventListener('click', pulsar);
  const baja = gente.alCambiar(dibujar);
  dibujar(); cargar();
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); };
}

export function montarAdmin(el) {
  let a = null, vivo = true;
  const n = (c, uno, varios) => `${c} ${c === 1 ? uno : varios}`;
  const dibujar = () => vivo && pintar(el, html`<section class="bloque"><h2 class="etiqueta">Cartas${a?.sospechosas.length > 0 && ` · ${n(a.sospechosas.length, 'palabra sospechosa', 'palabras sospechosas')}`}</h2><div class="panel">
    ${a?.sospechosas.map((p) => html`<button class="fila" data-s="${p.id}"><span style="color:var(--c-peligro)">${icono('aviso', 20)}</span><span class="crece"><b>«${p.palabra}»</b><small>${n(p.avisos, 'aviso', 'avisos')} · en el tablón de pistas</small></span>${icono('adelante', 16)}</button>`)}
    <a class="fila" href="#/cartas/ajustes">${icono('cartas', 20)}<span class="crece">Ajustes del juego<small>${a ? `${a.reglas.palabras} palabras · ${a.reglas.pistas} pistas cada ${a.reglas.rotacion} h · ${a.reglas.antiguedad} días${a.castigos.length ? ` · ${n(a.castigos.length, 'castigo', 'castigos')}` : ''}` : 'Cargando…'}</small></span>${icono('adelante', 16)}</a></div></section>`);
  const cargar = () => datos.admin.estado().then((x) => { a = x; dibujar(); }).catch((x) => vivo && aviso(mensaje(x)));
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) hojaPalabra(a.sospechosas.find((p) => p.id === b.dataset.s), cargar); });
  dibujar(); cargar();
  const baja = datos.enDirecto(cargar);
  return () => { vivo = false; baja(); };
}
