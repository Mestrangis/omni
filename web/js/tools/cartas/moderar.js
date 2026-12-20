// Cartas en Moderacion (solo admin): las pistas con avisos, las de todos y la carta entera con sus claves.
import { html, crear, pintar } from '../../core/html.js';
import { abrirCapa, confirmar, aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { nombreDe } from '../../core/gente.js';
import * as datos from './datos.js';
import { icono, anverso, animar } from './carta.js';
import { pasos } from './piezas.js';

export function montar(el, alCambiar) {
  let a = null, vivo = true;
  const n = (c) => `${c} ${c === 1 ? 'aviso' : 'avisos'}`;
  const dibujar = () => {
    if (!vivo || !a) return;
    const abierto = !!el.querySelector('details')?.open;
    pintar(el, html`${a.sospechosas.length > 0 && html`<section class="bloque"><h2 class="etiqueta">Pistas con avisos · ${a.sospechosas.length}</h2><div class="panel">${a.sospechosas.map((p) => html`<button type="button" class="fila" data-s="${p.id}"><span style="color:var(--c-peligro)">${icono('aviso', 20)}</span><span class="crece"><b>«${p.palabra}»</b><small>${n(p.avisos)} de que no tiene sentido</small></span>${icono('adelante', 16)}</button>`)}</div></section>`}
      ${a.de_todos.length > 0 && html`<details class="crt-detodos" ${abierto ? 'open' : ''}><summary class="etiqueta">Pistas de hoy de todos · ${a.de_todos.length}</summary><div class="panel">${a.de_todos.map((p) => html`<button type="button" class="fila" data-s="${p.id}"><span class="crece"><b>${p.palabra}</b><small>${p.personas.map((u) => nombreDe(u)).join(', ')}</small></span>${p.avisos > 0 && html`<span style="color:var(--c-peligro);font-size:13px">${n(p.avisos)}</span>`}</button>`)}</div></details>`}`);
  };
  const cargar = () => datos.admin.estado().then((x) => { a = x; dibujar(); }, (x) => vivo && aviso(mensaje(x)));
  const pulsar = (e) => { const b = e.target.closest('[data-s]'); if (b) hojaPalabra([...a.sospechosas, ...a.de_todos].find((p) => p.id === b.dataset.s), () => { cargar(); alCambiar(); }); };
  el.addEventListener('click', pulsar);
  cargar();
  return () => { vivo = false; el.removeEventListener('click', pulsar); };
}

// Que hacer con una palabra. "alCambiar" se llama si algo ha cambiado.
export function hojaPalabra(p, alCambiar) {
  let dias = 7, ocupado = false;
  const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Palabra ${p.palabra}"></section></div>`);
  const hoja = el.firstElementChild, capa = abrirCapa(el);
  const dibujar = () => pintar(hoja, html`<h2>${p.palabra}</h2>
    <p>${p.avisos ? `${p.avisos} ${p.avisos === 1 ? 'aviso' : 'avisos'} de que no tiene sentido` : 'Sin avisos'} · carta de hace ${p.dias} ${p.dias === 1 ? 'día' : 'días'}</p>
    <div class="panel"><button class="fila" data-h="ver">${icono('ver', 20)}<span class="crece">Ver la carta<small>Spoiler: verás la carta entera y sus claves</small></span>${icono('adelante', 16)}</button></div>
    <div class="panel"><div class="crt-paso-fila"><div><b>Castigar al creador</b><small>Días sin poder crear cartas</small></div>${pasos('dias', dias, 1, 365, 'd', 'días de castigo')}</div>
      <button class="fila" data-h="castigar" style="justify-content:center;font-weight:500;min-height:50px">Castigar ${dias} ${dias === 1 ? 'día' : 'días'}</button></div>
    <button class="boton peligro" data-h="borrar">${icono('borrar', 18)}Borrar la carta</button>
    ${p.avisos > 0 && html`<button class="boton fantasma" data-h="ignorar">Ignorar los avisos</button>`}
    <button class="boton fantasma" data-h="cerrar">Cerrar</button>`);
  dibujar();
  hoja.querySelector('button').focus({ preventScroll: true });
  el.addEventListener('click', async (e) => {
    if (e.target === el) return capa.cerrar();
    const mm = e.target.closest('[data-mm]');
    if (mm) { dias = Math.min(365, Math.max(1, dias + +mm.dataset.d)); dibujar(); return hoja.querySelector(`[data-d="${mm.dataset.d}"]`).focus(); }
    const que = e.target.closest('[data-h]')?.dataset.h;
    if (!que || ocupado) return;
    if (que === 'cerrar') return capa.cerrar();
    ocupado = true;
    try {
      if (que === 'ver') {
        if (await confirmar('¿Ver la carta?', 'Es un spoiler: la verás entera, con sus claves, aunque no la hayas descubierto.', 'Verla', { peligro: false })) spoiler(await datos.admin.ver(p.id));
      } else if (que === 'borrar') {
        if (!(await confirmar('¿Borrar la carta?', 'Desaparece de todas las colecciones y no se puede deshacer.', 'Borrar para siempre'))) return;
        await datos.admin.borrar(p.id);
        capa.cerrar(); aviso('Carta borrada.'); alCambiar();
      } else {
        await (que === 'castigar' ? datos.admin.castigar(p.id, dias) : datos.admin.ignorar(p.id));
        capa.cerrar(); aviso(que === 'castigar' ? 'Castigo puesto. Puedes levantarlo en Moderación.' : 'Avisos ignorados.'); alCambiar();
      }
    } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
  });
}
export function spoiler(c) {
  const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="${c.nombre}">
    <div class="crt-mesa" style="margin:0 auto;width:220px">${anverso(c, { viva: true, ancho: 800 })}</div>
    <p style="text-align:center">Creada por ${nombreDe(c.creador)} · pide ${c.claves_necesarias} de ${c.claves_total} claves</p>
    <div class="crt-claves">${c.claves.map((v, i) => html`<div><span class="etiqueta">Clave ${i + 1}</span><div class="crt-palabras" style="margin-top:6px">${v.map((t) => html`<span>${t}</span>`)}</div></div>`)}</div>
    <button class="boton secundario">Cerrar</button></section></div>`);
  let parar = null;
  const capa = abrirCapa(el, () => parar?.());
  parar = animar(el.querySelector('.crt-mesa'));
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.boton')) capa.cerrar(); });
}
