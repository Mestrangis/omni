// Una capsula: sellada (cuenta atras), el momento de abrirla (mantener pulsado) y, ya abierta, lo que habia dentro.
import { html, crudo, pintar, crear } from '../../core/html.js';
import { abrirCapa, aviso, confirmar, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as avisos from '../../core/avisos.js';
import { cada } from '../../core/vida.js';
import { gente, miniatura, nombreDe } from '../../core/gente.js';
import { quien, confirmarAnterior } from '../../core/quien.js';
import { irAPestana } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, lacre, cielo, cabecera, volverA, manchas, cara, deQuien, titulo, paraQuien, dia, diaOHoy, partes, llevaba, COMO, pantalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

const MANTENER = 1500, frase = (t) => t[0].toUpperCase() + t.slice(1);
const GRIETAS = ['M177 215 L120 150 L96 90 M120 150 L60 140', 'M177 215 L250 170 L290 110 M250 170 L320 190', 'M177 215 L150 300 L110 360 M150 300 L80 310', 'M177 215 L240 290 L270 380 M240 290 L310 300'];

export function montar(raiz, id, { ancho = false } = {}) {
  let puesta = '', abriendo = false, ocupado = false, vivo = true, soltar = null, recien = false;
  const pagina = (clase, dentro) => html`<div class="${ancho ? 'cp-hoja' : 'pagina cp cp-hoja'} ${clase}">${!ancho && cielo}${dentro}</div>`;
  const poner = (s) => { const t = String(s); if (t === puesta) return; puesta = t; soltar?.(); soltar = null; pintar(raiz, t); };

  function sellada(c) {
    const p = partes(c.abre), caja = (k, v, n) => html`<span><b data-p="${k}">${v}</b><small>${n}</small></span>`, avisa = datos.meAvisa(c.id);
    poner(pagina('sellada', html`${cabecera()}<div class="cp-frasco">${manchas(c, 6)}<div class="brillo"></div><div class="dentro">${lacre(64)}<em>Se abre en</em><div class="cp-reloj" role="timer" aria-label="${p.d} días">${caja('d', '', 'días')}${caja('h', '', 'horas')}${caja('m', '', 'min')}${caja('seg', '', 'seg')}</div><time>el ${dia(c.abre)}</time></div></div>
      <div class="cp-de">${cara(c.autor, 46)}<span><b>${titulo(c)}</b><small>${frase(paraQuien(c))} · sellada ${diaOHoy(c.creado_en) === 'hoy' ? `hoy, ${dia(c.creado_en)}` : `el ${dia(c.creado_en)}`}</small></span></div>
      <p class="cp-fila">${icono('candado')}<span>El contenido está sellado. Nadie puede verlo hasta el día de apertura${datos.mia(c) && ', ni tú'}.</span></p>
      <div class="cp-fila">${icono('campana')}<span id="cp-avisa">Avisarme el día que se abra</span><button type="button" role="switch" data-avisa aria-labelledby="cp-avisa" aria-checked="${String(avisa)}"></button></div>
      ${datos.mia(c) && html`<button type="button" class="cp-nada" data-para>Cambiar para quién es</button><button type="button" class="cp-nada" data-borrar>Borrar la cápsula</button>`}`));
    reloj(c);
  }
  const reloj = (c) => { const p = partes(c.abre); for (const el of raiz.querySelectorAll('[data-p]')) { const v = String(p[el.dataset.p]); if (el.textContent !== v) el.textContent = v; } };

  // El momento de abrirla: siempre de noche. --p va de 0 a 1 mientras se mantiene pulsado.
  function momento(c) {
    poner(html`<div class="${ancho ? '' : 'pagina '}cp cp-momento noche">${cielo}<header class="cp-cab">${volverA()}<h1></h1><i></i></header>
      <div class="rotulo"><time>${dia(c.creado_en)} → ${dia(c.abre)}</time><h1>${datos.mia(c) ? html`Se abre<br>tu cápsula` : html`Se abre la cápsula<br>de ${nombreDe(c.autor)}`}</h1><p>Lleva ${llevaba(c)} cerrada. ${frase(paraQuien(c))}.</p></div>
      <div class="vidriera"><div class="sol"></div><div class="rayos">${[0, 30, 60, 90, 120, 150].map((g) => crudo(`<i style="transform:rotate(${g}deg)"></i>`))}</div>${manchas(c, 5)}<div class="vidrio"></div>
        <svg viewBox="0 0 354 430" preserveAspectRatio="none" aria-hidden="true">${GRIETAS.map((d) => crudo(`<path d="${d}"/>`))}</svg>${cara(c.autor, 96, 'doble')}</div>
      <div class="anillo"><svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="48"/><circle class="va" cx="56" cy="56" r="48"/></svg><button type="button" data-abrir aria-label="Abrir. Mantén pulsado">Abrir</button></div>
      <p class="pie" role="status">Mantén pulsado para abrirla</p><div class="destello"></div></div>`);
    if (!soltar) soltar = mantener(c, raiz.querySelector('.cp-momento'));
  }
  function mantener(c, el) {
    const b = el.querySelector('[data-abrir]');
    let p = 0, dedo = false, antes = 0, cuadro = 0, pulso = 0;
    const paso = (t) => {
      const dt = Math.min(60, t - (antes || t)); antes = t;
      p = Math.max(0, Math.min(1, p + (dedo ? dt : -dt * 2) / MANTENER));
      el.style.setProperty('--p', p.toFixed(3));
      if (dedo && p * 5 > pulso) { pulso++; vibrar(8 + pulso * 4); }
      if (p === 1) { cuadro = 0; return abrir(c, el, () => { p = 0; dedo = false; pulso = 0; antes = 0; el.style.setProperty('--p', 0); }); }
      cuadro = dedo || p > 0 ? requestAnimationFrame(paso) : 0;
    };
    const pon = (v) => { if (abriendo || dedo === v) return; dedo = v; if (v) pulso = Math.floor(p * 5); if (!cuadro) { antes = 0; cuadro = requestAnimationFrame(paso); } };
    const tecla = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pon(e.type === 'keydown'); } };
    // Con un lector de pantalla no se puede mantener: su toque llega como un clic sin puntero.
    const toque = (e) => { if (e.detail === 0 && !dedo && !abriendo) { p = 1; el.style.setProperty('--p', 1); abrir(c, el, () => { p = 0; el.style.setProperty('--p', 0); }); } };
    const abajo = (e) => { if (e.button === 0) { try { b.setPointerCapture(e.pointerId); } catch { /* da igual */ } pon(true); } }, arriba = () => pon(false), nada = (e) => e.preventDefault();
    b.addEventListener('pointerdown', abajo); for (const n of ['pointerup', 'pointercancel', 'blur']) b.addEventListener(n, arriba);
    b.addEventListener('keydown', tecla); b.addEventListener('keyup', tecla); b.addEventListener('click', toque); b.addEventListener('contextmenu', nada);
    return () => cancelAnimationFrame(cuadro);
  }
  async function abrir(c, el, deshacer) {
    if (abriendo) return;
    abriendo = true;
    vibrar(60);
    el.classList.add('ya');
    try {
      await Promise.all([datos.abrir(c.id), new Promise((ok) => setTimeout(ok, 1100))]);
      recien = true; abriendo = false;
      avisos.ver(c.id);
      if (vivo) { dibujar(); scrollTo(0, 0); }
    } catch (e) { abriendo = false; el.classList.remove('ya'); deshacer(); aviso(mensaje(e)); }
  }

  function abierta(c) {
    const k = datos.contenido(c.id), vota = datos.vota(c), yo = miId(), primera = c.abierta_en && `abierta ${diaOHoy(c.abierta_en)}`;
    const pred = (p, i) => { const r = datos.resultado(p), m = p.v[yo];
      return html`<div class="cp-pred">${icono('prediccion')}<span><b>${p.t}</b>${r.gana && html`<small class="${r.gana}">${COMO[r.gana]} · ${r.si} a ${r.no}</small>`}${!vota && !r.gana && html`<small>Sin votos todavía</small>`}</span>
        ${vota && html`<span class="votos" role="group" aria-label="¿Se cumplió?">${[[true, 'Sí'], [false, 'No']].map(([v, n]) => html`<button type="button" data-voto="${i}" data-si="${String(v)}" aria-pressed="${String(m === v)}">${n}</button>`)}</span>`}</div>`; };
    poner(pagina('abierta', html`${!ancho && cabecera()}<div class="cp-de grande">${cara(c.autor, 50, 'oro')}<span><b>${deQuien(c)}</b><time>sellada ${dia(c.creado_en)} · ${primera}</time></span></div>
      ${!k ? html`<p class="cp-texto">${esperar('poco')}</p>` : html`<div class="cp-cosas">${k.mensaje && html`<blockquote class="cp-mensaje">${k.mensaje}</blockquote>`}
      ${k.fotos.length > 0 && html`<div class="cp-fotos n${Math.min(3, k.fotos.length)}">${k.fotos.map((f, i) => html`<button type="button" data-foto="${i}" aria-label="Ver la foto ${i + 1}"><img src="${miniatura(f, 800)}" alt="" loading="lazy" decoding="async"></button>`)}</div>`}</div>
      ${k.predicciones.length > 0 && html`<section class="cp-sec"><h2>Predicciones</h2>${vota && html`<p class="cp-texto">¿Se cumplió? Vota en cada una.</p>`}${k.predicciones.map(pred)}</section>`}
      <p class="cp-texto pie">${frase(paraQuien(c))}${c.abierta_por && `. ${c.abierta_por === yo ? 'Tú la abriste' : `${nombreDe(c.abierta_por)} la abrió`} antes que nadie`}.</p>${datos.mia(c) && html`<button type="button" class="cp-nada" data-para>Cambiar para quién es</button>`}`}`));
    if (recien) { recien = false; raiz.firstElementChild.classList.add('nace'); }
  }
  function cambiarPara(c) {
    let tipo = c.para ? 'personas' : 'grupo', guardando = false;
    const si = new Set(c.para ?? [miId()]), el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Para quién es"><h2>Para quién es</h2><div data-quien-caja></div>
      <p class="suave">Tú la ves siempre. Si quitas a alguien que ya la ha abierto, deja de verla, pero sus votos se quedan.</p><p class="error" role="alert" hidden></p>
      <button type="button" class="boton principal" data-guardar>Guardar</button><button type="button" class="boton fantasma" data-cerrar>Cancelar</button></section></div>`);
    const ver = () => pintar(el.querySelector('[data-quien-caja]'), q.pintar());
    const q = quien({ tipo: () => tipo, poner: (v) => { tipo = v; }, si, cambia: () => ver(), cara: (u) => cara(u, 48),
      personas: () => gente().filter((p) => p.activo || si.has(p.id)).map((p) => p.id) });
    ver();
    const capa = abrirCapa(el);
    el.addEventListener('click', async (e) => {
      if (guardando) return;
      if (e.target === el || e.target.closest('[data-cerrar]')) return capa.cerrar();
      if (q.pulsar(e) || !e.target.closest('[data-guardar]')) return;
      const err = el.querySelector('.error'), mal = (t) => { err.textContent = t; err.hidden = false; };
      if (tipo === 'personas' && !si.size) return mal('Elige para quién es.');
      if (!(await confirmarAnterior({ tipo: c.para ? 'personas' : 'grupo', personas: [...(c.para ?? []), miId()] }, { tipo, personas: [...si] }))) return;
      guardando = true;
      try { await datos.ponerPara(c.id, tipo === 'grupo' ? null : [...si]); capa.cerrar(); aviso('Guardado.'); } catch (x) { mal(mensaje(x)); }
      guardando = false;
    });
  }
  function verFotos(l, i) {
    const el = crear(html`<div class="cp-visor" role="dialog" aria-modal="true" aria-label="Fotos"><div>${l.map((f) => html`<img src="${miniatura(f, 1600)}" alt="">`)}</div><button type="button" aria-label="Cerrar">${icono('cerrar')}</button></div>`);
    const capa = abrirCapa(el), tira = el.firstElementChild;
    tira.scrollLeft = i * tira.clientWidth;
    el.addEventListener('click', capa.cerrar);
    el.querySelector('button').focus({ preventScroll: true });
  }
  const ultima = () => datos.todas().filter((c) => datos.estado(c) === 'abierta').sort((a, b) => datos.abiertaPorMi(b.id).localeCompare(datos.abiertaPorMi(a.id)))[0];
  function dibujar() {
    if (!vivo || abriendo) return;
    if (!id) { // en el PC, sin elegir ninguna: la ultima que se abrio
      const u = ultima();
      return u ? abierta(u) : poner(html`<div class="cp-hoja"><div class="cp-nadie">${lacre(64)}<p class="cp-texto">${datos.todas().length ? 'Elige una cápsula de la lista.' : 'Sella la primera con el botón de más.'}</p></div></div>`);
    }
    const c = datos.capsula(id);
    if (!c) return poner(pagina('', html`${cabecera()}<p class="cp-texto">${datos.listo() ? 'Esta cápsula ya no existe o no es para ti.' : esperar('poco')}</p>`));
    ({ sellada, lista: momento, abierta })[datos.estado(c)](c);
  }
  const pulsar = async (e) => {
    const t = e.target.closest('button'), c = id ? datos.capsula(id) : ultima();
    if (!t || !c || ocupado) return;
    const hacer = async (f) => { ocupado = true; try { await f(); } catch (x) { aviso(mensaje(x)); puesta = ''; } ocupado = false; dibujar(); };
    if ('foto' in t.dataset) return verFotos(datos.contenido(c.id).fotos, +t.dataset.foto);
    if ('para' in t.dataset) return cambiarPara(c);
    if ('avisa' in t.dataset) { const v = !datos.meAvisa(c.id); t.setAttribute('aria-checked', String(v)); return hacer(() => datos.avisarme(c.id, v)); }
    if ('voto' in t.dataset) return hacer(() => datos.votar(c.id, +t.dataset.voto, t.getAttribute('aria-pressed') === 'true' ? null : t.dataset.si === 'true'));
    if ('borrar' in t.dataset && (await confirmar('Borrar la cápsula', 'Se pierde para siempre lo que hay dentro y nadie podrá abrirla. No se puede deshacer.', 'Borrar'))) hacer(async () => { await datos.borrar(c.id); vivo = false; aviso('Cápsula borrada.'); irAPestana('#/capsulas', '#/capsulas'); });
  };
  const fin = pantalla(raiz, dibujar, pulsar, () => volver('#/capsulas'));
  const para = cada(1000, () => { const c = id && datos.capsula(id); if (!c || !raiz.querySelector('.sellada')) return; if (datos.estado(c) === 'sellada') reloj(c); else dibujar(); });
  if (id) avisos.ver(id);
  return () => { vivo = false; fin(); para(); soltar?.(); };
}
