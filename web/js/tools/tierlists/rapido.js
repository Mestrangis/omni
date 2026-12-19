// Modo rapido de una plantilla: muchas imagenes de golpe (archivos, carpeta, pegar o desde otra pestana) y los nombres
// seguidos con el teclado. Es una capa encima del formulario: al terminar, le pasa los elementos.
import { html, pintar, crear } from '../../core/html.js';
import { abrirCapa, aviso, confirmar, nativa } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { yo } from '../../core/gente.js';
import { encuadrar } from '../../core/imagenes.js';
import * as P from '../../core/pegar.js';
import { icono } from './piezas.js';
import * as R from './rapido-datos.js';
import { filtrar, paginaEn, esDeTierMaker, nombresTM, nombreTM } from './tiermaker.js';
import { abrirZip, esZip } from '../../core/zip.js';

const limpio = (t) => t.trim().replace(/\s+/g, ' ');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// clave: de quien y de que plantilla son los borradores. hueco: cuantos caben. nombres: los que ya estan en el formulario,
// por si alli se han cambiado. traidas: [{ remota, nombre }] que ya se sabe que hay que meter. alPlantilla({ titulo, tiers }): si se suelta
// una plantilla guardada de TierMaker. alTerminar(lista). alCerrar(): siempre, al final.
export async function abrir({ clave, hueco, nombres, traidas = [], guardada = false, alPlantilla, alTerminar, alCerrar }) {
  let lista = [], vivo = true, pidiendo = false, terminando = false, quitada = null, guardado = 0, sucio = null;
  const vistas = new Map(), conRaton = matchMedia('(pointer: fine)').matches, hayCarpetas = !nativa && 'webkitdirectory' in document.createElement('input');
  const el = crear(html`<div class="tl tl-rapido" role="dialog" aria-modal="true" aria-label="Modo rápido" tabindex="-1">
    <header class="tl-cab"><button type="button" class="tl-redondo" data-cerrar aria-label="Cerrar">${icono('equis', 14)}</button><h1>Modo rápido</h1><button type="button" class="tl-suelto" data-vaciar hidden>Vaciar</button></header>
    <div class="tl-r-entrar"><b>${conRaton ? 'Suelta aquí las imágenes' : 'Añade muchas de golpe'}</b>
      <span>${conRaton ? 'Archivos, carpetas, un .zip o imágenes de otra pestaña. O copia una imagen y pulsa Ctrl+V, sin abrir nada.' : 'Elige varias a la vez o pega la que hayas copiado.'}</span>
      <div><button type="button" class="tl-btn" data-elegir>${icono('imagen', 18)}Elegir imágenes</button><button type="button" class="tl-btn claro" data-pegar>Pegar</button>${hayCarpetas && conRaton && html`<button type="button" class="tl-btn claro" data-carpeta>Elegir carpeta</button>`}<button type="button" class="tl-btn claro" data-zip>Elegir .zip</button></div></div>
    <div class="tl-linea tl-r-ia" hidden><button type="button" class="tl-suelto" data-ia>Sugerir nombres</button><small role="status">Rellena los que no hayas cambiado. Envía las miniaturas a Google.</small></div>
    <p class="tl-dato" data-nota hidden></p>
    ${guardada && html`<p class="tl-dato tl-r-tm"><b>De TierMaker:</b> descarga las imágenes con una extensión del navegador, como Imageye o Download All Images, y suelta aquí la carpeta o el .zip. Los logos y anuncios se quitan solos.</p>`}
    <div class="tl-dato tl-r-resumen" data-resumen hidden><div class="tl-linea"><span role="status" data-frase></span><button type="button" class="tl-suelto" data-ver-fuera>Ver descartadas</button></div><div data-fuera hidden></div></div>
    <div class="tl-r-rejilla"></div>
    ${conRaton && html`<p class="tl-r-teclas"><span><kbd>Ctrl</kbd>+<kbd>V</kbd> añadir la copiada</span><span><kbd>Enter</kbd> siguiente</span><span><kbd>Mayús</kbd>+<kbd>Enter</kbd> anterior</span><span><kbd>Supr</kbd> quitar</span><span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> terminar</span></p>`}
    <div class="tl-r-pie"><div class="tl-linea"><small role="status" data-estado></small><button type="button" class="tl-suelto" data-deshacer hidden>Deshacer</button></div>
      <div class="tl-progreso"><i><i></i></i></div><button type="button" class="tl-btn" data-terminar>Terminar</button></div>
    ${/* En el ordenador, sin filtro: esconderia las imagenes sin extension y los .zip. */''}<input type="file" accept="${conRaton ? '' : 'image/*'}" multiple hidden data-f="sueltas"><input type="file" webkitdirectory multiple hidden data-f="carpeta"><input type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden data-f="zip"></div>`);
  const $ = (q) => el.querySelector(q), rejilla = $('.tl-r-rejilla');
  const nodo = (x) => rejilla.querySelector(`[data-id="${x.id}"]`), campo = (x) => nodo(x)?.querySelector('input');

  // Rejilla: cada elemento se crea una vez y luego solo se toca lo que cambia, para no perder el foco al escribir.
  function anadirNodo(x, antes = null) {
    const n = crear(html`<div class="tl-r-el" data-id="${x.id}"><button type="button" data-recortar aria-label="Ajustar el recorte"></button><button type="button" class="tl-r-x" data-quitar aria-label="Quitar">${icono('equis', 11)}</button>
      <input maxlength="${R.MAX_NOMBRE}" value="${x.nombre}" placeholder="Nombre" aria-label="Nombre" autocomplete="off" enterkeyhint="next"><small></small></div>`);
    rejilla.insertBefore(n, antes);
    pintarFoto(x); pintarEstado(x);
  }
  function olvidarVista(x) { const v = vistas.get(x); if (v) URL.revokeObjectURL(v.url); vistas.delete(x); }
  function pintarFoto(x) {
    const b = nodo(x)?.querySelector('[data-recortar]');
    if (!b || !x.mini || vistas.get(x)?.de === x.mini) return;
    olvidarVista(x);
    const url = URL.createObjectURL(x.mini);
    vistas.set(x, { de: x.mini, url });
    pintar(b, html`<img src="${url}" alt="" decoding="async">`);
  }
  function pintarEstado(x) {
    const n = nodo(x);
    if (!n) return;
    n.classList.toggle('mal', !!(x._mal || x._fallo));
    n.classList.toggle('espera', !x.mini && !x._mal);
    n.style.setProperty('--p', x._sube ? x._p : 0);
    const s = n.querySelector('small'), c = n.querySelector('input');
    c.classList.toggle('sugerido', !!x.sugerido);
    c.placeholder = x._buscando ? 'Buscando nombre\u2026' : 'Nombre';
    if (x._mal) s.textContent = x._mal; else if (x._fallo) pintar(s, html`<button type="button" data-subir>Sin subir. Reintentar</button>`); else s.textContent = '';
  }
  function pintarPie() {
    const n = lista.length, subidas = lista.filter((x) => x.url).length, prep = lista.filter((x) => !x.mini && !x._mal).length, sin = lista.filter((x) => !limpio(x.nombre)).length;
    $('[data-estado]').textContent = !n ? 'Aún no hay ningún elemento.' : [plural(n, 'elemento', 'elementos'), prep && `preparando ${prep}`, subidas < n ? `${subidas} de ${n} subidos` : 'todo subido', sin && `${sin} sin nombre`].filter(Boolean).join(' \u00b7 ');
    $('.tl-progreso i i').style.width = `${n ? (lista.reduce((a, x) => a + (x.url ? 1 : x._sube ? x._p : 0), 0) / n) * 100 : 0}%`;
    $('[data-vaciar]').hidden = !n;
    $('[data-deshacer]').hidden = !quitada;
    $('[data-terminar]').disabled = terminando || !n;
    el.classList.toggle('con', n > 0);
  }
  R.alAvanzar((x) => { if (vivo && lista.includes(x)) { pintarEstado(x); pintarPie(); } });

  // Entradas ------------------------------------------------------------------
  const orden = () => (lista.length ? Math.max(...lista.map((x) => x.orden)) + 1 : 1);
  function trabajar(x, hacer) {
    x._mal = null;
    x._listo = hacer().then(async () => {
      if (!lista.includes(x)) return;
      await R.guardar(x);
      R.poner(x);
    }, (e) => { x._mal = mensaje(e); }).then(() => { if (vivo) { pintarFoto(x); pintarEstado(x); pintarPie(); } });
  }
  function meter(x, hacer) { lista.push(x); anadirNodo(x); trabajar(x, hacer); }
  const caben = (n) => {
    const q = Math.max(0, hueco - lista.length);
    if (n > q) aviso(q > 0 ? `Solo caben ${q} más.` : 'No caben más elementos.');
    return Math.min(n, q);
  };
  function empezarAEscribir(x) { if (conRaton && x && !rejilla.contains(document.activeElement)) ir(x); }
  // Que ha pasado con lo que se ha soltado. Las descartadas se pueden ver y recuperar hasta que llegue otra tanda.
  let descartadas = [], miniaturas = [];
  const soltarMinis = () => miniaturas.splice(0).forEach((u) => URL.revokeObjectURL(u));
  function resumir(encontradas, importadas, fuera, ilegibles = 0) {
    soltarMinis();
    descartadas = fuera;
    $('[data-resumen]').hidden = false;
    $('[data-frase]').textContent = `${plural(encontradas, 'imagen encontrada', 'imágenes encontradas')}, ${plural(importadas, 'importada', 'importadas')}, ${plural(encontradas - importadas, 'descartada', 'descartadas')}${ilegibles ? `. ${plural(ilegibles, 'archivo no se ha podido leer', 'archivos no se han podido leer')}` : ''}`;
    verFuera(false);
  }
  function verFuera(si) {
    const b = $('[data-ver-fuera]'), caja = $('[data-fuera]');
    b.hidden = !descartadas.length;
    b.textContent = si ? 'Ocultar descartadas' : 'Ver descartadas';
    b.setAttribute('aria-expanded', si);
    caja.hidden = !si;
    soltarMinis();
    pintar(caja, si ? html`<p>Toca una para recuperarla.</p><div>${descartadas.map((x, i) => { const u = URL.createObjectURL(x.archivo); miniaturas.push(u); return html`<button type="button" data-recuperar="${i}" title="${x.archivo.name}" aria-label="Recuperar ${x.archivo.name}"><img src="${u}" alt="" loading="lazy" decoding="async"><small>${x.motivo}</small></button>`; })}</div>
      ${descartadas.length > 1 && html`<button type="button" class="tl-suelto" data-recuperar="todas">Recuperar todas</button>`}` : '');
  }
  function recuperar(cual) {
    const l = cual === 'todas' ? descartadas.slice() : [descartadas[+cual]], n = caben(l.length);
    for (const d of l.slice(0, n)) {
      descartadas.splice(descartadas.indexOf(d), 1);
      const x = R.nuevo(clave, orden(), nombreTM(d.archivo.name));
      meter(x, () => R.preparar(x, d.archivo));
    }
    verFuera(descartadas.length > 0);
    pintarPie();
  }
  async function recibir(archivos, ilegibles = []) {
    let todos = [];
    ilegibles = [...ilegibles];
    try {
      for (const a of archivos) {
        if (!esZip(a)) { todos.push(a); continue; }
        $('[data-estado]').textContent = 'Abriendo el .zip\u2026';
        const z = await abrirZip(a);
        todos.push(...z.archivos); ilegibles.push(...z.ilegibles);
      }
    } catch (z) { pintarPie(); return aviso(mensaje(z)); }
    todos = await P.conTipo(todos);
    const fotos = todos.filter(P.esImagen).sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })), pagina = await paginaEn(todos);
    // Solo se filtra lo que llega a bulto: una carpeta, un .zip o una plantilla. Lo elegido de una en una entra siempre.
    const tm = guardada || !!pagina || esDeTierMaker(todos), aBulto = tm || todos.some((a) => a.ruta || a.webkitRelativePath);
    if (aBulto && fotos.length) $('[data-estado]').textContent = 'Mirando las imágenes\u2026';
    const { buenas, fuera } = aBulto ? await filtrar(fotos) : { buenas: fotos, fuera: [] };
    if (!vivo || terminando) return;
    if (pagina) alPlantilla?.(pagina);
    const de = lista.length, n = buenas.length ? caben(buenas.length) : 0;
    if (fotos.length > 1 || fuera.length || ilegibles.length) resumir(fotos.length, n, [...fuera, ...buenas.slice(n).map((archivo) => ({ archivo, motivo: 'Ya no cabe' }))], ilegibles.length);
    pintarPie();
    if (!fotos.length) return aviso(pagina ? 'Ya están el título y las tiers. Faltan las imágenes.' : 'Ahí no hay imágenes.');
    const nombres = tm ? nombresTM(buenas) : buenas.map((a) => (/\.\w{2,5}$/.test(a.name) ? R.nombreDe(a.name) : nombreTM(a.name)));
    buenas.slice(0, n).forEach((archivo, i) => { const x = R.nuevo(clave, orden(), nombres[i]); meter(x, () => R.preparar(x, archivo)); });
    pintarPie();
    empezarAEscribir(lista[de]);
  }
  // Una imagen copiada o traida de otra pestana. El nombre sale del texto que venia con ella y se puede cambiar siempre.
  function recibirCopiada(p) {
    if (!caben(1)) return;
    const a = p.archivos[0], remota = !a && !/^data:/i.test(p.url);
    const x = R.nuevo(clave, orden(), '', remota ? { remota: p.url } : {});
    x._buscando = true;
    if (remota) R.guardar(x);
    meter(x, () => (remota ? R.traer(x) : (a ? Promise.resolve(a) : P.bajar(p.url)).then((f) => R.preparar(x, f))));
    pintarPie();
    nodo(x).scrollIntoView({ block: 'nearest' });
    x._nombre = P.nombrar(p.pistas, () => x._listo.then(() => x.grande)).catch(() => '').then((n) => {
      x._buscando = false;
      if (!vivo || !lista.includes(x)) return;
      const c = campo(x), activo = document.activeElement;
      if (n && !x.nombre.trim()) {
        Object.assign(x, { nombre: n, deArchivo: null, sugerido: true });
        c.value = n;
        if (activo === c) c.select();
        R.guardar(x);
      }
      pintarEstado(x); pintarPie();
      if (!x.nombre.trim() && !(rejilla.contains(activo) && activo.tagName === 'INPUT' && !limpio(activo.value))) ir(x); // sin nombre: a escribirlo
    });
  }
  const recibirLo = (p) => (p.archivos.length && !P.esSuelta(p) ? recibir(p.archivos) : recibirCopiada(p));
  // El nombre sugerido deja de estar marcado al tocarlo o al pasar al siguiente.
  function revisado(x) { if (!x.sugerido) return; x.sugerido = false; pintarEstado(x); R.guardar(x); }

  // Teclado -------------------------------------------------------------------
  function ir(x) { const c = x && campo(x); if (!c) return; c.focus(); c.select(); c.scrollIntoView({ block: 'nearest' }); }
  const anotar = () => { clearTimeout(guardado); if (sucio) R.guardar(sucio); sucio = null; };
  function quitar(x) {
    const i = lista.indexOf(x);
    if (i < 0) return;
    const tenia = nodo(x).contains(document.activeElement);
    if (sucio === x) { clearTimeout(guardado); sucio = null; }
    lista.splice(i, 1);
    nodo(x).remove();
    olvidarVista(x);
    R.parar(x); R.quitar(x.id);
    quitada = { x, i };
    pintarPie();
    if (tenia) { if (lista.length) ir(lista[Math.min(i, lista.length - 1)]); else el.focus(); }
  }
  function deshacer() {
    const { x, i } = quitada;
    if (!caben(1)) return;
    quitada = null;
    const sig = lista[i];
    lista.splice(i, 0, x);
    anadirNodo(x, sig ? nodo(sig) : null);
    R.recuperar(x).then(() => R.poner(x));
    pintarPie(); ir(x);
  }
  const tapado = () => !!document.querySelector('.velo, .editor-foto');
  const deEvento = (e) => { const n = e.target.closest?.('.tl-r-el'); return n && lista.find((y) => y.id === n.dataset.id); };
  function tecla(e) {
    if (tapado() || e.isComposing || terminando) return;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return terminar(); }
    const x = deEvento(e), c = e.target, campoTexto = c.tagName === 'INPUT';
    if (!x) return;
    if (e.key === 'Enter' && campoTexto) {
      e.preventDefault();
      anotar();
      revisado(x);
      const sig = lista[lista.indexOf(x) + (e.shiftKey ? -1 : 1)];
      if (sig) ir(sig); else if (!e.shiftKey) aviso(conRaton ? 'Era el último. Ctrl+Enter para terminar.' : 'Era el último.');
    }
    // Supr borra letras si las hay a la derecha del cursor; con el nombre entero marcado (como queda al llegar) o al final, quita el elemento.
    if (e.key === 'Delete') {
      const fin = c.value?.length;
      if (!campoTexto || (c.selectionEnd === fin && (c.selectionStart === 0 || c.selectionStart === fin))) { e.preventDefault(); quitar(x); }
    }
  }
  function escribir(e) {
    const x = deEvento(e);
    if (!x) return;
    if (sucio && sucio !== x) anotar();
    x.nombre = e.target.value; sucio = x;
    revisado(x);
    clearTimeout(guardado);
    guardado = setTimeout(anotar, 400);
    pintarPie();
  }
  function pegar(e) {
    if (tapado() || terminando) return;
    const p = P.alPegar(e);
    if (!p) return;
    e.preventDefault();
    recibirLo(p);
  }
  async function soltar(e) {
    e.preventDefault();
    el.classList.remove('encima');
    if (tapado() || terminando) return;
    const p = P.deEvento(e.dataTransfer); // antes de esperar a nada: despues ya no se puede leer
    let fs;
    try { fs = await R.archivosDe(e.dataTransfer); } catch { return aviso('No se ha podido leer esa carpeta.'); }
    if (!vivo) return;
    if (P.esSuelta(p) || (p.url && !(await P.conTipo(fs.archivos)).some(P.esImagen))) recibirCopiada(p); else recibir(fs.archivos, fs.ilegibles);
  }
  const encima = (e) => { e.preventDefault(); if (!tapado()) el.classList.add('encima'); };
  const fuera = (e) => { if (!e.relatedTarget) el.classList.remove('encima'); };

  async function sugerir() {
    if (pidiendo) { pidiendo = false; return; }
    const b = $('[data-ia]'), s = $('.tl-r-ia small'), l = lista.filter((x) => x.grande && !x._visto && R.intacto(x));
    if (!l.length) return aviso('No hay nombres por sugerir.');
    let n = 0;
    pidiendo = true; b.textContent = 'Parar';
    try {
      await R.sugerir(l, { dice: (t) => { s.textContent = t; }, sigue: () => vivo && pidiendo, pon: (x, nombre) => {
        if (!lista.includes(x) || !R.intacto(x)) return;
        x.nombre = nombre; x.deArchivo = null; n++;
        campo(x).value = nombre;
        R.guardar(x);
      } });
      s.textContent = n ? `${plural(n, 'nombre puesto', 'nombres puestos')}. Repásalos: se pueden cambiar.` : 'No ha reconocido ninguno.';
    } catch (e) { s.textContent = mensaje(e); }
    pidiendo = false; b.textContent = 'Sugerir nombres';
    if (vivo) pintarPie();
  }

  async function terminar() {
    if (terminando || !lista.length) return;
    anotar();
    if (lista.some((x) => x._buscando)) {
      terminando = true; pintarPie();
      await Promise.all(lista.map((x) => x._nombre));
      terminando = false;
      if (!vivo) return;
      pintarPie();
    }
    const sin = lista.find((x) => !limpio(x.nombre));
    if (sin) { aviso('Falta un nombre.'); return ir(sin); }
    terminando = true; pintarPie();
    const b = $('[data-terminar]');
    b.textContent = 'Preparando las imágenes\u2026';
    await Promise.all(lista.map((x) => x._listo));
    terminando = false;
    if (!vivo) return;
    b.textContent = 'Terminar';
    pintarPie();
    const mal = lista.find((x) => x._mal);
    if (mal) { aviso('Hay una imagen que no se ha podido abrir. Quítala para seguir.'); return nodo(mal).scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    const otra = lista.find((x) => !limpio(x.nombre)); // se ha podido borrar mientras esperaba
    if (otra) return ir(otra);
    anotar();
    alTerminar(lista.map((x) => (x.url ? { borrador: x.id, nombre: limpio(x.nombre), foto_url: x.url }
      : { borrador: x.id, nombre: limpio(x.nombre), blob: x.blob, foto_url: URL.createObjectURL(x.blob), subida: () => R.subida(x) })));
    capa.cerrar();
  }

  async function ajustar(x) {
    let b;
    try { b = await encuadrar(x.grande, 'elemento'); } catch (z) { return aviso(mensaje(z)); }
    if (!b || !lista.includes(x)) return;
    await R.recortar(x, b);
    await R.guardar(x);
    R.poner(x);
    if (vivo) { pintarFoto(x); pintarEstado(x); pintarPie(); if (conRaton) ir(x); }
  }
  el.addEventListener('click', async (e) => {
    const t = (q) => e.target.closest(q), x = deEvento(e);
    if (t('[data-cerrar]')) return capa.cerrar();
    if (terminando) return;
    if (t('[data-elegir]')) return $('[data-f=sueltas]').click();
    if (t('[data-pegar]')) { try { recibirLo(await P.delPortapapeles()); } catch (z) { aviso(mensaje(z)); } return; }
    if (t('[data-carpeta]')) return $('[data-f=carpeta]').click();
    if (t('[data-zip]')) return $('[data-f=zip]').click();
    if (t('[data-ver-fuera]')) return verFuera($('[data-fuera]').hidden);
    if (t('[data-recuperar]')) return recuperar(t('[data-recuperar]').dataset.recuperar);
    if (t('[data-terminar]')) return terminar();
    if (t('[data-ia]')) return sugerir();
    if (t('[data-deshacer]')) return deshacer();
    if (t('[data-vaciar]')) {
      if (!(await confirmar('¿Vaciar el modo rápido?', `Se ${lista.length === 1 ? 'quitará' : 'quitarán'} ${plural(lista.length, 'elemento', 'elementos')}.`, 'Vaciar'))) return;
      sucio = null;
      for (const y of lista.splice(0)) { nodo(y).remove(); olvidarVista(y); R.parar(y); R.quitar(y.id); }
      quitada = null;
      resumir(0, 0, []); $('[data-resumen]').hidden = true;
      return pintarPie();
    }
    if (!x) return;
    if (t('[data-quitar]')) return quitar(x);
    if (t('[data-subir]')) { R.poner(x); pintarEstado(x); return pintarPie(); }
    if (t('[data-recortar]') && x.grande) return ajustar(x);
  });
  el.addEventListener('change', (e) => { const f = e.target.closest('[data-f]'); if (!f) return; const l = [...f.files]; f.value = ''; if (l.length) recibir(l); });
  el.addEventListener('input', escribir);
  el.addEventListener('pointerdown', (e) => { const x = e.target.tagName === 'INPUT' && deEvento(e); if (x) revisado(x); });
  const conRed = () => lista.forEach((x) => { if (x._fallo) R.poner(x); });
  const oyentes = [[document, 'keydown', tecla], [document, 'paste', pegar], [document, 'dragover', encima], [document, 'dragleave', fuera], [document, 'drop', soltar], [window, 'online', conRed]];
  for (const [d, n, f] of oyentes) d.addEventListener(n, f);
  const pagina = document.documentElement;
  pagina.classList.add('editando');
  const capa = abrirCapa(el, () => {
    vivo = false;
    anotar();
    for (const [d, n, f] of oyentes) d.removeEventListener(n, f);
    R.alAvanzar(null);
    vistas.forEach((v) => URL.revokeObjectURL(v.url));
    soltarMinis();
    pagina.classList.remove('editando');
    alCerrar?.();
  });
  el.focus({ preventScroll: true });
  pintarPie();

  P.pedirOpciones().then((o) => {
    if (!vivo) return;
    $('.tl-r-ia').hidden = !o.gemini;
    if (o.gemini === false && yo()?.es_admin) { $('[data-nota]').hidden = false; $('[data-nota]').textContent = 'Para sugerir nombres con IA, pon la clave de Gemini en el panel de admin, en Tier lists.'; }
  });
  try {
    const l = await R.leer(clave);
    if (!vivo) return;
    const primero = lista[0] ? nodo(lista[0]) : null;
    lista = [...l, ...lista];
    for (const x of l) {
      if (nombres.has(x.id)) x.nombre = nombres.get(x.id);
      anadirNodo(x, primero);
      if (x.blob) R.poner(x); else if (x.remota) trabajar(x, () => R.traer(x));
    }
    for (const { remota, nombre } of traidas.slice(0, traidas.length && caben(traidas.length))) { const x = R.nuevo(clave, orden(), nombre, { remota }); R.guardar(x); meter(x, () => R.traer(x)); }
    pintarPie();
    empezarAEscribir(l.find((x) => !limpio(x.nombre)) ?? l[0] ?? lista[0]);
  } catch (e) { console.warn(e); aviso('Este navegador no deja guardar borradores: no cierres sin terminar.'); }
}
