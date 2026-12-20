// Perfil > Ajustes > Tema (#/perfil/tema) y su fondo propio (#/perfil/fondo). El tema solo cambia el aspecto de la base
// (inicio, perfil, ajustes, admin, menus y avisos); las herramientas siguen con su estilo. Se guarda en la fila de cada
// persona (usuarios.apariencia) y en este dispositivo (core/tema.js), para que se vea al momento al abrir.
import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, mensaje, miId } from '../core/nube.js';
import { aviso } from '../core/ui.js';
import * as tema from '../core/tema.js';
import * as gente from '../core/gente.js';
import { subir, fotoEditada } from '../core/imagenes.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';

const ACENTOS = ['#4C82FF', '#8E9CC0', '#2EC4B6', '#FFB547', '#FF5A45', '#B9BEC8'];
const BALDOSAS = ['#F4ECE0', '#1E1F22', '#EFE2CC', '#202126', '#2E7D5B', '#F0E4C8', '#2B2C31', '#7B3FF2'];
const ANIMADOS = new Set(['nacar', 'atardecer', 'neon']);
const miniFoto = (url) => url && `url("${gente.miniatura(url, 480)}")`;

// Como queda un tema (o la apariencia "a" con su foto) en pequeno.
function vista(t, a, conFoto = true) {
  const m = t === 'foto' ? (tema.oscuroCon({ ...a, tema: 'foto', foto: a.foto || 'x' }) ? 'oscuro' : 'claro') : tema.unModo(t) ? '' : tema.nocheGeneral() ? 'oscuro' : 'claro';
  const estilo = t === 'foto' && conFoto && a.foto ? `--tv-foto: ${miniFoto(a.foto)} center / cover; --tema-velo: ${(a.velo ?? 45) / 100}` : '';
  return html`<span class="tv" data-tema="${t}" data-modo="${m}" style="${estilo}"><small>Domingo 20</small><b>Hola</b>
    <span class="tv-ico">${BALDOSAS.map((c) => html`<i style="background:${c}"></i>`)}</span><span class="tv-tar"><span></span><span></span></span></span>`;
}

// Guarda la apariencia: aqui al momento y en la nube detras.
async function guardar(a) {
  tema.cambiar(a);
  try { await pedir(sb.from('usuarios').update({ apariencia: a }).eq('id', miId())); await gente.refrescar(); }
  catch (e) { aviso(mensaje(e)); }
}

