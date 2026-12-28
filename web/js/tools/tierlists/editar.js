// Crear una plantilla, cambiarla (quien la creo) o solo anadirle elementos (si deja).
import { html, pintar } from '../../core/html.js';
import { abrirCapa, aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente, nombreDe } from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { quien as elegirQuien, confirmarAnterior } from '../../core/quien.js';
import { reordenable } from '../../core/arrastrar.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { reemplazar, irAPestana } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { importar, direccionBuena } from './tiermaker.js';
import { claves, quitar as quitarBorrador } from './rapido-datos.js';
import { cabecera, icono, ficha, fichita, letra, hoja, color } from './piezas.js';
import { esperar } from '../../core/espera.js';

const DE_SERIE = [['S', '#FF7F7F', 'Lo mejor de lo mejor'], ['A', '#FFBF7F', 'Muy bueno'], ['B', '#FFDF7F', 'Está bien'], ['C', '#FFFF7F', 'Regular'], ['D', '#BFFF7F', 'Lo peor de lo peor']];
const COLORES = ['#FF7F7F', '#FFBF7F', '#FFDF7F', '#FFFF7F', '#BFFF7F', '#FF7FBF', '#D8B98A', '#7FBFFF', '#7FFFFF', '#7FFF7F', '#D9D6CE'];
const VER = [['votar', 'Después de votar', 'Ves las de los demás cuando envías la tuya'], ['cierre', 'Al cerrar', 'Nadie ve nada hasta la fecha de cierre'], ['siempre', 'Siempre', 'Todo a la vista desde el principio']];
// Lo que entiende el campo de fecha y hora, en la hora de aqui.
const paraCampo = (f) => { const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const MAX = 200, MAX_TIERS = 12;

export function montar(raiz, id = null, soloAnadir = false) {
  const f = { titulo: '', descripcion: '', abierta: true, cierra: '', ver_otros: 'votar', niveles: DE_SERIE.map(([nombre, c, descripcion]) => ({ nombre, color: c, descripcion })), elementos: [], gente: new Set() };
  let vivo = true, ocupado = false, listo = !id, orig = null, tocada = false, vis = 'grupo', orden = null, sinMeter = 0;
  const clave = `${miId()}:${id ?? 'nueva'}${soloAnadir ? ':mas' : ''}`; // de que son los borradores del modo rapido
  const creador = () => (orig ? orig.creador : miId());
  const personas = () => gente().filter((p) => p.activo || p.id === creador() || orig?.miembros.includes(p.id)).map((p) => p.id);
  const quien = elegirQuien({ tipo: () => vis, poner: (v) => { vis = v; }, personas, si: () => f.gente, cambia: () => { tocada = true; leer(); dibujar(); }, fijo: (u) => u === creador(),
    motivo: (u) => (u === miId() ? 'La tier list es tuya: la ves siempre.' : 'Quien la creó la ve siempre.') });

  function cargar() {
    const d = datos.detalle(id);
    if (!d || listo) return;
    if (!datos.gestiona(d) && !(soloAnadir && datos.puedeAnadir(d))) return reemplazar(`#/tierlists/${id}`);
    orig = d;
    if (!soloAnadir) Object.assign(f, { titulo: d.titulo, descripcion: d.descripcion ?? '', abierta: d.abierta, cierra: d.cierra_en ? paraCampo(d.cierra_en) : '', ver_otros: d.ver_otros, niveles: d.niveles.map((n) => ({ ...n })), elementos: d.elementos.map((e) => ({ ...e })) });
    listo = true;
  }
  const limpio = (t) => t.trim().replace(/\s+/g, ' ');
  const soltar = (e) => { if (e.blob) URL.revokeObjectURL(e.foto_url); };
  // Deja de ser el del modo rapido (se ha quitado o se le ha cambiado la foto).
  const desligar = (e) => { if (e.borrador) quitarBorrador(e.borrador); delete e.borrador; delete e.subida; };

  const filaTier = (n, i) => html`<div class="tl-tier" data-tier style="${color(n.color)}"><span class="tl-asa" aria-hidden="true">${icono('asa', 18)}</span>
    <button type="button" data-tier-editar="${i}" aria-label="Nombre y color de la tier ${n.nombre || i + 1}">${letra({ nombre: n.nombre || '?' })}</button>
    <input data-tier-desc="${i}" value="${n.descripcion ?? ''}" maxlength="60" placeholder="Qué significa, si quieres" aria-label="Qué significa la tier ${n.nombre || i + 1}" autocomplete="off">
    ${f.niveles.length > 2 && html`<button type="button" class="tl-x" data-quitar-tier="${i}" aria-label="Quitar la tier ${n.nombre || i + 1}">${icono('equis', 12)}</button>`}</div>`;
  function dibujar() {
    if (!vivo) return;
    if (!listo) return pintar(raiz, html`<div class="pagina tl">${cabecera('Plantilla')}<p class="tl-vacio">${esperar()}</p></div>`);
    if (!tocada) { vis = orig?.visibilidad ?? 'grupo'; f.gente = new Set(vis === 'personas' ? [...orig.miembros, creador()] : [creador()]); }
    pintar(raiz, html`<div class="pagina tl">${cabecera(soloAnadir ? 'Añadir elementos' : id ? 'Editar plantilla' : 'Nueva plantilla')}
      ${soloAnadir ? html`<p class="tl-dato">Se añadirán a «${orig.titulo}» y cada uno los tendrá sin colocar en su versión.</p>` : html`
        <label class="tl-campo"><span>Nombre</span><input data-k="titulo" maxlength="80" value="${f.titulo}" placeholder="Las mejores pelis de miedo" autocomplete="off"></label>
        <label class="tl-campo"><span>Descripción, si quieres</span><textarea data-k="descripcion" rows="2" maxlength="500">${f.descripcion}</textarea></label>`}
      <section class="tl-seccion"><div class="tl-linea"><h2>${soloAnadir ? 'Elementos nuevos' : 'Elementos'}</h2><small>${f.elementos.length || ''}</small></div>
        <div class="tl-rejilla">${f.elementos.map((e, i) => ficha(e, { t: 66, atributo: html`data-editar="${i}"` }))}<button type="button" class="tl-nuevo" data-nuevo>${icono('camara', 20)}Añadir</button></div>
        <div class="tl-masivo"><button type="button" class="tl-suelto" data-rapido>${icono('imagen', 16)}Modo rápido${sinMeter > 0 && ` \u00b7 ${sinMeter} sin añadir`}</button><button type="button" class="tl-punteado" data-usuarios>${icono('gente', 16)}Usuarios de la app</button>${!id && html`<button type="button" class="tl-punteado" data-tiermaker>${icono('mas', 14)}Importar de TierMaker</button>`}</div>
        ${f.elementos.length > 0 && html`<p class="tl-dato">Toca un elemento para cambiarlo o quitarlo.</p>`}</section>
      ${!soloAnadir && html`<section class="tl-seccion"><h2>Tiers</h2>
        <div class="tl-tiers">${f.niveles.map(filaTier)}</div>
        ${f.niveles.length < MAX_TIERS && html`<button type="button" class="tl-punteado" data-tier-nueva>${icono('mas', 14)}Añadir tier</button>`}
        <p class="tl-dato">De mejor a peor. Arrástralas por la izquierda para ordenarlas y toca la letra para cambiar el nombre o el color.${id ? ' Si quitas una, sus elementos pasan a «sin colocar» en la versión de cada uno.' : ''}</p></section>
      <section class="tl-seccion"><h2>Cierre</h2><div class="tl-fecha"><input type="datetime-local" data-k="cierra" value="${f.cierra}" aria-label="Fecha de cierre">${f.cierra && html`<button type="button" class="tl-x" data-sin-cierre aria-label="Quitar la fecha de cierre">${icono('equis', 12)}</button>`}</div>
        <p class="tl-dato">Opcional. Al llegar la fecha ya no se puede votar y se ven todas las versiones.${id ? ' Si pones una que ya ha pasado, se cierra al guardar.' : ''}</p></section>
      <section class="tl-seccion"><h2>Visibilidad</h2><div class="tl-radios" role="radiogroup" aria-label="Cuándo se ven las versiones de los demás">${VER.map(([v, n, t]) => html`<button type="button" role="radio" data-ver="${v}" aria-checked="${String(v === f.ver_otros)}"><i></i><span><b>${n}</b><small>${t}</small></span></button>`)}</div></section>
      <section class="tl-seccion"><h2>Quién la ve y vota</h2>${quien.pintar()}
        ${orig?.enviados.length > 0 && html`<p class="tl-dato">Si quitas a alguien que ya ha votado, deja de verla, pero su versión se queda y sigue contando.</p>`}</section>
      <label class="tl-compara ancho"><span id="tl-abierta">Los demás pueden añadir elementos</span><button type="button" role="switch" aria-labelledby="tl-abierta" aria-checked="${String(f.abierta)}" data-abierta><i></i></button></label>`}
      <p class="tl-error" role="alert" hidden></p>
      <button type="button" class="tl-btn" data-guardar>${soloAnadir ? 'Añadir' : id ? 'Guardar cambios' : 'Crear y votar'}</button>
      ${id && !soloAnadir && html`<button type="button" class="tl-btn nada" data-borrar>Borrar la plantilla</button>`}</div>`);
    orden?.fin();
    const caja = raiz.querySelector('.tl-tiers');
    orden = caja && reordenable(caja, '[data-tier]', (a, b) => { leer(); f.niveles.splice(b, 0, ...f.niveles.splice(a, 1)); dibujar(); }, { asa: '.tl-asa' });
  }
  const leer = () => {
    raiz.querySelectorAll('[data-k]').forEach((x) => { f[x.dataset.k] = x.value; });
    raiz.querySelectorAll('[data-tier-desc]').forEach((x) => { f.niveles[+x.dataset.tierDesc].descripcion = x.value; });
  };
  const caben = (n = 1) => {
    if ((soloAnadir ? orig.elementos.length : 0) + f.elementos.length + n <= MAX) return true;
    aviso(`Como mucho, ${MAX} elementos.`);
    return false;
  };

  // Los que se quedaron en el modo rapido sin anadir.
  const contar = () => claves(clave).then((l) => {
    const ya = new Set(f.elementos.map((e) => e.borrador)), n = l.filter((x) => !ya.has(x)).length;
    if (n === sinMeter || !vivo) return;
    leer(); sinMeter = n; dibujar();
  }, () => {});
  async function modoRapido(b, mas = {}) {
    b.disabled = true;
    const mios = f.elementos.filter((e) => e.borrador);
    try {
      const m = await import('./rapido.js');
      if (!vivo) return;
      m.abrir({ clave, hueco: MAX - (soloAnadir ? orig.elementos.length : 0) - f.elementos.length + mios.length, nombres: new Map(mios.map((e) => [e.borrador, e.nombre])), ...mas, alPlantilla: id ? undefined : ponerPlantilla,
        alTerminar: (l) => { mios.forEach(soltar); f.elementos = [...f.elementos.filter((e) => !e.borrador), ...l]; dibujar(); }, alCerrar: contar });
    } catch (x) { aviso(mensaje(x)); } finally { b.disabled = false; }
  }
  // Titulo y tiers de una plantilla importada. No pisa lo que ya se haya escrito.
  function ponerPlantilla({ titulo, tiers }) {
    leer();
    if (!limpio(f.titulo)) f.titulo = titulo;
    const deSerie = f.niveles.length === DE_SERIE.length && f.niveles.every((n, i) => n.nombre === DE_SERIE[i][0] && n.color === DE_SERIE[i][1] && n.descripcion === DE_SERIE[i][2]);
    if (tiers.length >= 2 && deSerie) f.niveles = tiers;
    dibujar();
  }
  function deTierMaker(b) {
    const el = hoja('Importar de TierMaker', html`<h2>Importar de TierMaker</h2><form><label class="tl-campo"><span>Dirección de la plantilla</span><input inputmode="url" placeholder="tiermaker.com/create/…" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="500"></label>
      <p class="tl-dato">Entra todo en el modo rápido: ahí lo revisas, lo recortas y, si quieres, le pones nombres.</p><p class="tl-error" role="alert" hidden></p><button class="tl-btn">Importar</button></form>`);
    const campo = el.querySelector('input'), err = el.querySelector('.tl-error'), boton = el.querySelector('form button');
    let abierta = true;
    const capa = abrirCapa(el, () => { abierta = false; });
    campo.focus();
    const seguir = (mas) => { capa.cerrar(); modoRapido(b.isConnected ? b : raiz.querySelector('[data-tiermaker]'), mas); };
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('.tl-tirador')) return capa.cerrar();
      if (e.target.closest('[data-guardada]')) seguir({ guardada: true });
    });
    el.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      const mal = (m) => { err.textContent = m; err.hidden = false; campo.focus(); };
      if (!direccionBuena(campo.value)) return mal('Pega la dirección de una plantilla, como tiermaker.com/create/nombre-123.');
      boton.disabled = true; boton.textContent = 'Leyendo la plantilla…';
      let r;
      try { r = await importar(campo.value); } catch (x) { r = null; if (abierta) mal(mensaje(x)); }
      if (!abierta || !vivo) return;
      boton.disabled = false; boton.textContent = 'Importar';
      if (!r) return;
      if (r.plan_b === 'no_existe') return mal('TierMaker dice que esa plantilla no existe. Revisa la dirección.');
      ponerPlantilla(r);
      if (!r.plan_b) return seguir({ traidas: r.imagenes });
      const porque = { sin_imagenes: 'Ya están puestos el título y las tiers, pero TierMaker no da las imágenes a otras webs.', bloqueo: 'TierMaker no deja que otras webs lean sus plantillas.', cambio: 'TierMaker ha cambiado su web y no se encuentran las imágenes.' }[r.plan_b] ?? 'TierMaker no ha respondido.';
      pintar(el.querySelector('form'), html`<p class="${r.plan_b === 'sin_imagenes' ? 'tl-dato' : 'tl-error'}" role="alert">${porque} Descárgalas tú, desde un ordenador:</p>
        <ol class="tl-pasos"><li>Instala en el navegador una extensión para descargar imágenes, como Imageye o Download All Images.</li><li>Abre la plantilla en TierMaker y espera a que se vean todas.</li><li>Con la extensión, descarga todas las imágenes.</li><li>Suelta en el modo rápido la carpeta o el .zip.</li></ol>
        <div class="tl-botones"><a class="tl-btn claro" href="${r.url}" target="_blank" rel="noopener noreferrer">Abrir en TierMaker</a><button type="button" class="tl-btn" data-guardada>Ya las tengo</button></div>`);
    });
  }
  function elegirUsuarios() {
    const puestos = new Set((soloAnadir ? orig.elementos : []).map((e) => e.usuario)), si = new Set(f.elementos.map((e) => e.usuario).filter(Boolean));
    const ids = [...new Set([...gente().filter((p) => p.activo && !puestos.has(p.id)).map((p) => p.id), ...si])];
    if (!ids.length) return aviso('Ya están todos.');
    const el = hoja('Usuarios de la app', html`<h2>Usuarios de la app</h2><p class="tl-dato">Cada persona marcada será un elemento, con su foto.</p><div data-lista></div><button type="button" class="tl-btn" data-listo>Listo</button>`);
    const poner = () => pintar(el.querySelector('[data-lista]'), s.pintar()), s = selector({ personas: () => ids, si, cambia: poner });
    poner();
    const capa = abrirCapa(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('.tl-tirador')) return capa.cerrar();
      if (s.pulsar(e) || !e.target.closest('[data-listo]')) return;
      const ya = new Set(f.elementos.map((x) => x.usuario)), quedan = f.elementos.filter((x) => !x.usuario || si.has(x.usuario)), nuevos = ids.filter((u) => si.has(u) && !ya.has(u));
      if (!caben(nuevos.length - (f.elementos.length - quedan.length))) return;
      // Si se desmarca y se vuelve a marcar a alguien que ya estaba, sigue siendo el mismo elemento.
      f.elementos = [...quedan, ...nuevos.map((u) => (!soloAnadir && orig?.elementos.find((x) => x.usuario === u)) || { nombre: nombreDe(u), usuario: u })];
      capa.cerrar(); dibujar();
    });
  }
  // Nombre y color de una tier.
  function editarTier(n) {
    const el = hoja('Tier', html`<h2>Tier</h2><label class="tl-campo"><span>Nombre</span><input maxlength="20" value="${n.nombre}" autocomplete="off"></label>
      <div class="tl-colores" role="radiogroup" aria-label="Color">${COLORES.map((c, i) => html`<button type="button" role="radio" data-c="${c}" aria-label="Color ${i + 1}" aria-checked="${String(c === n.color.toUpperCase())}" style="${color(c)}"></button>`)}</div>
      <button type="button" class="tl-btn" data-listo>Listo</button>`);
    const campo = el.querySelector('input'), capa = abrirCapa(el, () => { n.nombre = limpio(campo.value); dibujar(); });
    if (!n.nombre) campo.focus();
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === campo) { e.preventDefault(); capa.cerrar(); } });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b) { n.color = b.dataset.c; el.querySelectorAll('[data-c]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); }
      if (e.target === el || e.target.closest('[data-listo], .tl-tirador')) capa.cerrar();
    });
  }
  // Un elemento: foto y nombre. Al crearlos se pueden encadenar varios.
  function editarElemento(i = -1) {
    let e = f.elementos[i] ?? { nombre: '' }, nuevo = i < 0;
    const el = hoja('Elemento', html`<h2>${nuevo ? 'Nuevo elemento' : 'Elemento'}</h2><div class="tl-uno-el"><button type="button" data-foto aria-label="Elegir la foto"></button>
        <label class="tl-campo"><span>Nombre, si quieres</span><input maxlength="40" value="${datos.nombreEl(e)}" ${e.usuario ? 'disabled' : ''} placeholder="Nombre" autocomplete="off" enterkeyhint="${nuevo ? 'next' : 'done'}"></label></div>
      ${e.usuario && html`<p class="tl-dato">Es alguien de la app: salen su foto y su nombre de ahora.</p>`}<p class="tl-error" role="alert" hidden></p>
      <div class="tl-botones">${nuevo ? html`<button type="button" class="tl-btn claro" data-otro>Añadir otro</button>` : html`<button type="button" class="tl-btn claro" data-quitar>Quitar</button>`}<button type="button" class="tl-btn" data-listo>Listo</button></div>`);
    const campo = el.querySelector('input'), err = el.querySelector('.tl-error'), capa = abrirCapa(el, () => { if (nuevo) soltar(e); dibujar(); });
    const verFoto = () => pintar(el.querySelector('[data-foto]'), datos.fotoEl(e) || e.usuario ? fichita(e, 72) : html`<span class="tl-nuevo">${icono('camara', 22)}Foto</span>`);
    // Guarda lo escrito. Devuelve false si no hay ni foto ni nombre.
    const apuntar = () => {
      if (e.usuario) return true;
      const n = limpio(campo.value);
      if (!n && !e.foto_url) { err.textContent = 'Pon una foto o un nombre.'; err.hidden = false; campo.focus(); return false; }
      e.nombre = n;
      if (nuevo) { if (!caben()) return false; f.elementos.push(e); }
      return true;
    };
    const otro = () => { if (apuntar()) { e = { nombre: '' }; campo.value = ''; err.hidden = true; verFoto(); campo.focus(); dibujar(); } };
    const listo = () => {
      if (nuevo && !limpio(campo.value) && !e.foto_url) return capa.cerrar();
      if (apuntar()) { nuevo = false; capa.cerrar(); }
    };
    verFoto();
    if (!e.usuario) campo.focus();
    el.addEventListener('keydown', (x) => { if (x.key === 'Enter' && x.target === campo) { x.preventDefault(); if (nuevo) otro(); else listo(); } });
    el.addEventListener('click', async (x) => {
      const t = (q) => x.target.closest(q);
      if (x.target === el || t('.tl-tirador') || t('[data-listo]')) return listo();
      if (t('[data-otro]')) return otro();
      if (t('[data-quitar]')) { soltar(f.elementos.splice(f.elementos.indexOf(e), 1)[0]); desligar(e); return capa.cerrar(); }
      if (!t('[data-foto]') || e.usuario) return;
      const suyo = e;
      let b;
      try { b = await fotoEditada('elemento', { quitar: !!e.foto_url }); } catch (z) { return aviso(mensaje(z)); }
      if (!b || !vivo || suyo !== e) return;
      soltar(e); desligar(e);
      e.blob = b === 'quitar' ? null : b;
      e.foto_url = b === 'quitar' ? null : URL.createObjectURL(b);
      verFoto();
    });
  }
  async function guardar(b) {
    const err = raiz.querySelector('.tl-error'), rotulo = b.textContent;
    const mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    const els = f.elementos.filter((e) => e.usuario || e.id || e.foto_url || limpio(e.nombre));
    if (!soloAnadir && limpio(f.titulo).length < 2) return mal('Ponle un título.');
    if (els.some((e) => !e.usuario && !e.foto_url && !limpio(e.nombre))) return mal('Hay un elemento sin foto ni nombre.');
    if (els.length < (soloAnadir ? 1 : 2)) return mal(soloAnadir ? 'Añade al menos un elemento.' : 'Pon al menos dos elementos.');
    if (!soloAnadir && f.niveles.some((n) => !limpio(n.nombre))) return mal('Hay una tier sin nombre.');
    const cierra = f.cierra ? new Date(f.cierra) : null;
    if (!soloAnadir && f.ver_otros === 'cierre' && !cierra) return mal('Para que se vea al cerrar, pon una fecha de cierre.');
    if (!soloAnadir && !id && cierra && cierra <= Date.now()) return mal('La fecha de cierre ya ha pasado.');
    const todos = vis === 'grupo', otros = personas().filter((u) => f.gente.has(u) && u !== creador());
    if (!soloAnadir && !todos && !otros.length) return mal('Elige al menos a otra persona.');
    if (orig && !soloAnadir && tocada && !(await confirmarAnterior({ tipo: orig.visibilidad, personas: [...orig.miembros, creador()] }, { tipo: vis, personas: [creador(), ...otros] }))) return;
    const quitar = soloAnadir ? [] : (orig?.elementos ?? []).filter((e) => !els.some((x) => x.id === e.id)).map((e) => e.id);
    const sinTier = soloAnadir ? [] : (orig?.niveles ?? []).filter((n) => !f.niveles.some((x) => x.id === n.id)).map((n) => n.id);
    ocupado = b.disabled = true; err.hidden = true;
    try {
      const votos = quitar.length ? await datos.votosDe(id, quitar) : 0;
      if ((orig?.enviados.length || orig?.votos.length || votos) && (quitar.length || sinTier.length)
        && !(await confirmar('Cambian las versiones ya hechas', `${quitar.length ? `${quitar.length === 1 ? 'El elemento que has quitado desaparece' : `Los ${quitar.length} elementos que has quitado desaparecen`} de todas${votos ? ` y se ${votos === 1 ? 'pierde 1 voto' : `pierden ${votos} votos`}` : ''}. ` : ''}${sinTier.length ? 'Lo que estaba en las tiers quitadas pasa a «sin colocar».' : ''}`, 'Guardar'))) return;
      const suben = els.filter((e) => e.blob);
      for (const [i, e] of suben.entries()) {
        b.textContent = `Subiendo fotos: ${i + 1} de ${suben.length}`;
        const url = await (e.subida?.() ?? subir(e.blob));
        soltar(e);
        e.blob = null; e.foto_url = url;
      }
      b.textContent = 'Guardando\u2026';
      const elementos = els.map((e) => ({ ...(e.id ? { id: e.id } : { clave: e.clave ??= datos.clave() }), nombre: e.usuario ? datos.nombreEl(e).slice(0, 40) : limpio(e.nombre), foto_url: e.foto_url ?? null, usuario: e.usuario ?? null }));
      const hechos = () => els.forEach((e) => e.borrador && quitarBorrador(e.borrador));
      if (soloAnadir) {
        await datos.anadir(id, elementos); hechos();
        aviso(elementos.length === 1 ? 'Elemento añadido' : 'Elementos añadidos');
        return volver(`#/tierlists/${id}`);
      }
      const r = await datos.guardar({ ...(id && { id }), titulo: limpio(f.titulo), descripcion: f.descripcion.trim(), abierta: f.abierta, cierra_en: cierra?.toISOString() ?? null, ver_otros: f.ver_otros, visibilidad: todos ? 'grupo' : 'personas', miembros: todos ? [] : otros,
        niveles: f.niveles.map((n) => ({ ...(n.id && { id: n.id }), nombre: limpio(n.nombre), color: n.color, descripcion: limpio(n.descripcion ?? '') })), elementos, quitar });
      hechos();
      if (!quitar.length) aviso(id ? 'Cambios guardados' : 'Plantilla creada');
      else aviso(`Cambios guardados. ${quitar.length === 1 ? 'Has quitado 1 elemento' : `Has quitado ${quitar.length} elementos`}`, { boton: quitar.length === 1 ? 'Recuperarlo' : 'Recuperarlos', alPulsar: () => datos.deshacerBorrado(id, quitar).then(() => aviso('Recuperado'), (y) => aviso(mensaje(y))) });
      if (id) volver(`#/tierlists/${id}`); else reemplazar(`#/tierlists/${r}`);
    } catch (x) { mal(mensaje(x)); } finally { ocupado = b.disabled = false; b.textContent = rotulo; }
  }
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver(id ? `#/tierlists/${id}` : '#/tierlists');
    if (ocupado || !listo || (!soloAnadir && quien.pulsar(e))) return;
    const b = t('button');
    if (!b) return;
    leer();
    const x = b.dataset;
    if ('nuevo' in x) return caben() && editarElemento();
    if ('editar' in x) return editarElemento(+x.editar);
    if ('rapido' in x) return modoRapido(b);
    if ('tiermaker' in x) return deTierMaker(b);
    if ('usuarios' in x) return elegirUsuarios();
    if ('tierEditar' in x) return editarTier(f.niveles[+x.tierEditar]);
    if ('quitarTier' in x) { f.niveles.splice(+x.quitarTier, 1); return dibujar(); }
    if ('tierNueva' in x) {
      f.niveles.push({ nombre: '', color: COLORES.find((c) => !f.niveles.some((n) => n.color.toUpperCase() === c)) ?? COLORES[0], descripcion: '' });
      dibujar();
      return editarTier(f.niveles.at(-1));
    }
    if ('sinCierre' in x) { f.cierra = ''; return dibujar(); }
    if ('ver' in x) { f.ver_otros = x.ver; return dibujar(); }
    if ('abierta' in x) { f.abierta = !f.abierta; return b.setAttribute('aria-checked', String(f.abierta)); }
    if ('guardar' in x) return guardar(b);
    if ('borrar' in x && await confirmar('¿Borrar la plantilla?', `«${orig.titulo}» se borrará para todos, con las versiones y los comentarios. No se puede recuperar.`, 'Borrar')) {
      ocupado = true;
      try { await datos.borrar(id); aviso('Plantilla borrada'); irAPestana('#/tierlists', '#/tierlists'); } catch (z) { aviso(mensaje(z)); } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  contar();
  // Se edita sobre lo ultimo del servidor, no sobre la copia guardada.
  if (id) datos.refrescarDetalle(id).then(() => { if (!vivo) return; cargar(); if (listo) dibujar(); else if (!datos.detalle(id)) reemplazar('#/tierlists'); }, (x) => aviso(mensaje(x)));
  return () => { vivo = false; orden?.fin(); raiz.removeEventListener('click', pulsar); f.elementos.forEach(soltar); };
}
