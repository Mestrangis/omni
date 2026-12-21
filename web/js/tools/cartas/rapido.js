// Modo rapido de Cartas: muchas cartas seguidas con el teclado, a partir de un monton de imagenes o de una hoja.
// Cola de borradores (guardados solos en IndexedDB), recorte con teclado, vista previa en directo, subidas en
// segundo plano y revision final antes de publicar. Las reglas son las de siempre: el servidor vuelve a comprobarlo todo.
import { botonVolver } from '../../core/volver.js';
import { html, pintar, crear } from '../../core/html.js';
import { aviso, confirmar, abrirCapa } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as datos from './datos.js';
import { icono, gema, anverso, RAREZAS, cuando } from './carta.js';
import { volver } from '../../app.js';
import { boton } from '../../core/tutorial.js';
import { reordenable } from '../../core/arrastrar.js';
import * as P from '../../core/pegar.js';
import * as R from './rapido-datos.js';

const PASOS = ['nombre', 'descripcion', 'rareza', 'estadisticas', 'claves', 'necesarias', 'comunitaria', 'lugar', 'fecha'];
const ETIQUETAS = { nombre: 'Nombre', descripcion: 'Descripción', rareza: 'Rareza', estadisticas: 'Estadísticas', claves: 'Claves', necesarias: 'Claves necesarias',
  comunitaria: 'Comunitaria', lugar: 'Lugar', fecha: 'Fecha' };
