// Perfil > Ajustes: "Fijadas en la barra" (#/perfil/barra) e "Icono de la app" (#/perfil/icono, solo en Android).
import { html, pintar, crudo } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, mensaje, miId } from '../core/nube.js';
import { aviso, Icono, vibrar } from '../core/ui.js';
import * as gente from '../core/gente.js';
import { fijadas, volver } from '../app.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { baldosa } from '../tools/baldosas.js';
import { ICONOS_APP, iconoApp } from '../core/iconos-app.js';

const MAX = 3;
const cabecera = (titulo) => html`<header class="cabecera"><button class="cuadrado" data-volver aria-label="Volver">${icono('atras', 20)}</button><h1>${titulo}</h1></header>`;

export function montar(raiz, que) {
  return que === 'icono' ? montarIcono(raiz) : montarBarra(raiz);
}

// ------------------------------------------------------------------ Barra
function montarBarra(raiz) {
  let ids = fijadas().map((h) => h.id), guardando = Promise.resolve();
  const guardar = () => {
    const barra = [...ids];
    guardando = guardando.then(() => pedir(sb.from('usuarios').update({ barra }).eq('id', miId()))).then(() => gente.refrescar())
      .catch((e) => { aviso(mensaje(e)); ids = fijadas().map((h) => h.id); dibujar(); });
  };
  const elegidas = () => ids.map((id) => HERRAMIENTAS.find((h) => h.id === id)).filter(Boolean);
  const resto = () => HERRAMIENTAS.filter((h) => !ids.includes(h.id));

  function vista() {
    const yo = gente.yo();
    const item = (dib, nombre, activo) => html`<span class="vb-item${activo ? ' activo' : ''}">${dib}<span>${nombre}</span></span>`;
    return html`<div class="vista-barra" aria-hidden="true">${item(icono('inicio', 22), 'Inicio', true)}${elegidas().map((h) => item(baldosa(h, 24), h.nombre))}${item(gente.avatar(yo?.id, 24), 'Perfil')}</div>`;
  }
  function fila(h, si, lleno) {
    return html`<li class="fila-barra${si ? ' si' : ''}${!si && lleno ? ' apagada' : ''}" data-id="${h.id}">
      <button type="button" class="marcar" role="checkbox" aria-checked="${String(si)}" data-marcar="${h.id}" ${!si && lleno ? 'aria-disabled="true"' : ''}>
        ${baldosa(h, 32)}<span class="crece">${h.nombre}</span><span class="casilla" aria-hidden="true">${si && icono('hecho', 16)}</span></button>
      ${si ? html`<span class="asa" data-asa aria-label="Arrastra para ordenar ${h.nombre}" role="img">${crudo('<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 7h16v2H4zm0 4h16v2H4zm0 4h16v2H4z"/></svg>')}</span>` : html`<span class="asa vacia"></span>`}</li>`;
  }
  function dibujar() {
    const lleno = ids.length >= MAX, yo = gente.yo();
    pintar(raiz, html`<div class="pagina ajustes">${cabecera('Fijadas en la barra')}
      <section class="bloque"><h2 class="etiqueta">Vista previa</h2>${vista()}</section>
      <section class="bloque">
        <div class="ajustes-cuenta"><p class="suave">Inicio y Perfil siempre están. Elige hasta 3 herramientas.</p><b>${ids.length}/${MAX}</b></div>
        <ul class="panel lista-barra">
          <li class="fila-barra fija"><span class="marcar"><span class="signo-fijo">${icono('inicio', 18)}</span><span class="crece">Inicio</span><small>Siempre</small></span></li>
          <li class="grupo-elegidas"><ul>${elegidas().map((h) => fila(h, true, lleno))}</ul></li>
          ${resto().map((h) => fila(h, false, lleno))}
          <li class="fila-barra fija"><span class="marcar">${gente.avatar(yo?.id, 32)}<span class="crece">Perfil</span><small>Siempre</small></span></li>
        </ul>
        <p class="suave">Arrastra para cambiar el orden. Con 3 elegidas, quita una para poner otra.</p>
      </section></div>`);
  }

  // Arrastrar las elegidas para ordenarlas (con el asa).
  let arrastre = null;
  const bajar = (e) => {
    const asa = e.target.closest('[data-asa]');
    if (!asa) return;
    const li = asa.closest('li'), ul = li.parentElement;
    e.preventDefault();
    asa.setPointerCapture(e.pointerId);
    arrastre = { li, ul, y0: e.clientY, alto: li.offsetHeight, desde: [...ul.children].indexOf(li) };
    li.classList.add('arrastrando');
  };
  const mover = (e) => {
    if (!arrastre) return;
    const { li, ul, y0, alto, desde } = arrastre, n = ul.children.length;
    const dy = e.clientY - y0, hasta = Math.max(0, Math.min(n - 1, desde + Math.round(dy / alto)));
    li.style.transform = `translateY(${dy}px)`;
    [...ul.children].forEach((o, i) => {
      if (o === li) return;
      const s = i > desde && i <= hasta ? -alto : i < desde && i >= hasta ? alto : 0;
      o.style.transform = s ? `translateY(${s}px)` : '';
    });
    if (hasta !== arrastre.hasta) { if (arrastre.hasta !== undefined) vibrar(5); arrastre.hasta = hasta; }
  };
  const soltar = () => {
    if (!arrastre) return;
    const { desde, hasta = desde } = arrastre;
    arrastre = null;
    if (hasta !== desde) {
      const [x] = ids.splice(desde, 1);
      ids.splice(hasta, 0, x);
      guardar();
    }
    dibujar();
  };
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/perfil');
    const m = e.target.closest('[data-marcar]');
    if (!m) return;
    const id = m.dataset.marcar;
    if (ids.includes(id)) ids = ids.filter((x) => x !== id);
    else if (ids.length >= MAX) return aviso('Ya hay 3 fijadas: quita una antes.');
    else ids = [...ids, id];
    guardar();
    dibujar();
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('pointerdown', bajar);
  raiz.addEventListener('pointermove', mover);
  raiz.addEventListener('pointerup', soltar);
  raiz.addEventListener('pointercancel', soltar);
  dibujar();
  return () => {
    for (const [t, f] of [['click', pulsar], ['pointerdown', bajar], ['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar]]) raiz.removeEventListener(t, f);
  };
}

// ------------------------------------------------------------------ Icono
function montarIcono(raiz) {
  let actual = null, cambiando = false;
  const nombre = (id) => ICONOS_APP.find((v) => v.id === id)?.nombre ?? 'Oscuro';
  function dibujar() {
    if (!Icono) {
      pintar(raiz, html`<div class="pagina ajustes">${cabecera('Icono de la app')}<p class="suave">El icono solo se puede cambiar en la app de Android.</p></div>`);
      return;
    }
    const v = actual ?? 'oscuro';
    pintar(raiz, html`<div class="pagina ajustes">${cabecera('Icono de la app')}
      <div class="icono-vista">${crudo(iconoApp(v, 64))}<div><b>Putedex</b><span>${nombre(v)}</span><small>Así se verá en tu pantalla de inicio.</small></div></div>
      <div class="rejilla-iconos" role="radiogroup" aria-label="Icono de la app">${ICONOS_APP.map((o) => html`<button type="button" role="radio" data-icono="${o.id}" aria-checked="${String(o.id === v)}" ${cambiando || actual === null ? 'disabled' : ''}>
        <span class="icono-caja">${crudo(iconoApp(o.id, 72))}${o.id === v && html`<span class="marca-elegido">${icono('hecho', 14)}</span>`}</span><span>${o.nombre}</span></button>`)}</div>
      <p class="suave">En Android cambia al momento, pero la app se cierra: vuelve a abrirla. El icono nuevo puede tardar unos segundos en verse; si el acceso directo desaparece de la pantalla de inicio, vuelve a ponerlo desde la lista de aplicaciones.</p></div>`);
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/perfil');
    const b = e.target.closest('[data-icono]');
    if (!b || cambiando || b.dataset.icono === actual) return;
    cambiando = true; dibujar();
    try { actual = (await Icono.poner({ nombre: b.dataset.icono })).nombre; vibrar(10); }
    catch (x) { aviso(mensaje(x)); }
    cambiando = false; dibujar();
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  Icono?.leer().then((r) => { actual = r.nombre ?? (r.claro ? 'claro' : 'oscuro'); dibujar(); }, () => { actual = 'oscuro'; dibujar(); });
  return () => raiz.removeEventListener('click', pulsar);
}
