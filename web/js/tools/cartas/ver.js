// Una carta de tu coleccion: girar, regalar y editar.
import { html, crear, pintar } from '../../core/html.js';
import { abrirCapa, aviso, elegir, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { icono, anverso, reverso, animar, numero, dosCaras, giratoria } from './carta.js';
import { volver } from '../../app.js';

export function montar(raiz, id) {
  let giro = null, vivo = true, parar = null, antes = '', cargada = false;
  function dibujar() {
    if (!vivo) return;
    const e = datos.todo(), c = datos.una(id);
    if (!c) {
      antes = '';
      pintar(raiz, html`<div class="crt-ver"><header><button class="cuadrado" data-a="volver" aria-label="Cerrar">${icono('cerrar', 18)}</button></header><p class="vacio">${cargada ? 'Esta carta no está en tu colección.' : 'Cargando…'}</p></div>`);
      return;
    }
    const mia = c.creador === miId(), s = String(html`<div class="crt-ver r-${c.rareza}">
      <header><button class="cuadrado" data-a="volver" aria-label="Cerrar">${icono('cerrar', 18)}</button><span class="crt-num">${numero(c)} / ${e.maximo}</span>
        ${(mia || gente.yo()?.es_admin) && html`<button class="cuadrado" data-a="opciones" aria-label="Más opciones">${icono('opciones', 18)}</button>`}</header>
      <div class="crt-mesa">${dosCaras(anverso(c, { viva: true, ancho: 1000 }), reverso(c, e))}</div>
      <div class="crt-autores"><div class="crt-autor">${gente.avatar(c.creador, 24)}<span>Creada por <b>${gente.nombreDe(c.creador)}</b></span></div>
        ${c.descubierta_en && html`<div class="crt-autor">${gente.avatar(c.descubierta_por, 24)}<span>Descubierta por <b>${gente.nombreDe(c.descubierta_por)}</b>${c.comunitaria && ' · comunitaria'}</span></div>`}</div>
      <p class="suave" style="text-align:center">Desliza hacia un lado para girarla. Mantén el dedo un momento y muévelo para ver el brillo.</p>
      <footer><button class="boton secundario" data-a="girar">${icono('reiniciar', 18)}Girar</button>${mia && html`<button class="boton principal" data-a="regalar">${icono('regalo', 18)}Regalar</button>`}</footer></div>`);
    if (s === antes) return;
    antes = raiz.innerHTML = s;
    antes = s;
    const mesa = raiz.querySelector('.crt-mesa');
    const angulo = giro?.angulo() ?? 0;
    parar?.(); giro?.parar();
    parar = animar(mesa);
    giro = giratoria(mesa, angulo);
  }
  const acciones = {
    volver: () => volver('#/cartas'),
    girar: () => giro?.girar(),
    regalar: (c) => regalar(c),
    async opciones(c) {
      const que = await elegir({ titulo: c.nombre, opciones: [
        c.creador === miId() && { id: 'editar', nombre: 'Editar', icono: icono('editar', 18) },
        { id: 'borrar', nombre: 'Borrar la carta', clase: 'peligro', icono: icono('borrar', 18) }].filter(Boolean) });
      if (que === 'editar') location.hash = `#/cartas/${id}/editar`;
      if (que === 'borrar' && await confirmar('¿Borrar la carta?', 'Desaparece de todas las colecciones y no se puede deshacer.', 'Borrar para siempre')) {
        try { await datos.borrar(id); volver('#/cartas'); aviso('Carta borrada.'); } catch (x) { aviso(mensaje(x)); }
      }
    },
  };
  const pulsar = (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) acciones[a](datos.una(id)); };
  raiz.addEventListener('click', pulsar);
  const bajas = [datos.alCambiar(dibujar), gente.alCambiar(dibujar), datos.enDirecto(() => {})];
  dibujar();
  datos.cargarCache();
  datos.refrescar().then(() => { cargada = true; dibujar(); }, (x) => { if (!datos.una(id)) aviso(mensaje(x)); });
  return () => { vivo = false; parar?.(); giro?.parar(); raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}

async function regalar(c) {
  let tienen;
  try { tienen = new Set(await datos.quienTiene(c.id)); } catch (x) { return aviso(mensaje(x)); }
  const elegidas = new Set(), l = gente.gente().filter((p) => p.activo && p.id !== miId());
  const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Regalar carta"><h2>Regalar «${c.nombre}»</h2>
    <p>Les aparece en la colección sin acertar las claves. Un regalo no cuenta como descubrimiento.</p>
    ${l.length > 6 && html`<label class="campo"><input type="search" placeholder="Buscar amigo" aria-label="Buscar amigo"></label>`}
    <div class="crt-elige">${l.map((p) => html`<button role="checkbox" aria-checked="false" data-p="${p.id}" ${tienen.has(p.id) ? 'disabled' : ''}>${gente.avatar(p.id, 34)}<span>${p.nombre}</span>${tienen.has(p.id) ? html`<small>Ya la tiene</small>` : html`<span class="crt-marca">${icono('hecho', 14)}</span>`}</button>`)}</div>
    <p class="error" role="alert" hidden></p>
    <button class="boton principal" data-si disabled>${icono('regalo', 18)}<span>Regalar</span></button><button class="boton fantasma" data-no>Cancelar</button></section></div>`);
  const capa = abrirCapa(el), $si = el.querySelector('[data-si]');
  el.addEventListener('input', (e) => {
    const q = e.target.value.toLocaleLowerCase('es');
    for (const b of el.querySelectorAll('[data-p]')) b.hidden = !gente.nombreDe(b.dataset.p).toLocaleLowerCase('es').includes(q);
  });
  el.addEventListener('click', async (e) => {
    if (e.target === el || e.target.closest('[data-no]')) return capa.cerrar();
    const b = e.target.closest('[data-p]');
    if (b) {
      const si = !elegidas.delete(b.dataset.p);
      if (si) elegidas.add(b.dataset.p);
      b.setAttribute('aria-checked', si);
      $si.disabled = !elegidas.size;
      $si.querySelector('span').textContent = elegidas.size ? `Regalar a ${elegidas.size}` : 'Regalar';
    }
    if (!e.target.closest('[data-si]')) return;
    $si.disabled = true;
    try { const n = await datos.regalar(c.id, [...elegidas]); capa.cerrar(); aviso(n === 1 ? 'Regalada a 1 persona.' : `Regalada a ${n} personas.`); }
    catch (x) { const err = el.querySelector('.error'); err.textContent = mensaje(x); err.hidden = false; $si.disabled = false; }
  });
}
