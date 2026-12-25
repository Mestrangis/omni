// Una carta de tu coleccion: girar, regalar y editar.
import { html, crear, pintar, crudo } from '../../core/html.js';
import { abrirCapa, aviso, elegir, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as novedades from '../../core/novedades.js';
import * as datos from './datos.js';
import { icono, anverso, reverso, animar, numero, dosCaras, giratoria } from './carta.js';
import { atras } from '../../core/rutas.js';
import { botonVolver } from '../../core/volver.js';
import { deDonde } from './piezas.js';
import { vecina as vecinaColeccion, vecinaCreada } from './coleccion.js';
import { botonTienen, abrirTienen } from './tienen.js';
import { teclaLibre } from '../../core/pc.js';
import { reemplazar } from '../../core/rutas.js';
import { esperar } from '../../core/espera.js';

let llega = 0; // -1 o 1: la carta entra por ese lado

// En el PC la carta se abre en grande encima de la pantalla: flechas para pasar, clic o G para girarla y Esc para cerrar.
export function visor(id, { creadas = false, alCerrar } = {}) {
  const vecina = creadas ? vecinaCreada : vecinaColeccion, mando = (p, n, d) => html`<button class="crt-visor-paso" data-paso="${p}" aria-label="${n}">${crudo(`<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`)}</button>`;
  const el = crear(html`<div class="crt-visor" role="dialog" aria-modal="true" aria-label="Carta" tabindex="-1">${mando(-1, 'Carta anterior', 'M15 4l-8 8 8 8')}<div class="crt-visor-caja"></div>${mando(1, 'Carta siguiente', 'M9 4l8 8-8 8')}</div>`), caja = el.children[1];
  let fin = null, x0 = 0, y0 = 0;
  const capa = abrirCapa(el, () => { removeEventListener('keydown', tecla); fin?.(); alCerrar?.(); });
  const poner = (otra) => {
    fin?.(); caja.replaceChildren(); id = otra; novedades.abrir(otra);
    fin = montar(caja, id, { cerrar: () => capa.cerrar(), ir: poner, vecina });
    for (const b of el.querySelectorAll('[data-paso]')) b.disabled = !vecina(id, +b.dataset.paso);
  };
  const pasar = (p) => { const otra = vecina(id, p); if (otra) { llega = p; poner(otra); } };
  const girar = () => caja.querySelector('[data-a="girar"]')?.click();
  const tecla = (e) => {
    if (!teclaLibre(e)) return;
    const p = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (p) { e.preventDefault(); pasar(p); } else if (e.key.toLowerCase() === 'g' && !e.repeat) girar();
  };
  addEventListener('keydown', tecla);
  el.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-paso]');
    if (b) return pasar(+b.dataset.paso);
    if (!e.detail || Math.hypot(e.clientX - x0, e.clientY - y0) > 6) return; // era un arrastre
    if (e.target.closest('[data-a]')) return;
    if (e.target.closest('.crt-mesa')) girar();
    else if (e.target === el || e.target.matches('.crt-visor-caja, .crt-ver')) capa.cerrar();
  });
  poner(id);
  el.focus({ preventScroll: true });
  return capa;
}