export function montar(raiz) {
  const dibujar = () => {
    const a = tema.apariencia(), t = tema.temaActual(), acento = a.acento ?? '';
    pintar(raiz, html`<div class="pagina">
      ${cabeceraDentro('Ajustes', 'Tema')}
      <p class="suave" style="margin:0">Cambia el inicio, el perfil, los ajustes, el panel de admin, los menús y los avisos. Las herramientas mantienen su estilo.</p>
      <div class="temas" role="radiogroup" aria-label="Tema">${tema.TEMAS.map(([id, nombre, nota]) => html`<button type="button" role="radio" data-tema-id="${id}" aria-checked="${String(id === t)}">
        ${vista(id, a)}${id === 'foto' && !a.foto && html`<span class="tv-foto">Subir foto</span>`}<span>${nombre}</span><small>${nota}</small></button>`)}</div>
      <section class="bloque"><h2 class="etiqueta">Modo</h2>
        <div class="segmento" role="radiogroup" aria-label="Modo">${tema.MODOS.map(([m, n]) => html`<button type="button" role="radio" data-modo="${m}" aria-checked="${String(m === tema.modo())}">${m === 'sistema' ? 'Automático' : n}</button>`)}</div>
        <p class="suave" style="margin:0">${tema.unModo(t) ? `${tema.TEMAS.find(([x]) => x === t)[1]} ${t === 'foto' ? 'va en claro u oscuro según la foto' : `es ${tema.TEMAS.find(([x]) => x === t)[2].toLowerCase()}`}: el modo se nota en Clásico, en Atardecer y en las herramientas.` : 'Solo Clásico y Atardecer tienen versión clara y oscura; el modo también vale para las herramientas.'} Se guarda en este dispositivo.</p></section>
      <section class="bloque"><h2 class="etiqueta">Color de acento</h2>
        <div class="acentos" role="radiogroup" aria-label="Color de acento">
          <button type="button" role="radio" class="del-tema" data-acento="" aria-checked="${String(!acento)}">Del tema</button>
          ${ACENTOS.map((c) => html`<button type="button" role="radio" data-acento="${c}" aria-checked="${String(acento.toUpperCase() === c)}" aria-label="Acento ${c}" style="background:${c}"></button>`)}
          <label class="propio${acento && !ACENTOS.includes(acento.toUpperCase()) ? ' elegido' : ''}" aria-label="Otro color"><input type="color" value="${acento || '#4C82FF'}"></label>
        </div>
        <p class="suave" style="margin:0">Va en los botones, los interruptores, el aro de tus cartas y el de tu foto.</p></section>
      <section class="bloque"><h2 class="etiqueta">Fondo personalizado</h2><div class="panel">
        <a class="fila" href="#/perfil/fondo">${a.foto ? html`<span class="tv-mini" style="background:${miniFoto(a.foto)} center / cover"></span>` : icono('galeria', 20)}<span class="crece">Foto de fondo<small>${a.foto ? (t === 'foto' ? 'Puesta en el inicio' : 'Guardada: elige «Tu foto» para usarla') : 'Sustituye al fondo del tema'}</small></span>${icono('adelante', 16)}</a>
        ${ANIMADOS.has(t) && html`<div class="fila">${icono('ver', 20)}<span class="crece">Fondo en movimiento<small>Despacio y solo con la app delante</small></span><button type="button" class="interruptor" role="switch" data-animar aria-checked="${String(a.animar !== false)}" aria-label="Fondo en movimiento"></button></div>`}
      </div></section>
    </div>`);
    const p = raiz.querySelector('.acentos .propio');
    if (p?.classList.contains('elegido')) p.setAttribute('aria-checked', 'true');
  };
  const alPulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/perfil/ajustes');
    const a = tema.apariencia(), x = (s) => e.target.closest(s);
    if (x('[data-tema-id]')) {
      const t = x('[data-tema-id]').dataset.temaId;
      if (t === 'foto' && !a.foto) { location.hash = '#/perfil/fondo'; return; }
      if (t !== tema.temaActual()) guardar({ ...a, tema: t }).then(dibujar);
      dibujar();
    } else if (x('[data-modo]')) { tema.poner(x('[data-modo]').dataset.modo); dibujar(); }
    else if (x('[data-acento]')) { const c = x('[data-acento]').dataset.acento; const n = { ...a }; if (c) n.acento = c; else delete n.acento; guardar(n); dibujar(); }
    else if (x('[data-animar]')) { guardar({ ...a, animar: a.animar === false }); dibujar(); }
  };
  // El de color: se ve mientras se mueve y se guarda al soltar.
  const mover = (e) => { if (e.target.type === 'color') tema.cambiar({ ...tema.apariencia(), acento: e.target.value.toUpperCase() }); };
  const soltar = (e) => { if (e.target.type === 'color') { guardar({ ...tema.apariencia(), acento: e.target.value.toUpperCase() }); dibujar(); } };
  raiz.addEventListener('click', alPulsar); raiz.addEventListener('input', mover); raiz.addEventListener('change', soltar);
  dibujar();
  const baja = gente.alCambiar(dibujar);
  return () => { baja(); raiz.removeEventListener('click', alPulsar); raiz.removeEventListener('input', mover); raiz.removeEventListener('change', soltar); };
}

// Si una foto es clara: entonces el velado es blanco y el texto, oscuro.
async function esClara(blob) {
  try {
    const b = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = c.height = 24;
    const x = c.getContext('2d'); x.drawImage(b, 0, 0, 24, 24); b.close?.();
    const d = x.getImageData(0, 0, 24, 24).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4) / 255 > 0.6;
  } catch { return false; }
}