const AYUDAS = {
  nombre: 'Enter para seguir',
  descripcion: 'Opcional. Enter para seguir',
  rareza: 'Teclas 1 a 5 y Enter',
  estadisticas: '«Carisma 87» y Enter, hasta 4. Enter en vacío: seguir. Retroceso en vacío: borra la última. Toca una para editarla',
  claves: 'Variante y Enter: otra de la misma clave. Enter en vacío: clave siguiente o nueva. Otro Enter en vacío: seguir. Retroceso en vacío: borra la última variante. Toca una para editarla',
  necesarias: 'Cuántas claves hay que acertar. Número y Enter; Enter en vacío: todas',
  comunitaria: 'S o N. Enter: no',
  lugar: 'Opcional. Enter en vacío: sin lugar',
  fecha: 'día/mes/año. Enter en vacío: hoy. Este Enter guarda y pasa a la siguiente',
};
const esImagen = (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(f.name);
const esHoja = (f) => /\.(csv|json|tsv|txt)$/i.test(f.name) || ['text/csv', 'application/json'].includes(f.type);

export function montar(raiz) {
  let vivo = true, lista = [], i = 0, vista = 'cargando', b = null, paso = 'nombre', img = null, vistaTm = 0, publicando = false, orden = null;
  const urls = new Set();
  const url = (blob) => { const u = URL.createObjectURL(blob); urls.add(u); return u; };
  const soltar = (u) => { if (u) { URL.revokeObjectURL(u); urls.delete(u); } };
  const cola = R.crearCola((x) => { if (vivo) { pintarMini(x); pintarProgreso(); if (x === b) pintarEstado(); } });
  const $ = (q) => raiz.querySelector(q);

  pintar(raiz, html`<div class="pagina crt-pag crt-rapido">
    <header class="cabecera">${botonVolver('Cartas', html`data-salir`)}<h1 style="font-size:20px">Modo rápido</h1>
      <span class="crt-r-progreso" aria-live="polite"></span>${boton('cartas-crear', 'rapido')}<button class="boton secundario crt-r-revisar" data-revisar hidden>Revisar</button></header>
    <div class="crt-r-tira" role="list" aria-label="Borradores"></div>
    <div class="crt-r-cuerpo"></div>
    <p class="crt-r-leyenda" aria-label="Atajos"><span><kbd>Enter</kbd> siguiente campo</span><span><kbd>Tab</kbd> <kbd>Mayús</kbd>+<kbd>Tab</kbd> campo siguiente o anterior</span><span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> guardar y siguiente</span>
      <span>Claves: <kbd>Enter</kbd> en vacío clave nueva, otro <kbd>Enter</kbd> terminar</span><span><kbd>Retroceso</kbd> en vacío borra la última variante o estadística</span><span>Toca un chip para editarlo</span><span><kbd>Ctrl</kbd>+<kbd>V</kbd> añadir la imagen copiada</span><span><kbd>Esc</kbd> saltar imagen</span>
      <span><kbd>Ctrl</kbd>+<kbd>←</kbd><kbd>→</kbd> anterior o siguiente</span><span>Recorte: <kbd>←↑↓→</kbd> mover, <kbd>+</kbd><kbd>-</kbd> zoom, <kbd>R</kbd> girar</span></p>
    <input type="file" data-archivos accept="image/*,.csv,.json,.tsv" multiple hidden><input type="file" data-carpeta webkitdirectory multiple hidden>
    <input type="file" data-hoja accept=".csv,.json,.tsv,.txt,image/*" multiple hidden><input type="file" data-una accept="image/*" hidden></div>`);

  P.pedirOpciones();
  (async () => {
    try { lista = await R.leerTodos(); } catch (e) { console.warn(e); lista = []; aviso('No se pueden guardar borradores en este navegador: no cierres la pantalla.'); }
    datos.refrescar().catch(() => {}).then(() => { if (vivo && vista === 'editor') pintarEstado(); });
    if (!vivo) return;
    pintarTira();
    if (!lista.length) return mostrarInicio();
    i = Math.max(0, lista.findIndex((x) => !x.revisada));
    if (lista.every((x) => x.revisada)) return mostrarRevision();
    abrirBorrador(i);
  })();

  // ---------------------------------------------------------------- Tira de miniaturas
  function claseDe(x) {
    if (x._subida?.error) return 'mal';
    return R.problemas(x).length ? 'incompleta' : 'lista';
  }
  const mini = (x, k) => html`<button type="button" role="listitem" class="crt-r-mini ${claseDe(x)}${x === b && vista === 'editor' ? ' actual' : ''}" data-ir="${k}" data-id="${x.id}"
      aria-label="Carta ${k + 1}${x.nombre ? `: ${x.nombre}` : ''}${R.problemas(x).length ? ', incompleta' : ''}">
      ${x.mini ? html`<img src="${miniUrl(x)}" alt="">` : html`<span class="crt-r-sin">${icono('galeria', 18)}</span>`}
      <b>${k + 1}</b>${x._subida && !x._subida.error ? html`<i style="--p:${Math.round((x._subida.progreso ?? 0) * 100)}%"></i>` : ''}</button>`;
  function miniUrl(x) { if (!x._url || x._urlDe !== x.mini) { soltar(x._url); x._url = url(x.mini); x._urlDe = x.mini; } return x._url; }
  function pintarTira() {
    $('.crt-r-revisar').hidden = !lista.length;
    pintar($('.crt-r-tira'), html`${lista.map(mini)}<button type="button" class="crt-r-mini crt-r-anadir" data-anadir aria-label="Añadir imágenes">${icono('mas', 20)}</button><button type="button" class="crt-r-mini crt-r-anadir crt-r-pegar" data-pegar>Pegar</button>`);
    $('.crt-r-tira .actual')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    pintarProgreso();
  }
  function pintarMini(x) {
    const el = raiz.querySelector(`.crt-r-mini[data-id="${x.id}"]`), k = lista.indexOf(x);
    if (el && k >= 0) el.replaceWith(crear(mini(x, k)));
  }
  function pintarProgreso() {
    const r = cola.resumen(lista), el = $('.crt-r-progreso');
    if (!el) return;
    const n = lista.length, listas = lista.filter((x) => !R.problemas(x).length).length;
    el.textContent = !n ? '' : `${listas} de ${n} listas${r.total && r.hechas < r.total ? ` · subiendo imágenes ${Math.round(r.fraccion * 100)} %` : ''}${r.errores ? ` · ${r.errores} sin subir` : ''}`;
  }

  // ---------------------------------------------------------------- Inicio: soltar imagenes o importar hoja
  function mostrarInicio() {
    vista = 'inicio'; b = null;
    pintarTira();
    pintar($('.crt-r-cuerpo'), html`<div class="crt-r-soltar" data-elegir tabindex="0" role="button" aria-label="Elegir imágenes">
        ${icono('galeria', 34)}<b>Suelta o pega aquí las imágenes</b><span>Una carta por imagen. Copia una y pulsa Ctrl+V, las veces que quieras. También puedes soltar una carpeta.</span>
        <div class="crt-dos"><button type="button" class="boton principal" data-elegir>Elegir imágenes</button><button type="button" class="boton secundario" data-pegar>Pegar</button><button type="button" class="boton secundario" data-elegir-carpeta>Elegir carpeta</button></div></div>
      <div class="panel crt-r-hoja"><div><b>Importar hoja</b><small>Un CSV o JSON con una fila por carta, junto con sus imágenes. Las filas entran como borradores para recortarlas y revisarlas antes de publicar.</small></div>
        <div class="crt-dos"><button type="button" class="boton secundario" data-importar>${icono('archivo', 18)}Importar hoja</button><button type="button" class="boton secundario" data-plantilla>${icono('bajar', 18)}Plantilla CSV</button></div>
        <details><summary>Formato de la hoja</summary><pre>${R.FORMATO}</pre><button type="button" class="boton fantasma" data-copiar>Copiar la explicación</button></details></div>`);
    $('[data-elegir]').focus({ preventScroll: true });
  }

  // Archivos que llegan (elegidos, soltados o de una carpeta): imagenes y hojas.
  async function recibir(archivos, { sobre = null } = {}) {
    archivos = [...archivos];
    const hojas = archivos.filter(esHoja), imgs = archivos.filter(esImagen);
    if (!hojas.length && !imgs.length) return aviso('Ahí no hay imágenes ni hojas.');
    // Una sola imagen soltada sobre el recorte de un borrador sin foto: es la suya.
    if (sobre && !hojas.length && imgs.length === 1) {
      try { await R.prepararImagen(sobre, imgs[0]); } catch (x) { return aviso(mensaje(x)); }
      R.guardar(sobre);
      if (b === sobre && vista === 'editor') { leerCampos(); return abrirBorrador(i, paso); }
      if (vista === 'revision') return mostrarRevision();
      return pintarTira();
    }
    const cuantas = lista.length;
    let informe = null;
    aviso(`Preparando ${imgs.length + hojas.length === 1 ? 'el archivo' : `${imgs.length + hojas.length} archivos`}…`);
    let usadas = new Set();
    if (hojas.length) ({ informe, usadas } = await importar(hojas, imgs));
    for (const f of imgs.filter((f) => !usadas.has(f)).sort((a, c) => a.name.localeCompare(c.name, 'es', { numeric: true }))) {
      const x = R.nuevo(siguienteOrden());
      try { await R.prepararImagen(x, f); } catch (e) { aviso(`${f.name}: ${mensaje(e)}`); continue; }
      if (!vivo) return;
      lista.push(x);
      R.guardar(x);
    }
    if (!vivo) return;
    pintarTira();
    if (informe) mostrarInforme(informe);
    if (lista.length > cuantas) { i = cuantas; abrirBorrador(i); } else if (!lista.length) mostrarInicio();
  }
  // Una imagen copiada o traida de otra pestana: entra al final de la cola con el nombre que se saque del texto que traia.
  // No se abre si hay otra carta a medias, para no cortar lo que se esta escribiendo. De una en una, en el orden en que se pegan.
  let pegando = Promise.resolve();
  function recibirCopiada(p) {
    const x = R.nuevo(0);
    x._listo = pegando = pegando.then(async () => {
      try { await R.prepararImagen(x, p.archivos[0] ?? await P.bajar(p.url)); } catch (e) { aviso(mensaje(e)); return false; }
      if (!vivo) return false;
      x.orden = siguienteOrden();
      x.nombreArchivo = '';
      lista.push(x);
      R.guardar(x);
      if (vista === 'editor') { pintarTira(); aviso(`Añadida a la cola: ${lista.length} cartas.`); } else abrirBorrador(lista.length - 1);
      return true;
    });
    Promise.all([P.nombrar(p.pistas, () => x._listo.then((si) => (si ? x.archivo : null))).catch(() => ''), x._listo]).then(([n, si]) => {
      if (!n || !si || !vivo || !lista.includes(x) || x.nombre.trim()) return;
      x.nombre = n; x.sugerido = true;
      R.guardar(x);
      const c = x === b && vista === 'editor' && $('[data-c="nombre"]');
      if (!c) return vista === 'revision' ? mostrarRevision() : pintarMini(x);
      c.value = n; marcarSugerido();
      if (document.activeElement === c) c.select();
      pintarEstado(); actualizarVista();
    });
  }
  const recibirLo = (p) => (p.archivos.length && !P.esSuelta(p) ? recibir(p.archivos) : recibirCopiada(p));
  const marcarSugerido = () => $('[data-c="nombre"]')?.classList.toggle('sugerido', !!b?.sugerido);
  // Deja de estar marcado al tocarlo o al pasar al siguiente campo.
  function revisado() { if (!b?.sugerido) return; b.sugerido = false; R.guardar(b); marcarSugerido(); }
  const pegar = (e) => {
    if (publicando || document.querySelector('.velo, .editor-foto, .tut')) return;
    const p = P.alPegar(e);
    if (!p) return;
    e.preventDefault();
    const r = recibirLo(p);
    r?.catch?.((x) => aviso(mensaje(x)));
  };
  document.addEventListener('paste', pegar);
  const siguienteOrden = () => (lista.length ? Math.max(...lista.map((x) => x.orden)) + 1 : 1);

  async function importar(hojas, imgs) {
    const informe = [], usadas = new Set();
    for (const h of hojas) {
      let filas;
      try {
        const t = await h.text();
        filas = /\.json$/i.test(h.name) || /^\s*[[{]/.test(t) ? R.leerJSON(t) : R.leerCSV(t);
      } catch (e) { informe.push({ hoja: h.name, fila: null, avisos: [`No se puede leer: ${e.message}`] }); continue; }
      if (!filas.length) { informe.push({ hoja: h.name, fila: null, avisos: ['No tiene filas (la primera línea son los nombres de las columnas).'] }); continue; }
      for (const [k, f] of filas.entries()) {
        const { campos, avisos, imagen } = R.desdeFila(f);
        R.ajustarNecesarias(campos, avisos);
        // Los avisos de la imagen no se guardan en el borrador: salen de su estado, y se van al ponerle una.
        const x = R.nuevo(siguienteOrden(), { ...campos, fila: k + 2, avisosFila: avisos, imagenFila: imagen });
        const a = R.buscarImagen(imagen, imgs, usadas), deImagen = [];
        if (!imagen) deImagen.push('Sin imagen: añádela soltándola sobre el borrador.');
        else if (!a) deImagen.push(`No está la imagen «${imagen}»: suéltala sobre el borrador.`);
        else {
          usadas.add(a);
          try { await R.prepararImagen(x, a); } catch (e) { deImagen.push(`${a.name}: ${mensaje(e)}`); }
        }
        if (!vivo) return { informe, usadas };
        lista.push(x);
        R.guardar(x);
        informe.push({ hoja: h.name, fila: k + 2, nombre: x.nombre, avisos: [...deImagen, ...avisos.map((v) => v.t), ...R.problemas(x).filter((p) => !p.startsWith('Falta la imagen'))] });
      }
    }
    const sobran = imgs.filter((f) => !usadas.has(f));
    if (sobran.length) informe.push({ hoja: null, fila: null, avisos: [`${sobran.length === 1 ? 'Una imagen no aparece' : `${sobran.length} imágenes no aparecen`} en la hoja: entran como cartas aparte.`] });
    return { informe, usadas };
  }
  function mostrarInforme(informe) {
    const mal = informe.filter((r) => r.avisos.length), bien = informe.filter((r) => r.fila && !r.avisos.length).length;
    const el = crear(html`<div class="velo"><section class="hoja crt-r-informe" role="dialog" aria-modal="true" aria-label="Informe de la importación">
      <h2>Hoja importada</h2><p>${bien === 1 ? '1 fila sin problemas' : `${bien} filas sin problemas`}${mal.length ? `, ${mal.length} con avisos:` : '.'}</p>
      ${mal.length > 0 && html`<ul>${mal.map((r) => html`<li><b>${r.fila ? `Fila ${r.fila}${r.nombre ? ` · ${r.nombre}` : ''}` : r.hoja ?? 'Imágenes'}</b>${r.avisos.map((a) => html`<span>${a}</span>`)}</li>`)}</ul>`}
      <p class="suave">Todas las filas entran como borradores: corrige lo que falte en la cola y en la revisión.</p>
      <button class="boton principal">Seguir</button></section></div>`);
    const capa = abrirCapa(el, () => $(`[data-c="${paso}"]`)?.focus());
    el.querySelector('.boton').focus();
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.boton')) capa.cerrar(); });
  }

  // ---------------------------------------------------------------- Editor de un borrador
  function abrirBorrador(k, enPaso = 'nombre') {
    if (!lista.length) return mostrarInicio();
    i = Math.min(Math.max(0, k), lista.length - 1);
    b = lista[i]; vista = 'editor'; paso = enPaso;
    img = null;
    pintarTira();
    const st = b.estadisticas;
    pintar($('.crt-r-cuerpo'), html`<div class="crt-r-editor">
      <div class="crt-r-foto">
        <div class="crt-r-recorte${b.archivo ? '' : ' vacio'}" tabindex="0" data-recorte role="group" aria-label="Recorte de la imagen. Flechas para mover, más y menos para el zoom, R para girar, Enter para aceptar">
          ${b.archivo ? html`<canvas></canvas>` : html`<button type="button" class="boton secundario" data-una>${icono('galeria', 18)}Añadir imagen</button><span>o suéltala aquí</span>`}</div>
        ${b.archivo && html`<div class="crt-r-herr"><button type="button" tabindex="-1" data-z="-1" aria-label="Alejar">${icono('menos', 16)}</button><button type="button" tabindex="-1" data-z="1" aria-label="Acercar">${icono('mas', 16)}</button>
          <button type="button" tabindex="-1" data-girar>${icono('reiniciar', 16)}Girar</button><button type="button" tabindex="-1" data-centrar>Centrar</button><button type="button" tabindex="-1" data-una>Cambiar imagen</button></div>`}
      </div>
      <div class="crt-r-izq">
        <form class="crt-r-campos" novalidate autocomplete="off">
          ${campo('nombre', html`<input data-c="nombre" aria-labelledby="crt-r-nombre" maxlength="40" value="${b.nombre}" enterkeyhint="next">`)}
          ${campo('descripcion', html`<textarea data-c="descripcion" aria-labelledby="crt-r-descripcion" maxlength="180" rows="2" enterkeyhint="next">${b.descripcion}</textarea><small class="crt-r-cuenta" data-cuenta></small>`)}
          ${campo('rareza', html`<div class="crt-r-rarezas" data-c="rareza" tabindex="0" role="radiogroup" aria-label="Rareza, teclas 1 a 5"></div>`)}
          ${campo('estadisticas', html`<div class="crt-r-chips" data-lista="estadisticas"></div><input data-c="estadisticas" aria-labelledby="crt-r-estadisticas" maxlength="20" placeholder="${st.length >= 4 ? 'Ya hay 4' : 'Carisma 87'}" enterkeyhint="next">`)}
          ${campo('claves', html`<div class="crt-r-claves" data-lista="claves"></div><input data-c="claves" class="crt-r-nueva" aria-label="Nueva clave" placeholder="+ Nueva clave" maxlength="40" autocapitalize="none" enterkeyhint="next">`)}
          ${campo('necesarias', html`<div class="crt-r-nec"><button type="button" tabindex="-1" data-nec="-1" aria-label="Una menos">${icono('menos', 16)}</button><input data-c="necesarias" aria-labelledby="crt-r-necesarias" inputmode="numeric" maxlength="1" value="${b.necesarias ?? ''}" enterkeyhint="next"><button type="button" tabindex="-1" data-nec="1" aria-label="Una más">${icono('mas', 16)}</button><span data-nec-de></span></div><p class="crt-r-rojo" data-nec-aviso hidden></p>`)}
          ${campo('comunitaria', html`<input data-c="comunitaria" readonly value="${b.comunitaria ? 'Sí' : 'No'}" inputmode="none" aria-label="Comunitaria: S o N">`)}
          ${campo('lugar', html`<input data-c="lugar" aria-labelledby="crt-r-lugar" maxlength="40" value="${b.lugar}" enterkeyhint="next">`)}
          ${campo('fecha', html`<input data-c="fecha" aria-labelledby="crt-r-fecha" placeholder="hoy" value="${R.fechaTexto(b.fecha)}" enterkeyhint="done">`)}
        </form>
        <div class="crt-r-botones"><button type="button" class="boton secundario" data-anterior ${i === 0 ? 'disabled' : ''}>${icono('atras', 16)}Anterior</button>
          <button type="button" class="boton principal" data-guardar>Guardar y siguiente</button></div>
      </div>
      <aside class="crt-r-der"><div class="crt-r-vista"></div><div class="crt-r-estado" aria-live="polite"></div>
        <button type="button" class="boton fantasma crt-r-quitar" data-quitar>${icono('borrar', 16)}Quitar este borrador</button></aside></div>`);
    pintarRarezas(); pintarChips(); pintarClaves(); pintarNecesarias(); pintarEstado(); crecer();
    orden?.fin();
    orden = reordenable($('[data-lista="claves"]'), '.crt-r-clave', (d, h) => {
      leerCampos();
      const [x] = b.claves.splice(d, 1);
      b.claves.splice(h, 0, x);
      pintarClaves(); cambiado();
    }, { asa: '.crt-r-asa' });
    marcarPaso(paso);
    marcarSugerido();
    if (b.archivo) prepararRecorte();
    else actualizarVista();
    enfocar(paso);
  }
  const campo = (id, control) => html`<div class="crt-r-campo" data-paso="${id}"><span id="crt-r-${id}"><b>${ETIQUETAS[id]}</b><small>${AYUDAS[id]}</small></span>${control}</div>`;
  const enfocar = (p) => { const el = (p === 'claves' && $('[data-var]')) || $(`[data-c="${p}"]`); el?.focus({ preventScroll: false }); if (el?.select && el.tagName === 'INPUT' && p !== 'comunitaria') el.select(); };
  function marcarPaso(p) {
    paso = p;
    if (p !== 'nombre') revisado();
    raiz.querySelectorAll('.crt-r-campo').forEach((c) => c.classList.toggle('activo', c.dataset.paso === p));
  }
  function avanzar(desde) {
    const k = PASOS.indexOf(desde);
    if (k === PASOS.length - 1) return guardarYSeguir();
    enfocar(PASOS[k + 1]);
  }

  function pintarRarezas() {
    pintar($('.crt-r-rarezas'), html`${R.ORDEN_RAREZAS.map((k, n) => html`<button type="button" tabindex="-1" role="radio" aria-checked="${String(b.rareza === k)}" data-rareza="${k}">
      <kbd>${n + 1}</kbd>${gema(k)}<span>${RAREZAS[k].nombre}</span></button>`)}`);
  }
  // Chips: tocar el texto lo edita en el sitio (Enter guarda, Esc cancela); la X lo borra al momento.
  const statMal = (e) => e.valor === null || e.valor > 100 || !e.nombre || e.nombre.length > 12;
  const varMal = (t) => datos.palabrasDe(t).join('').replace(/[^a-z]/g, '').length < 3;
  function pintarChips() {
    pintar($('[data-lista="estadisticas"]'), html`${b.estadisticas.map((e, n) => html`<span class="crt-r-chip${statMal(e) ? ' mal' : ''}">
      <button type="button" tabindex="-1" data-edita-stat="${n}" title="Editar">${e.nombre || '?'} <b>${e.valor ?? '?'}</b></button><button type="button" tabindex="-1" class="x" data-quita-stat="${n}" aria-label="Quitar ${e.nombre}">${icono('cerrar', 10)}</button></span>`)}`);
    const inp = $('[data-c="estadisticas"]');
    if (inp) inp.placeholder = b.estadisticas.length >= 4 ? 'Ya hay 4: Enter para seguir' : b.estadisticas.length ? '+ Otra, por ejemplo Peligro 99' : 'Carisma 87';
  }
  function pintarClaves(foco) {
    const el = $('[data-lista="claves"]');
    if (!el) return;
    pintar(el, html`${b.claves.map((v, n) => html`<div class="crt-r-clave" data-clave="${n}">
      <span class="crt-r-asa" title="Arrastra para ordenar" aria-hidden="true">${icono('asa', 16)}</span><small>Clave ${n + 1}</small>
      ${v.map((t, j) => html`<span class="crt-r-chip${varMal(t) ? ' mal' : ''}"><button type="button" tabindex="-1" data-edita-var="${n},${j}" title="Editar">${t}</button><button type="button" tabindex="-1" class="x" data-quita-var="${n},${j}" aria-label="Quitar ${t}">${icono('cerrar', 10)}</button></span>`)}
      <input class="crt-r-mas" data-var="${n}" maxlength="40" autocapitalize="none" autocomplete="off" enterkeyhint="next" placeholder="+ variante" aria-label="Otra variante de la clave ${n + 1}">
      <button type="button" tabindex="-1" class="crt-r-quita-clave" data-quita-clave="${n}" aria-label="Borrar la clave ${n + 1}" title="Borrar la clave">${icono('borrar', 15)}</button></div>`)}`);
    const nueva = $('[data-c="claves"]');
    if (nueva) nueva.placeholder = b.claves.length >= 8 ? 'Ya hay 8 claves' : '+ Nueva clave';
    if (foco) $(foco)?.focus({ preventScroll: true });
    pintarNecesarias();
  }
  function pintarNecesarias() {
    const inp = $('[data-c="necesarias"]'), n = b.claves.filter((v) => v.length).length, lim = R.palabrasMax();
    if (!inp) return;
    inp.placeholder = String(n || '–');
    const nec = b.necesarias ?? n;
    $('[data-nec-de]').textContent = n ? `de ${n}${b.necesarias === null ? ' (todas)' : ''}` : 'sin claves todavía';
    const rojo = $('[data-nec-aviso]');
    rojo.hidden = !(nec > lim);
    rojo.textContent = `Pide ${nec} claves y en una búsqueda caben ${lim} palabras: es imposible de descubrir.`;
  }
  // La descripcion crece con el texto hasta verse entera; ademas se puede estirar a mano.
  function crecer() {
    const t = $('[data-c="descripcion"]');
    if (!t) return;
    if (t.scrollHeight > t.clientHeight) t.style.height = `${t.scrollHeight + 2}px`;
    $('[data-cuenta]').textContent = `${t.value.length}/180`;
  }
  function editar(boton, valor, que) {
    const chip = boton.closest('.crt-r-chip');
    const inp = crear(html`<input class="crt-r-edita" data-que="${que}" value="${valor}" maxlength="40" autocapitalize="none" autocomplete="off" aria-label="Editar">`);
    inp.size = Math.max(6, valor.length + 1);
    chip.replaceWith(inp);
    inp.focus(); inp.select();
  }
  // Enter o salir del campo: guarda. Esc: deja como estaba. Vacio: borra.
  function terminarEdicion(inp, guardar = true) {
    if (inp.dataset.hecho) return;
    inp.dataset.hecho = '1';
    const [tipo, a, c] = inp.dataset.que.split(','), v = inp.value.trim().replace(/\s+/g, ' ');
    if (guardar && tipo === 'stat') {
      if (v) b.estadisticas[+a] = R.leerEstadistica(v); else b.estadisticas.splice(+a, 1);
    } else if (guardar && tipo === 'var' && b.claves[+a]) {
      if (!v) b.claves[+a].splice(+c, 1);
      else { b.claves[+a][+c] = v; if (varMal(v)) aviso(`«${v}» necesita al menos 3 letras: la carta queda incompleta.`); }
    }
    if (tipo === 'stat') { pintarChips(); cambiado('estadisticas'); if (guardar) $('[data-c="estadisticas"]')?.focus({ preventScroll: true }); }
    else { pintarClaves(guardar ? `[data-var="${a}"]` : null); cambiado('claves'); }
  }
  function anadirVariante(n, t) {
    if (b.claves[n].length >= 12) { aviso('Como mucho, 12 variantes por clave.'); return false; }
    b.claves[n].push(t);
    if (varMal(t)) aviso(`«${t}» necesita al menos 3 letras: la carta queda incompleta.`);
    return true;
  }
  function anadirClave(t) {
    if (b.claves.length >= 8) { aviso('Como mucho, 8 claves.'); return false; }
    b.claves.push([]);
    anadirVariante(b.claves.length - 1, t);
    return true;
  }
  function pintarEstado() {
    const el = $('.crt-r-estado');
    if (!el || !b) return;
    const p = R.problemas(b), s = b._subida;
    pintar(el, html`${p.length ? html`<p class="crt-r-incompleta"><b>Incompleta</b>${p.map((t) => html`<span>${t}</span>`)}</p>` : html`<p class="crt-r-ok">${icono('hecho', 16)}Lista para publicar</p>`}
      ${avisosFila(b).length > 0 && html`<p class="crt-r-aviso"><b>Fila ${b.fila} de la hoja</b>${avisosFila(b).map((t) => html`<span>${t}</span>`)}</p>`}
      ${s?.error ? html`<p class="crt-r-aviso">${s.error} <button type="button" data-reintentar>Reintentar</button></p>` : s ? html`<p class="suave">Subiendo la imagen… ${Math.round((s.progreso ?? 0) * 100)} %</p>` : b.url && b.firmaSubida === R.firmaRecorte(b) ? html`<p class="suave">Imagen subida</p>` : ''}`);
    pintarMini(b);
    pintarProgreso();
  }
  // Los avisos de la hoja son solo de su borrador y se van al corregir su campo (los de la imagen, al ponerle una).
  const avisosFila = (x) => (x.avisosFila ?? []).map((a) => (typeof a === 'string' ? { c: null, t: a } : a))
    .filter((a) => !((x.archivo || x.url) && /imagen/i.test(a.t))).map((a) => a.t);
  const cambiado = (c) => {
    if (c && b.avisosFila?.some((a) => a.c === c)) b.avisosFila = b.avisosFila.filter((a) => a.c !== c);
    R.guardar(b); pintarEstado(); actualizarVista();
  };

  // Vista previa de la carta, con la foto ya recortada.
  function actualizarVista(conFoto = false) {
    clearTimeout(vistaTm);
    vistaTm = setTimeout(async () => {
      if (!vivo || !b) return;
      const yo = b;
      if (conFoto && img) {
        const c = document.createElement('canvas');
        R.pintarRecorte(c, yo, img, 600);
        const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
        if (!vivo || yo !== b) return;
        soltar(yo._vista);
        yo._vista = url(blob);
      }
      const el = $('.crt-r-vista');
      if (el) pintar(el, html`<div class="crt-r-carta">${anverso(R.fichaVista(yo), { ancho: 600 })}</div>`);
    }, conFoto ? 90 : 30);
  }

  // ---------------------------------------------------------------- Recorte
  async function prepararRecorte() {
    const yo = b;
    let suya;
    try { suya = await R.imagenDe(yo); } catch (e) { return aviso(mensaje(e)); }
    if (!vivo || yo !== b) return;
    img = suya;
    if (!b.recorte) b.recorte = R.recorteInicial(b.ancho, b.alto);
    R.limitar(b);
    dibujarRecorte();
    actualizarVista(true);
  }
  function dibujarRecorte() {
    const c = $('.crt-r-recorte canvas');
    if (!c || !img) return;
    const w = Math.round(c.parentElement.clientWidth * Math.min(2, devicePixelRatio || 1));
    R.pintarRecorte(c, b, img, Math.max(200, w));
  }
  const recortado = () => { dibujarRecorte(); actualizarVista(true); R.guardar(b); pintarEstado(); };
  const ro = new ResizeObserver(() => dibujarRecorte());
  ro.observe(raiz);

  let arrastre = null;
  raiz.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('.crt-r-recorte canvas');
    if (!c || !b?.archivo) return;
    arrastre = { x: e.clientX, y: e.clientY, w: c.clientWidth, h: c.clientHeight };
    c.setPointerCapture(e.pointerId);
    c.parentElement.focus({ preventScroll: true });
  });
  raiz.addEventListener('pointermove', (e) => {
    if (!arrastre) return;
    R.mover(b, -(e.clientX - arrastre.x) / arrastre.w, -(e.clientY - arrastre.y) / arrastre.h);
    arrastre.x = e.clientX; arrastre.y = e.clientY;
    dibujarRecorte();
  });
  const finArrastre = () => { if (arrastre) { arrastre = null; recortado(); } };
  raiz.addEventListener('pointerup', finArrastre);
  raiz.addEventListener('pointercancel', finArrastre);
  raiz.addEventListener('wheel', (e) => {
    if (!e.target.closest('.crt-r-recorte canvas')) return;
    e.preventDefault();
    R.zoom(b, e.deltaY < 0 ? 1.08 : 1 / 1.08);
    recortado();
  }, { passive: false });
  function teclaRecorte(e) {
    const k = e.key, paso2 = e.shiftKey ? 0.15 : 0.04;
    if (k === 'ArrowLeft') R.mover(b, -paso2, 0);
    else if (k === 'ArrowRight') R.mover(b, paso2, 0);
    else if (k === 'ArrowUp') R.mover(b, 0, -paso2);
    else if (k === 'ArrowDown') R.mover(b, 0, paso2);
    else if (k === '+' || k === '=') R.zoom(b, 1.1);
    else if (k === '-' || k === '_') R.zoom(b, 1 / 1.1);
    else if (k === 'r' || k === 'R') R.girar(b);
    else if (k === '0' || k === 'c' || k === 'C') b.recorte = R.recorteInicial(b.ancho, b.alto);
    else if (k === 'Enter') { e.preventDefault(); return enfocar('nombre'); }
    else return;
    e.preventDefault();
    recortado();
  }

  // ---------------------------------------------------------------- Teclado de los campos
  function teclaCampo(e, el) {
    const p = el.dataset.c, v = el.value?.trim?.() ?? '';
    if (p === 'rareza') {
      if (/^[1-5]$/.test(e.key)) { e.preventDefault(); b.rareza = R.ORDEN_RAREZAS[+e.key - 1]; pintarRarezas(); return cambiado('rareza'); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const k = (R.ORDEN_RAREZAS.indexOf(b.rareza) + (e.key === 'ArrowRight' ? 1 : 4)) % 5;
        b.rareza = R.ORDEN_RAREZAS[k]; pintarRarezas(); return cambiado('rareza');
      }
    }
    if (p === 'comunitaria') {
      if (/^[sSyY]$/.test(e.key)) { e.preventDefault(); b.comunitaria = true; el.value = 'Sí'; return cambiado('comunitaria'); }
      if (/^[nN]$/.test(e.key)) { e.preventDefault(); b.comunitaria = false; el.value = 'No'; return cambiado('comunitaria'); }
      if (e.key === ' ') { e.preventDefault(); b.comunitaria = !b.comunitaria; el.value = b.comunitaria ? 'Sí' : 'No'; return cambiado('comunitaria'); }
    }
    if (e.key === 'Backspace' && !el.value) {
      if (p === 'estadisticas' && b.estadisticas.length) {
        e.preventDefault();
        const q = b.estadisticas.pop();
        el.value = `${q.nombre}${q.valor !== null ? ` ${q.valor}` : ''}`;
        pintarChips(); return cambiado('estadisticas');
      }
      // En "+ Nueva clave" vacio: vuelve a la ultima clave.
      if (p === 'claves' && b.claves.length) { e.preventDefault(); return $(`[data-var="${b.claves.length - 1}"]`)?.focus(); }
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    if (p === 'estadisticas') {
      if (v && b.estadisticas.length < 4) {
        b.estadisticas.push(R.leerEstadistica(v)); el.value = '';
        pintarChips(); cambiado('estadisticas');
        if (b.estadisticas.length < 4) return;
      } else if (v) return aviso('Como mucho, 4 estadísticas.');
      return avanzar(p);
    }
    if (p === 'claves') {
      // "+ Nueva clave": con texto crea la clave y sigue en sus variantes; en vacio, se acabaron las claves.
      if (v) {
        if (anadirClave(v.replace(/\s+/g, ' '))) { el.value = ''; pintarClaves(`[data-var="${b.claves.length - 1}"]`); cambiado('claves'); }
        return;
      }
      return avanzar(p);
    }
    if (p === 'necesarias') {
      if (!v) b.necesarias = null;
      else if (/^\d+$/.test(v)) b.necesarias = +v;
      else { el.value = ''; b.necesarias = null; }
      cambiado('necesarias');
      return avanzar(p);
    }
    if (p === 'fecha') {
      const f = R.leerFecha(v);
      if (f.error) return aviso(f.error);
      b.fecha = f.fecha; el.value = R.fechaTexto(b.fecha);
      cambiado('fecha');
      return avanzar(p);
    }
    avanzar(p);
  }

  // "+ variante" de una clave: Enter con texto la anade y sigue ahi; Enter en vacio pasa a la clave siguiente
  // o, en la ultima, a "+ Nueva clave" (y otro Enter en vacio ahi termina las claves).
  // Retroceso en vacio: la ultima variante vuelve al campo; sin variantes, la clave se quita y se vuelve a la anterior.
  function teclaVariante(e, el) {
    const n = +el.dataset.var;
    if (e.key === 'Backspace' && !el.value) {
      e.preventDefault();
      if (b.claves[n]?.length) {
        const t = b.claves[n].pop();
        pintarClaves(`[data-var="${n}"]`);
        const inp = $(`[data-var="${n}"]`);
        if (inp) inp.value = t;
        return cambiado('claves');
      }
      b.claves.splice(n, 1);
      pintarClaves(n > 0 ? `[data-var="${n - 1}"]` : null);
      if (n === 0) enfocar('claves');
      return cambiado('claves');
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    const v = el.value.trim().replace(/\s+/g, ' ');
    if (!v) return ($(`[data-var="${n + 1}"]`) ?? $('[data-c="claves"]')).focus();
    if (anadirVariante(n, v)) { el.value = ''; pintarClaves(`[data-var="${n}"]`); cambiado('claves'); }
  }

  function guardarYSeguir(salto = 1) {
    if (!b) return;
    leerCampos();
    b.claves = b.claves.filter((x) => x.length);
    b.revisada = true;
    b.sugerido = false;
    R.guardar(b);
    if (b.archivo) cola.poner(b);
    const k = i + salto;
    if (salto > 0 && k >= lista.length) return mostrarRevision();
    abrirBorrador(Math.max(0, k));
  }
  // Lo escrito a medias en los huecos de lista tambien cuenta.
  function leerCampos() {
    const st = $('[data-c="estadisticas"]')?.value.trim();
    if (st && b.estadisticas.length < 4) b.estadisticas.push(R.leerEstadistica(st));
    raiz.querySelectorAll('.crt-r-edita').forEach((x) => terminarEdicion(x));
    raiz.querySelectorAll('[data-var]').forEach((x) => { const t = x.value.trim().replace(/\s+/g, ' '); if (t && b.claves[+x.dataset.var]) b.claves[+x.dataset.var].push(t); x.value = ''; });
    const cl = $('[data-c="claves"]')?.value.trim();
    if (cl && b.claves.length < 8) b.claves.push([cl.replace(/\s+/g, ' ')]);
    if ($('[data-c="claves"]')) $('[data-c="claves"]').value = '';
    const fe = $('[data-c="fecha"]')?.value.trim();
    if (fe !== undefined) { const f = R.leerFecha(fe); if (!f.error) b.fecha = f.fecha; }
  }

  // ---------------------------------------------------------------- Revision y publicacion
  function mostrarRevision() {
    vista = 'revision'; b = null;
    pintarTira();
    const listas = lista.filter((x) => !R.problemas(x).length), castigo = datos.todo()?.castigo;
    pintar($('.crt-r-cuerpo'), html`<div class="crt-r-revision">
      <div class="crt-r-rev-cab"><div><h2>Revisión</h2><p class="suave">${listas.length === lista.length ? `Las ${lista.length} están listas.` : `${listas.length} de ${lista.length} listas. Las incompletas no se publican: ábrelas para corregirlas.`}</p></div>
        <button type="button" class="boton principal" data-publicar ${!listas.length || castigo ? 'disabled' : ''}>${listas.length === 1 ? 'Publicar 1 carta' : `Publicar ${listas.length} cartas`}</button></div>
      ${castigo && html`<p class="crt-r-aviso">No puedes crear cartas hasta el ${cuando(castigo.hasta)}${castigo.motivo ? `. ${castigo.motivo}` : ''}. Los borradores se quedan guardados.</p>`}
      <div class="crt-r-rejilla">${lista.map((x, k) => {
        const p = R.problemas(x);
        if (x.archivo && !x._vista && x.mini) x._vista = url(x.mini); // hasta que se abra, la miniatura
        return html`<button type="button" class="crt-r-celda${p.length ? ' incompleta' : ''}" data-ir="${k}" aria-label="Abrir la carta ${k + 1}">
          <div class="crt-r-carta">${anverso(R.fichaVista(x), { ancho: 300 })}</div>
          ${p.length ? html`<span class="crt-r-marca">Incompleta</span><small>${p[0]}${p.length > 1 ? ` (y ${p.length - 1} más)` : ''}</small>` : ''}
          ${x.errorPublicar && html`<small class="mal">${x.errorPublicar}</small>`}</button>`;
      })}</div>
      <button type="button" class="boton secundario" data-anadir>${icono('mas', 16)}Añadir más imágenes</button></div>`);
    $('[data-publicar]')?.focus({ preventScroll: true });
  }
  async function publicar() {
    if (publicando) return;
    let candidatas = lista.filter((x) => !R.problemas(x).length);
    if (!candidatas.length) return;
    if (!(await confirmar(candidatas.length === 1 ? '¿Publicar 1 carta?' : `¿Publicar ${candidatas.length} cartas?`, 'Aparecerán en el juego para todo el grupo.', 'Publicar', { peligro: false }))) return;
    publicando = true;
    const boton = $('[data-publicar]');
    const estado = (t) => { if (boton) boton.textContent = t; };
    try {
      await datos.refrescar().catch(() => {});
      const k = datos.todo()?.castigo;
      if (k) { aviso(`No puedes crear cartas hasta el ${cuando(k.hasta)}.`); return; }
      // Primero que terminen de subir las imagenes.
      candidatas.forEach((x) => { if (x.firmaSubida !== R.firmaRecorte(x) || !x.url) { if (x._subida?.error) x._subida = null; cola.poner(x); } });
      while (vivo && candidatas.some((x) => x.firmaSubida !== R.firmaRecorte(x) && !x._subida?.error)) {
        estado(`Subiendo imágenes ${Math.round(cola.resumen(candidatas).fraccion * 100)} %`);
        await new Promise((ok) => setTimeout(ok, 250));
      }
      if (!vivo) return;
      let hechas = 0, fallos = 0;
      for (const x of candidatas) {
        if (x.firmaSubida !== R.firmaRecorte(x)) { x.errorPublicar = 'La imagen no se ha podido subir.'; fallos++; continue; }
        estado(`Publicando ${hechas + fallos + 1} de ${candidatas.length}…`);
        try {
          await datos.guardarSinRefrescar(R.paraServidor(x));
          hechas++;
          await R.quitar(x.id);
          soltar(x._url); soltar(x._vista); R.soltarImagen(x);
          lista = lista.filter((y) => y !== x);
        } catch (e) {
          x.errorPublicar = mensaje(e); fallos++;
          R.guardar(x);
          if (/no puedes crear/i.test(x.errorPublicar)) break; // castigo: no tiene sentido seguir
        }
      }
      datos.busqueda.resultado = null;
      await datos.refrescar().catch(() => {});
      aviso(fallos ? `${hechas} publicadas, ${fallos} con problemas.` : hechas === 1 ? '1 carta publicada.' : `${hechas} cartas publicadas.`);
      candidatas = null;
    } finally {
      publicando = false;
      if (vivo) { if (lista.length) mostrarRevision(); else { mostrarInicio(); } }
    }
  }

  // ---------------------------------------------------------------- Eventos
  raiz.addEventListener('keydown', (e) => {
    if (vista !== 'editor' || !b) {
      if (vista === 'inicio' && e.key === 'Enter' && e.target.matches('.crt-r-soltar')) { e.preventDefault(); $('[data-archivos]').click(); }
      return;
    }
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key === 'Enter') { e.preventDefault(); return guardarYSeguir(); }
    if (ctrl && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); return guardarYSeguir(e.key === 'ArrowRight' ? 1 : -1); }
    if (e.target.matches('.crt-r-edita')) {
      if (e.key === 'Enter') { e.preventDefault(); return terminarEdicion(e.target); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return terminarEdicion(e.target, false); }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (i + 1 >= lista.length) return mostrarRevision();
      return abrirBorrador(i + 1);
    }
    if (e.target.matches('[data-recorte]')) return teclaRecorte(e);
    if (e.target.matches('[data-var]')) return teclaVariante(e, e.target);
    const el = e.target.closest('[data-c]');
    if (el) teclaCampo(e, el);
  });
  raiz.addEventListener('focusout', (e) => { if (e.target.matches('.crt-r-edita') && e.target.isConnected) terminarEdicion(e.target); });
  raiz.addEventListener('focusin', (e) => {
    const c = e.target.closest('.crt-r-campo');
    if (c && vista === 'editor') marcarPaso(c.dataset.paso);
  });
  raiz.addEventListener('input', (e) => {
    const d = e.target.dataset;
    if (!b || !d.c) return;
    if (d.c === 'nombre') revisado();
    if (d.c === 'nombre' || d.c === 'descripcion' || d.c === 'lugar') { b[d.c] = e.target.value; cambiado(d.c); }
    if (d.c === 'descripcion') crecer();
    if (d.c === 'necesarias') { const v = e.target.value.trim(); b.necesarias = /^\d+$/.test(v) ? +v : null; pintarNecesarias(); cambiado('necesarias'); }
  });
  raiz.addEventListener('pointerdown', (e) => {
    if (e.target.matches('[data-c="nombre"]')) revisado();
    // Los botones de los chips no se quedan el foco: asi lo que se esta editando no se repinta antes del clic.
    if (e.target.closest('.crt-r-chip button, .crt-r-quita-clave, [data-nec]')) e.preventDefault();
  });
  raiz.addEventListener('click', async (e) => {
    const com = e.target.closest('[data-c="comunitaria"]');
    if (com && b) { b.comunitaria = !b.comunitaria; com.value = b.comunitaria ? 'Sí' : 'No'; return cambiado('comunitaria'); }
    const t = e.target.closest('button, [data-elegir]');
    if (!t) return;
    const d = t.dataset;
    if ('salir' in d) return volver('#/cartas');
    if (d.ir !== undefined) { if (vista === 'editor') { leerCampos(); R.guardar(b); } return abrirBorrador(+d.ir); }
    if ('revisar' in d) { if (vista === 'editor') { leerCampos(); R.guardar(b); } return mostrarRevision(); }
    if ('pegar' in d) { if (publicando) return; try { await recibirLo(await P.delPortapapeles()); } catch (x) { aviso(mensaje(x)); } return; }
    if ('anadir' in d || 'elegir' in d) return $('[data-archivos]').click();
    if ('elegirCarpeta' in d) return $('[data-carpeta]').click();
    if ('importar' in d) return $('[data-hoja]').click();
    if ('plantilla' in d) return descargar('plantilla-cartas.csv', new Blob([R.plantillaCSV()], { type: 'text/csv;charset=utf-8' }));
    if ('copiar' in d) { try { await navigator.clipboard.writeText(R.FORMATO); aviso('Explicación copiada.'); } catch { aviso('No se ha podido copiar.'); } return; }
    if ('publicar' in d) return publicar();
    if (!b) return;
    if ('una' in d) return $('input[data-una]').click();
    if (d.rareza) { b.rareza = d.rareza; pintarRarezas(); cambiado('rareza'); return $('[data-c="rareza"]').focus(); }
    if (d.quitaStat !== undefined || d.editaStat !== undefined || d.quitaVar || d.editaVar || d.quitaClave !== undefined) raiz.querySelectorAll('.crt-r-edita').forEach((x) => terminarEdicion(x, false));
    if (d.quitaStat !== undefined) { b.estadisticas.splice(+d.quitaStat, 1); pintarChips(); return cambiado('estadisticas'); }
    if (d.editaStat !== undefined) { const x = b.estadisticas[+d.editaStat]; return editar(t, `${x.nombre}${x.valor !== null ? ` ${x.valor}` : ''}`, `stat,${d.editaStat}`); }
    if (d.quitaVar) { const [n, j] = d.quitaVar.split(',').map(Number); b.claves[n]?.splice(j, 1); pintarClaves(); return cambiado('claves'); }
    if (d.editaVar) { const [n, j] = d.editaVar.split(',').map(Number); return editar(t, b.claves[n][j], `var,${n},${j}`); }
    if (d.quitaClave !== undefined) {
      const n = +d.quitaClave;
      if (b.claves[n]?.length > 1 && !(await confirmar(`¿Borrar la clave ${n + 1}?`, `Con sus ${b.claves[n].length} variantes.`, 'Borrar'))) return;
      b.claves.splice(n, 1); pintarClaves(); return cambiado('claves');
    }
    if (d.nec) {
      const n = b.claves.filter((v) => v.length).length, tope = Math.min(n, R.palabrasMax()), cur = b.necesarias ?? n, sig = cur + +d.nec;
      if (sig < 1 || (+d.nec > 0 && sig > tope)) return;
      b.necesarias = sig === n ? null : sig;
      $('[data-c="necesarias"]').value = b.necesarias ?? '';
      pintarNecesarias(); return cambiado('necesarias');
    }
    if (d.z) { R.zoom(b, +d.z > 0 ? 1.15 : 1 / 1.15); return recortado(); }
    if ('girar' in d) { R.girar(b); return recortado(); }
    if ('centrar' in d) { b.recorte = R.recorteInicial(b.ancho, b.alto); R.limitar(b); return recortado(); }
    if ('guardar' in d) return guardarYSeguir();
    if ('anterior' in d) return guardarYSeguir(-1);
    if ('reintentar' in d) { b._subida = null; cola.poner(b); return pintarEstado(); }
    if ('quitar' in d) {
      if (!(await confirmar('¿Quitar este borrador?', 'Se borra de la cola. La imagen original sigue en tu equipo.', 'Quitar'))) return;
      await R.quitar(b.id);
      soltar(b._url); soltar(b._vista);
      lista.splice(i, 1);
      if (!lista.length) return mostrarInicio();
      abrirBorrador(Math.min(i, lista.length - 1));
    }
  });
  raiz.addEventListener('change', (e) => {
    const inp = e.target;
    if (!inp.matches('input[type=file]') || !inp.files.length) return;
    const fs = [...inp.files];
    inp.value = '';
    recibir(fs, { sobre: 'una' in inp.dataset ? b : null }).catch((x) => aviso(mensaje(x)));
  });

  // Soltar archivos (y carpetas) en cualquier parte de la pantalla.
  const sobreZona = (e) => { if ([...(e.dataTransfer?.types ?? [])].some((t) => t === 'Files' || t === 'text/uri-list' || t === 'text/html')) { e.preventDefault(); raiz.classList.add('soltando'); } };
  const fuera = (e) => { if (!e.relatedTarget || !raiz.contains(e.relatedTarget)) raiz.classList.remove('soltando'); };
  raiz.addEventListener('dragover', sobreZona);
  raiz.addEventListener('dragleave', fuera);
  raiz.addEventListener('drop', async (e) => {
    e.preventDefault();
    raiz.classList.remove('soltando');
    const m = e.target.closest('.crt-r-mini[data-id]');
    const destino = m ? lista.find((x) => x.id === m.dataset.id) : vista === 'editor' && e.target.closest('.crt-r-editor') ? b : null;
    const sobre = destino && !destino.archivo ? destino : null;
    const p = P.deEvento(e.dataTransfer); // antes de esperar a nada: despues ya no se puede leer
    if (!sobre && (P.esSuelta(p) || (!p.archivos.length && p.img && p.url))) return recibirCopiada(p);
    const fs = await archivosSoltados(e.dataTransfer);
    if (vivo) recibir(fs, { sobre }).catch((x) => aviso(mensaje(x)));
  });

  return () => {
    vivo = false;
    document.removeEventListener('paste', pegar);
    ro.disconnect();
    clearTimeout(vistaTm);
    orden?.fin();
    if (b && vista === 'editor') { leerCampos(); R.guardar(b); }
    urls.forEach((u) => URL.revokeObjectURL(u));
    R.soltarImagen();
  };
}

// Archivos de un arrastre, entrando en las carpetas.
async function archivosSoltados(dt) {
  const entradas = [...(dt.items ?? [])].map((it) => it.webkitGetAsEntry?.()).filter(Boolean);
  if (!entradas.length) return [...(dt.files ?? [])];
  const salida = [];
  const leer = async (en) => {
    if (en.isFile) { salida.push(await new Promise((ok, mal) => en.file(ok, mal))); return; }
    const lector = en.createReader();
    for (;;) {
      const lote = await new Promise((ok, mal) => lector.readEntries(ok, mal));
      if (!lote.length) break;
      for (const x of lote) await leer(x);
    }
  };
  for (const en of entradas) await leer(en).catch((e) => console.warn(e));
  return salida;
}
function descargar(nombre, blob) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: nombre });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