// enVisor: { cerrar, ir, vecina } si esta dentro del visor del PC.
export function montar(raiz, id, enVisor = null) {
  const vecina = enVisor?.vecina ?? vecinaColeccion, salir = enVisor?.cerrar ?? (() => atras('#/cartas', '#/cartas'));
  const donde = deDonde();
  let giro = null, vivo = true, parar = null, antes = '', cargada = false;
  const cerrarX = html`<button class="cuadrado" data-a="volver" aria-label="Cerrar">${icono('cerrar', 18)}</button>`;
  function dibujar() {
    if (!vivo) return;
    const e = datos.todo(), c = datos.una(id);
    if (!c) {
      antes = '';
      pintar(raiz, html`<div class="crt-ver"><header>${enVisor ? cerrarX : botonVolver(donde, html`data-a="volver"`)}</header><p class="vacio">${cargada ? 'Esta carta no está en tu colección.' : esperar()}</p></div>`);
      return;
    }
    const mia = c.creador === miId(), tengo = !!c.origen, fav = datos.esFavorita(id), s = String(html`<div class="crt-ver r-${c.rareza}">
      <header>${!enVisor && botonVolver(donde, html`data-a="volver"`)}<span class="crt-num">${numero(c, datos.cuenta().total)}</span>
        ${tengo && html`<button class="cuadrado crt-fav" data-a="favorita" aria-pressed="${String(fav)}" aria-label="Favorita">${icono(fav ? 'estrella' : 'estrellaVacia', 18)}</button>`}
        ${mia && html`<button class="cuadrado" data-a="opciones" aria-label="Más opciones">${icono('opciones', 18)}</button>`}${enVisor && cerrarX}</header>
      <div class="crt-mesa">${dosCaras(anverso(c, { viva: true, ancho: 1000 }), reverso(c, e, botonTienen(c)))}</div>
      <div class="crt-autores"><div class="crt-autor">${gente.avatar(c.creador, 24)}<span>Creada por <b>${gente.nombreDe(c.creador)}</b></span></div>
        ${c.descubierta_en && html`<div class="crt-autor">${gente.avatar(c.descubierta_por, 24)}<span>Descubierta por <b>${gente.nombreDe(c.descubierta_por)}</b>${c.comunitaria && ' · comunitaria'}</span></div>`}${enVisor && botonTienen(c)}</div>
      <p class="suave" style="text-align:center">${enVisor ? html`<kbd>G</kbd> o clic para girarla \u00b7 <kbd>\u2190</kbd> <kbd>\u2192</kbd> para pasar \u00b7 <kbd>Esc</kbd> para cerrar` : 'Desliza la carta para girarla y el fondo para pasar a otra. Mantén el dedo en la carta y muévelo para ver el brillo.'}</p>
      <footer><button class="boton secundario" data-a="girar">${icono('reiniciar', 18)}Girar</button>${mia && html`<button class="boton principal" data-a="regalar">${icono('regalo', 18)}Regalar</button>`}</footer></div>`);
    if (s === antes) return;
    antes = raiz.innerHTML = s;
    antes = s;
    const mesa = raiz.querySelector('.crt-mesa');
    const angulo = giro?.angulo() ?? 0;
    parar?.(); giro?.parar();
    parar = animar(mesa);
    giro = giratoria(mesa, angulo);
    if (llega) { mesa.classList.add(llega > 0 ? 'entra-d' : 'entra-i'); llega = 0; }
  }

  // Deslizar el fondo (no la carta) a un lado pasa a la carta anterior o siguiente.
  let pase = null;
  const mesa = () => raiz.querySelector('.crt-mesa');
  const empieza = (e) => {
    if (!e.isPrimary || e.button || pase || e.target.closest('.crt-mesa, button, a, .velo')) return;
    pase = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, lado: null };
  };
  const mueve = (e) => {
    if (pase?.id !== e.pointerId) return;
    const dx = e.clientX - pase.x, dy = e.clientY - pase.y, m = mesa();
    if (pase.lado === null) {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.3 || !m) { pase = null; return; }
      pase.lado = true;
      m.classList.remove('vuelve', 'entra-d', 'entra-i');
      m.classList.add('pasando');
    }
    // Si no hay carta por ese lado, se resiste.
    const hay = vecina(id, dx < 0 ? 1 : -1);
    m.style.translate = `${hay ? dx : dx * 0.25}px 0`;
    m.style.opacity = hay ? String(1 - Math.min(0.6, Math.abs(dx) / 600)) : '';
  };
  const suelta = (e) => {
    if (pase?.id !== e.pointerId) return;
    const { lado, x, t } = pase, m = mesa();
    pase = null;
    if (!lado || !m) return;
    const dx = e.clientX - x, rapido = Math.abs(dx) / Math.max(1, e.timeStamp - t) > 0.5;
    const paso = dx < 0 ? 1 : -1, otra = e.type === 'pointerup' && (Math.abs(dx) > 70 || (rapido && Math.abs(dx) > 30)) ? vecina(id, paso) : null;
    m.classList.remove('pasando');
    m.classList.add('vuelve');
    if (!otra) { m.style.translate = ''; m.style.opacity = ''; return; }
    m.style.translate = `${-paso * innerWidth * 0.8}px 0`;
    m.style.opacity = '0';
    llega = paso;
    setTimeout(() => { if (!vivo) return; if (enVisor) enVisor.ir(otra); else reemplazar(`#/cartas/${otra}`); }, 180);
  };
  raiz.addEventListener('pointerdown', empieza);
  raiz.addEventListener('pointermove', mueve);
  raiz.addEventListener('pointerup', suelta);
  raiz.addEventListener('pointercancel', suelta);
  const acciones = {
    volver: salir,
    girar: () => giro?.girar(),
    async favorita() {
      const si = !datos.esFavorita(id);
      try { await datos.favorita(id, si); } catch (x) { aviso(mensaje(x)); }
    },
    regalar: (c) => regalar(c),
    tienen: (c) => abrirTienen(c),
    async opciones(c) {
      const que = await elegir({ titulo: c.nombre, opciones: [
        { id: 'editar', nombre: 'Editar', icono: icono('editar', 18) },
        { id: 'borrar', nombre: 'Borrar la carta', clase: 'peligro', icono: icono('borrar', 18) }] });
      if (que === 'editar') location.hash = `#/cartas/${id}/editar`;
      if (que === 'borrar' && await confirmar('¿Borrar la carta?', 'Desaparece de todas las colecciones y no se puede deshacer.', 'Borrar para siempre')) {
        try { await datos.borrar(id); salir(); aviso('Carta borrada.'); } catch (x) { aviso(mensaje(x)); }
      }
    },
  };
  const pulsar = (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) acciones[a](datos.una(id)); };
  raiz.addEventListener('click', pulsar);
  const bajas = [datos.alCambiar(dibujar), gente.alCambiar(dibujar), datos.enDirecto(() => {})];
  dibujar();
  datos.cargarCache();
  datos.refrescar().then(() => { cargada = true; dibujar(); }, (x) => { if (!datos.una(id)) aviso(mensaje(x)); });
  return () => {
    vivo = false; parar?.(); giro?.parar(); raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f());
    raiz.removeEventListener('pointerdown', empieza); raiz.removeEventListener('pointermove', mueve);
    raiz.removeEventListener('pointerup', suelta); raiz.removeEventListener('pointercancel', suelta);
  };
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