export function montarFondo(raiz) {
  const antes = tema.apariencia();
  let a = { velo: 45, textos: 'auto', ...antes }, subiendo = false, vivo = true;
  const dibujar = () => {
    if (!vivo) return;
    pintar(raiz, html`<div class="pagina">
      ${cabeceraDentro('Tema', 'Fondo del inicio')}
      <div class="fondo-vista">${vista('foto', a)}${!a.foto && html`<span class="tv-foto">${subiendo ? 'Subiendo…' : 'Sin foto'}</span>`}</div>
      <div class="mod-dos"><button type="button" class="boton secundario" data-x="foto" ${subiendo && 'disabled'}>${icono('galeria', 18)}${a.foto ? 'Cambiar foto' : 'Elegir foto'}</button>
        <button type="button" class="boton secundario" data-x="quitar" ${!a.foto && 'disabled'}>Quitar</button></div>
      <section class="deslizador"><label for="velo" class="etiqueta">Velado <b>${a.velo} %</b></label>
        <input id="velo" type="range" min="0" max="80" step="5" value="${a.velo}"><div><span>Foto viva</span><span>Todo legible</span></div></section>
      <section class="bloque"><h2 class="etiqueta">Textos</h2>
        <div class="segmento" role="radiogroup" aria-label="Textos">${[['auto', 'Automático'], ['claro', 'Texto claro'], ['oscuro', 'Texto oscuro']].map(([v, n]) => html`<button type="button" role="radio" data-textos="${v}" aria-checked="${String(a.textos === v)}">${n}</button>`)}</div></section>
      <div class="panel"><div class="fila">${icono('ver', 20)}<span class="crece">Tarjetas de cristal<small>Desenfocan la foto detrás de cada tarjeta</small></span><button type="button" class="interruptor" role="switch" data-cristal aria-checked="${String(a.cristal !== false)}" aria-label="Tarjetas de cristal"></button></div></div>
      <button type="button" class="boton principal" data-x="usar" ${(!a.foto || subiendo) && 'disabled'}>Usar esta foto</button>
    </div>`);
  };
  const acciones = {
    async foto() {
      let f;
      try { f = await fotoEditada('fondo'); } catch (e) { return aviso(mensaje(e)); }
      if (!f || f === 'quitar') return;
      subiendo = true; dibujar();
      try { const clara = await esClara(f); a = { ...a, foto: await subir(f), clara }; } catch (e) { aviso(mensaje(e)); }
      subiendo = false; dibujar();
    },
    quitar() {
      const n = { ...a }; delete n.foto; delete n.clara;
      a = n; dibujar();
      if (antes.foto) guardar({ ...n, tema: n.tema === 'foto' ? 'clasico' : n.tema }).then(() => { aviso('Foto quitada.'); });
    },
    async usar() { await guardar({ ...a, tema: 'foto' }); aviso('Fondo puesto.'); volver('#/perfil/tema'); },
  };
  const alPulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/perfil/tema');
    const x = (s) => e.target.closest(s);
    if (x('[data-textos]')) { a = { ...a, textos: x('[data-textos]').dataset.textos }; dibujar(); }
    else if (x('[data-cristal]')) { a = { ...a, cristal: a.cristal === false }; dibujar(); }
    else acciones[x('[data-x]')?.dataset.x]?.();
  };
  const mover = (e) => {
    if (e.target.id !== 'velo') return;
    a = { ...a, velo: +e.target.value };
    raiz.querySelector('.deslizador b').textContent = `${a.velo} %`;
    raiz.querySelector('.fondo-vista .tv')?.style.setProperty('--tema-velo', a.velo / 100);
  };
  raiz.addEventListener('click', alPulsar); raiz.addEventListener('input', mover);
  dibujar();
  return () => { vivo = false; raiz.removeEventListener('click', alPulsar); raiz.removeEventListener('input', mover); };
}
