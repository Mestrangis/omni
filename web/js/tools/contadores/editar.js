// Crear o editar un marcador, con la franja de vista previa siempre a la vista.
import { html, crear, crudo, escapar } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { confirmar, aviso, diaCorto, abrirCapa } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import * as gente from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { NOMBRES, DESPUES, TODOS_AHORA, confirmarAnterior } from '../../core/quien.js';
import * as datos from './datos.js';
import { FONDOS, TINTAS, LETRAS, TIPOS, fuente, medidas, ajustar, automatica } from './estilo.js';
import { franja, fondo, acentos, ponerNumero } from './franja.js';
import { TEMAS, temaDe } from './temas.js';
import { escena, escenario, golpear, latir, medir, quieto, CON_DETALLES } from './escenas.js';
import * as tutorial from '../../core/tutorial.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';

// Fecha para <input type="datetime-local">, en hora local.
const aCampo = (f) => { const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const soloDia = (f) => aCampo(f).slice(0, 10);
const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const PERIODOS = [['noche', 'Por noches', 'Cada noche gana alguien; el horario lo eliges tú'],
  ['dia', 'Por días', 'De medianoche a medianoche'], ['ninguno', 'Sin periodos', 'Solo el total de siempre']];
// Horas que hay para anotar lo olvidado al cerrarse cada noche (o dia).
const MARGENES = [0, 1, 3, 5, 12, 24, 48], MARGEN_MAX = 720;
const CON_QUIEN = ['privado', 'grupo', 'personas'];

// #RRGGBB <-> tono (0-360), viveza y brillo (0-100).
function hsvDe(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), d = M - Math.min(r, g, b);
  const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: M ? (d / M) * 100 : 0, v: M * 100 };
}
function hexDe({ h, s, v }) {
  const c = (n) => { const k = (n + h / 60) % 6; return Math.round((v / 100 - (v / 100) * (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); };
  return `#${c(5)}${c(3)}${c(1)}`.toUpperCase();
}

export function montar(raiz, id) {
  const el = crear(html`<div class="cnt cnt-edi"></div>`);
  raiz.append(el);
  let baja = null, local = null, ojo = null, vivo = true;

  function empezar() {
    const de = id ? datos.uno(id) : null;
    if (id && !de) return false;
    if (de && !datos.gestiona(de)) { reemplazar(`#/contadores/${id}`); return true; }
    formulario(de);
    if (!de) tutorial.primeraVez('contadores-crear');
    return true;
  }
  (async () => {
    await datos.cargarCache();
    if (!vivo || empezar()) return;
    try { await datos.refrescar(); } catch (e) { aviso(mensaje(e)); }
    if (vivo && !empezar()) reemplazar('#/contadores');
  })();

  function formulario(de) {
    const manana = new Date(Date.now() + 7 * 864e5); manana.setMinutes(0, 0, 0);
    const s = de ? { ...de } : {
      id: crypto.randomUUID(), creador: miId(), titulo: '', tipo: 'contador', sujeto_usuario: null, sujeto_texto: null,
      valor_inicial: 0, desde: null, hasta: null, imagen_url: null, color_fondo: FONDOS[0][1], color_numero: TINTAS[0][1],
      tipografia: 'cartel', visibilidad: 'grupo', grupo_permiso: 'sumar', record_segundos: null, valor: 0, mostrar_desde: true,
      abierta: true, periodo: 'noche', periodo_inicio: 1080, periodo_fin: 480,
      tema: null, tema_letra: true, tema_suma: true, tema_quieto: false,
      color_auto: true, margen_horas: 24, foto_siempre: false, tema_intensidad: 50, tema_detalles: true,
    };
    const tono = {}; // color_fondo y color_numero: { h, s, v } mientras esta abierto su selector
    let aMano = !MARGENES.includes(s.margen_horas);
    s.participantes = de ? datos.participantesDe(de.id).map((p) => p.usuario_id) : [miId()];
    s.desde ??= new Date().toISOString();
    s.hasta ??= manana.toISOString();
    const gentes = de ? datos.miembrosDe(de.id).map(({ usuario_id, permiso }) => ({ usuario_id, permiso })) : [];
    let blob = null, ocupado = false;
    const personas = (dentro) => gente.gente().filter((p) => p.activo || dentro.includes(p.id)).map((p) => p.id);
    // Participantes de una competicion.
    const compiten = new Set(s.participantes), antesCompetian = new Set(de ? s.participantes : []);
    const selCompiten = selector({ personas: () => personas(s.participantes), si: compiten, cambia: () => {
      s.participantes = [...compiten];
      for (const u of compiten) if (!antesCompetian.has(u)) ven.add(u); // para competir hay que verla
      ponerGentes(); poner('participantes', 'compartir');
    } });
    // Personas con las que se comparte: quien entra puede sumar, y a quien ya estaba se le respeta el permiso.
    const ven = new Set([s.creador, ...gentes.map((u) => u.usuario_id)]);
    const ponerGentes = () => {
      const antes = new Map(gentes.map((u) => [u.usuario_id, u]));
      gentes.splice(0, gentes.length, ...[...ven].filter((u) => u !== s.creador).map((u) => antes.get(u) ?? { usuario_id: u, permiso: 'sumar' }));
    };
    const selVen = selector({ todos: TODOS_AHORA, personas: () => personas([...ven]), si: ven, fijo: (u) => u === s.creador,
      motivo: (u) => (u === miId() ? 'El marcador es tuyo: lo ves siempre.' : 'Quien creó el marcador lo ve siempre.'),
      cambia: () => {
        ponerGentes();
        // A quien ya competia se le deja en la clasificacion, con lo suyo; al resto se le quita de los participantes.
        if (s.tipo === 'competicion' && s.visibilidad === 'personas') { for (const u of compiten) if (!ven.has(u) && !antesCompetian.has(u)) compiten.delete(u); s.participantes = [...compiten]; poner('participantes'); }
        poner('compartir');
      } });

    const radio = (grupo, v, si, clase, cuerpo, extra = '') => html`<button type="button" role="radio" aria-checked="${String(si)}" class="${clase}" data-k="${grupo}" data-v="${v}" ${extra}>${cuerpo}</button>`;
    const aria = (n) => html`aria-label="${n}"`;
    const permiso = (u, p, txt, ic) => html`<button type="button" data-permiso="${p}" data-u="${u.usuario_id}" aria-pressed="${String(u.permiso === p)}">${icono(ic, 14)}${txt}</button>`;

    const dos = (k, v, si, n) => html`<button type="button" data-dos="${k}" data-v="${v}" aria-pressed="${String(si)}">${n}</button>`;
    // Paleta y, al final, el color a medida: tono, intensidad y brillo, o el codigo.
    const paleta = (k, lista) => { const libre = !lista.some(([, h]) => h === s[k]), auto = k === 'color_numero' && s.color_auto;
      return html`${lista.map(([n, h]) => radio(k, h, !auto && s[k] === h, '', '', html`${aria(n)} style="background:${h}"`))}<button type="button" class="libre" data-libre="${k}" aria-expanded="${String(!!tono[k])}" aria-label="Otro color" ${!auto && libre && html`aria-current="true" style="--c:${s[k]}"`}>${icono('mas', 16)}</button>`; };
    const mandos = (k) => { const t = tono[k]; if (!t) return '';
      const barra = (p, n, max, v) => html`<label><span>${n}</span><input type="range" min="0" max="${max}" value="${Math.round(v)}" data-tono="${k}" data-que="${p}" aria-label="${n}"></label>`;
      return html`<div class="cnt-tono" style="--h:${Math.round(t.h)};--puro:${hexDe({ h: t.h, s: 100, v: 100 })};--c:${hexDe(t)}">${barra('h', 'Tono', 360, t.h)}${barra('s', 'Viveza', 100, t.s)}${barra('v', 'Brillo', 100, t.v)}
        <label class="cod"><span>Código</span><i></i><input type="text" maxlength="7" spellcheck="false" autocapitalize="characters" value="${hexDe(t)}" data-codigo="${k}" aria-label="Código del color"></label></div>`; };
    const partes = {
      temas: () => [['', null], ...Object.entries(TEMAS)].map(([k, t]) => radio('tema', k, (s.tema ?? '') === k, '', html`${t && escena({ ...s, tema: k }, 'muestra', { foto: !!s.imagen_url })}
        <span class="cnt-sombra"></span><b style="${t ? `font-family:${t.letra.css};font-weight:${t.letra.peso};color:${t.numero}` : `font-family:${LETRAS[s.tipografia].css};font-weight:${LETRAS[s.tipografia].peso};color:${s.color_numero}`}">7</b>
        <small>${t?.nombre ?? 'Sin tema'}</small><span class="marca2">${icono('hecho', 13)}</span>`, html`style="${crudo(escapar(`background-color:${t?.fondo ?? s.color_fondo};${s.imagen_url ? `background-image:url("${gente.miniatura(s.imagen_url, 400)}")` : ''}`))}"`)),
      opciones: () => { const t = temaDe(s); return t && html`<button type="button" class="cnt-entera" data-entera>${icono('ver', 18)}Ver a pantalla completa</button>
        <div class="cnt-fila"><span>Tipografía</span><div class="cnt-permiso">${dos('tema_letra', 1, s.tema_letra, 'Del tema')}${dos('tema_letra', '', !s.tema_letra, LETRAS[s.tipografia].nombre)}</div></div>
        <div class="cnt-fila" style="--acento:${t.acento}"><span>Animación al sumar</span><button type="button" role="switch" aria-checked="${String(s.tema_suma)}" aria-label="Animación al sumar" data-dos="tema_suma" data-v="${s.tema_suma ? '' : 1}"></button></div>
        <div class="cnt-fila"><span>Movimiento en la lista</span><div class="cnt-permiso">${dos('tema_quieto', '', !s.tema_quieto, 'Sutil')}${dos('tema_quieto', 1, s.tema_quieto, 'Quieto')}</div></div>
        ${CON_DETALLES.includes(s.tema) && html`<div class="cnt-fila" style="--acento:${t.acento}"><span>Detalles<small>${{ cubatas: 'Los hielos', futbol: 'La portería', gilipolleces: 'Los bocadillos' }[s.tema]}</small></span><button type="button" role="switch" aria-checked="${String(s.tema_detalles)}" aria-label="Detalles" data-dos="tema_detalles" data-v="${s.tema_detalles ? '' : 1}"></button></div>`}
        <label class="cnt-fuerza" style="--acento:${t.acento}"><span>Intensidad<output>${s.tema_intensidad}</output></span><input type="range" min="0" max="100" step="5" value="${s.tema_intensidad}" data-campo="tema_intensidad"></label>`; },
      tipo: () => Object.entries(TIPOS).map(([k, n]) => radio('tipo', k, s.tipo === k, '', html`${icono(k, 18)}${n}`, de ? html`disabled` : '')),
      sujeto: () => gente.gente().map((p) => html`<button type="button" data-sujeto="${p.id}" aria-pressed="${String(s.sujeto_usuario === p.id)}">${gente.avatar(p.id, 48, true)}<span>${p.id === miId() ? 'Tú' : p.nombre}</span></button>`),
      fecha: () => s.tipo === 'competicion'
        ? html`<span class="cnt-lab g">Participantes</span><div class="cnt-selector" data-p="participantes">${partes.participantes()}</div>
          <p class="cnt-ayuda">Cada uno solo puede sumarse a sí mismo. Tú, como creador, puedes corregir cualquier cuenta.</p>
          <button type="button" class="cnt-op baja" role="switch" aria-checked="${String(s.abierta)}" data-abierta><span class="punto"></span><span><b>Cualquiera puede unirse</b>Sale un botón «Unirme» a quien la ve</span></button>
          <span class="cnt-lab g">Periodos</span><div role="radiogroup" aria-label="Periodos">${PERIODOS.map(([k, n, t]) => radio('periodo', k, s.periodo === k, 'cnt-op baja', html`<span class="punto"></span><span><b>${n}</b>${t}</span>`))}</div>
          ${s.periodo === 'noche' && html`<div class="cnt-horas"><label><span class="cnt-lab">Empieza</span><input type="time" step="300" data-campo="periodo_inicio" value="${aHora(s.periodo_inicio)}"></label>
            <label><span class="cnt-lab">Termina</span><input type="time" step="300" data-campo="periodo_fin" value="${aHora(s.periodo_fin)}"></label></div>
            <p class="cnt-ayuda">Si termina antes de la hora de empezar, acaba al día siguiente. Lo que se sume fuera de este horario cuenta solo en el histórico.</p>`}
          ${s.periodo !== 'ninguno' && html`<span class="cnt-lab g">Margen para lo olvidado</span><div class="cnt-chips" role="radiogroup" aria-label="Margen">${MARGENES.map((h) => html`<button type="button" role="radio" data-margen="${h}" aria-checked="${String(!aMano && s.margen_horas === h)}">${h ? `${h} h` : 'Sin margen'}</button>`)}<button type="button" role="radio" data-margen="" aria-checked="${String(aMano)}">Otro</button></div>
            ${aMano && html`<label class="cnt-ayuda" for="e-mar">Horas</label><input id="e-mar" type="number" inputmode="numeric" min="0" max="${MARGEN_MAX}" step="1" data-campo="margen_horas" value="${s.margen_horas}">`}
            <p class="cnt-ayuda">Cuando se cierra ${s.periodo === 'dia' ? 'el día' : 'la noche'}, ese tiempo queda para anotar lo que se olvidó. Hasta entonces, el ganador es provisional.</p>`}${partes.foto()}`
        : s.tipo === 'contador'
        ? html`<label class="cnt-lab g" for="e-ini">Empieza en</label><input id="e-ini" type="number" inputmode="numeric" min="0" max="9999999" step="1" data-campo="valor_inicial" value="${s.valor_inicial}">
          <label class="cnt-lab g" for="e-des">Cuenta desde</label><input id="e-des" type="date" required max="${soloDia(Date.now())}" data-campo="desde" value="${soloDia(s.desde)}">
          <p class="cnt-ayuda">Si viene de antes, pon cuándo empezó: la media por semana se calcula desde ese día.</p>
          <button type="button" class="cnt-op baja" role="switch" aria-checked="${String(s.mostrar_desde)}" data-verfecha><span class="punto"></span><span><b>Mostrar la fecha</b>Sale como «Desde el ${diaCorto(s.desde)}»</span></button>${partes.foto()}`
        : s.tipo === 'tiempo'
          ? html`<label class="cnt-lab g" for="e-des">Cuenta desde</label><input id="e-des" type="datetime-local" data-campo="desde" value="${aCampo(s.desde)}">`
          : html`<label class="cnt-lab g" for="e-has">Hasta</label><input id="e-has" type="datetime-local" data-campo="hasta" value="${aCampo(s.hasta)}">`,
      foto: () => html`<button type="button" class="cnt-op baja" role="switch" aria-checked="${String(!!s.foto_siempre)}" data-fotosiempre><span class="punto"></span><span><b>Foto siempre</b>El gesto corto también abre la cámara. Cada uno puede quitárselo</span></button>`,
      participantes: () => selCompiten.pintar(),
      imagen: () => html`<button type="button" class="cnt-subir" data-imagen style="width:calc(100% - 40px);${s.imagen_url ? `background-image:url("${gente.miniatura(s.imagen_url, 800)}")` : ''}">${!s.imagen_url && html`${icono('galeria', 18)}Subir imagen o captura`}</button>
        ${s.imagen_url && html`<button type="button" class="cnt-quitar" data-sinimagen>${icono('cerrar', 14)}Quitar imagen</button>`}`,
      fondos: () => paleta('color_fondo', FONDOS),
      fondoLibre: () => mandos('color_fondo'),
      tintas: () => paleta('color_numero', TINTAS),
      auto: () => html`<button type="button" class="cnt-op baja" role="switch" aria-checked="${String(!!s.color_auto)}" data-auto><span class="punto"></span><span><b>Automático</b>Claro u oscuro, el que mejor se lea sobre el fondo</span></button>`,
      tintaLibre: () => mandos('color_numero'),
      letras: () => Object.entries(LETRAS).map(([k, l]) => radio('tipografia', k, s.tipografia === k, 'cnt-op', html`<span class="marca1">${icono('hecho', 18)}</span><span><b>${l.nombre}</b>${l.cara} · ${l.tono}</span><span style="font-family:${l.css};font-weight:${l.peso}">47</span>`)),
      compartir: () => html`${CON_QUIEN.filter((k) => k !== 'privado' || s.tipo !== 'competicion').map((k) => radio('visibilidad', k, s.visibilidad === k, 'cnt-op baja', html`<span class="punto"></span><span><b>${NOMBRES[k]}</b>${DESPUES[k]}</span>`))}
        ${s.visibilidad === 'grupo' && s.tipo !== 'competicion' && html`<div class="cnt-persona"><span>El grupo puede</span><div class="cnt-permiso">${permiso({ usuario_id: '', permiso: s.grupo_permiso }, 'ver', 'Ver', 'ver')}${permiso({ usuario_id: '', permiso: s.grupo_permiso }, 'sumar', 'Sumar', 'mas')}</div></div>`}
        ${s.visibilidad === 'personas' && html`<div class="cnt-selector">${selVen.pintar()}</div>${de && html`<p class="cnt-ayuda">Si quitas a alguien, deja de verlo, pero lo que ha sumado se queda.</p>`}${gentes.length > 0 && s.tipo !== 'competicion' && html`<p class="cnt-ayuda">Qué puede hacer cada uno:</p>`}${(s.tipo === 'competicion' ? [] : gentes).map((u) => html`<div class="cnt-persona">${gente.avatar(u.usuario_id, 36, true)}<span>${gente.nombreDe(u.usuario_id)}</span><div class="cnt-permiso">${permiso(u, 'ver', 'Ver', 'ver')}${permiso(u, 'sumar', 'Sumar', 'mas')}</div></div>`)}`}`,
    };
    el.innerHTML = String(html`
      <header class="cnt-edi-cab"><button type="button" data-cancelar>Cancelar</button><h1 class="cnt-ancho">${de ? 'Editar marcador' : 'Nuevo marcador'}</h1><button type="button" data-guardar>Guardar</button></header>
      <div class="cnt-previa"><span class="cnt-lab">Vista previa</span><div data-previa></div></div>
      <span class="cnt-lab g">Tipo</span><div class="cnt-tipos" role="radiogroup" aria-label="Tipo de marcador" data-p="tipo"></div>
      <label class="cnt-lab g" for="e-tit">Título</label><input id="e-tit" data-campo="titulo" maxlength="80" value="${s.titulo}" placeholder="Ponle un nombre" autocomplete="off">
      <div data-nocomp style="display:contents"><span class="cnt-lab g">Sujeto</span><div class="cnt-caras" data-p="sujeto"></div>
      <label class="cnt-ayuda" for="e-lib">O un nombre libre (alguien de fuera, un sitio, una cosa)</label>
      <input id="e-lib" data-campo="sujeto_texto" maxlength="60" value="${s.sujeto_texto}" placeholder="Ej. el bar de abajo" autocomplete="off"></div>
      <div data-p="fecha" style="display:contents"></div>
      <span class="cnt-lab g">Tema</span><div class="cnt-temas" role="radiogroup" aria-label="Tema" data-p="temas"></div><div data-p="opciones" style="display:contents"></div>
      <span class="cnt-lab g">Fondo</span><div data-p="imagen" style="display:contents"></div>
      <p class="cnt-ayuda" data-contema>Con imagen, el tema se mueve por encima de ella. Sin imagen, se ve el fondo del tema.</p>
      <div data-sintema style="display:contents"><p class="cnt-ayuda">Sin imagen, la franja usa este color. Con imagen, tiñe el velado.</p>
      <div class="cnt-colores" role="radiogroup" aria-label="Color de fondo" data-p="fondos"></div><div data-p="fondoLibre"></div>
      <span class="cnt-lab g">Color del texto</span><div data-p="auto"></div><div class="cnt-colores" role="radiogroup" aria-label="Color del texto" data-p="tintas"></div><div data-p="tintaLibre"></div></div>
      <span class="cnt-lab g">Tipografía</span><p class="cnt-ayuda" data-conletra>El número usa la letra del tema; esta es la del título.</p><div role="radiogroup" aria-label="Tipografía" data-p="letras"></div>
      <span class="cnt-lab g">Quién lo ve</span><div role="radiogroup" aria-label="Quién lo ve" data-p="compartir"></div>
      ${de && html`<button type="button" class="cnt-elim" style="margin-top:32px" data-archivar>${de.archivado ? 'Sacar del archivo' : 'Archivar marcador'}</button>
        <button type="button" class="cnt-elim peligro" data-eliminar>Eliminar marcador</button>`}
      <p class="error" role="alert" hidden></p>
      <button type="button" class="cnt-guardar cnt-ancho" data-guardar>Guardar marcador</button>`);
    const $ = (q) => el.querySelector(q);
    const poner = (...ks) => {
      for (const k of ks) { const caja = $(`[data-p=${k}]`); if (caja) caja.innerHTML = String(html`${partes[k]()}`); }
      // Una competicion no tiene sujeto.
      el.querySelectorAll('[data-nocomp]').forEach((x) => { x.style.display = s.tipo === 'competicion' ? 'none' : 'contents'; });
      // El tema trae sus colores: los de siempre solo se eligen sin tema.
      const t = !!temaDe(s);
      $('[data-sintema]').style.display = t ? 'none' : 'contents';
      $('[data-contema]').hidden = !t;
      $('[data-conletra]').hidden = !t || !s.tema_letra;
    };
    const comoQueda = () => ({ ...s, valor: de ? de.valor + s.valor_inicial - de.valor_inicial : s.valor_inicial });
    function previa() {
      if (s.color_auto) s.color_numero = automatica(s); // se guarda ya resuelto: asi lo ven igual los widgets
      const c = comoQueda();
      const caja = $('[data-previa]');
      caja.innerHTML = String(franja(c, { personas: gentes.length }));
      ponerNumero(caja.firstElementChild, c, true);
      caja.firstElementChild.classList.toggle('viva', !quieto.matches);
    }
    // Prueba del tema a pantalla completa: al tocar, la animacion de sumar.
    function entera() {
      const c = comoQueda(), a = acentos(c), f = fuente(c), v = crear(html`<div class="cnt cnt-prueba" role="dialog" aria-modal="true" aria-label="Vista previa del tema"><div class="cnt-escenario"><section class="cnt-hero${a.clase}" style="${a.estilo}">
        <header><span></span><button type="button" class="cnt-b44" data-cerrar aria-label="Cerrar">${icono('cerrar', 20)}</button></header>
        <div class="cnt-heroe"><h1 style="${f.titulo}font-size:${LETRAS[c.tipografia].granTitulo}px">${c.titulo || 'Título del marcador'}</h1><div class="cnt-num" style="${f.numero}"><span data-num>7</span></div></div>
        <div class="cnt-mandos"><button type="button" class="suma" data-prueba aria-label="Probar la animación de sumar">+1</button></div></section></div></div>`);
      const marco = v.firstElementChild, tema = escenario(marco), num = v.querySelector('[data-num]');
      let n = 7;
      const poner = () => { num.textContent = n; medir(marco, { ...c, tipo: 'contador' }, n); ajustar(num, medidas(c).gran, marco.clientWidth - 40); };
      const capa = abrirCapa(v, () => tema.parar());
      tema.poner(c, fondo(c, 1600, 'detalle'));
      poner();
      v.querySelector('[data-cerrar]').onclick = () => capa.cerrar();
      v.querySelector('[data-prueba]').onclick = () => { n++; poner(); if (s.tema_suma) { tema.sumar(c); latir(v.querySelector('.cnt-num'), c); } };
    }
    if (s.color_auto) s.color_numero = automatica(s);
    poner(...Object.keys(partes));
    previa();
    const $temas = $('[data-p=temas]');
    ojo = new IntersectionObserver(([e]) => $temas.classList.toggle('viva', e.isIntersecting && !quieto.matches));
    ojo.observe($temas);
    baja = gente.alCambiar(() => poner('sujeto'));
    document.fonts?.ready.then(() => vivo && previa());

    // Un color elegido con el selector: cambia la vista previa sin repintar los mandos que se estan moviendo.
    function pintarTono(k) {
      const caja = $(`[data-p=${k === 'color_fondo' ? 'fondoLibre' : 'tintaLibre'}] .cnt-tono`), t = tono[k];
      s[k] = hexDe(t);
      caja.style.setProperty('--h', Math.round(t.h)); caja.style.setProperty('--puro', hexDe({ h: t.h, s: 100, v: 100 })); caja.style.setProperty('--c', s[k]);
      caja.querySelectorAll('input').forEach((i) => { if (i === document.activeElement) return; i.value = i.dataset.codigo ? s[k] : Math.round(t[i.dataset.que]); });
      if (k === 'color_numero' && s.color_auto) { s.color_auto = false; poner('auto'); }
      previa();
      poner(k === 'color_fondo' ? 'fondos' : 'tintas');
    }
    let cuadro = 0; // al mover la intensidad, una vista previa por cuadro como mucho
    el.addEventListener('change', (e) => { if (e.target.dataset.campo === 'tema_intensidad' || e.target.dataset.tono || e.target.dataset.codigo) poner('temas'); });
    el.addEventListener('input', (e) => {
      const { tono: dt, que, codigo } = e.target.dataset;
      if (dt) { tono[dt][que] = +e.target.value; return pintarTono(dt); }
      if (codigo) { const h = /^#?([0-9a-f]{6})$/i.exec(e.target.value.trim()); if (h) { tono[codigo] = hsvDe(`#${h[1].toUpperCase()}`); pintarTono(codigo); } return; }
      const k = e.target.dataset.campo;
      if (!k) return;
      const v = e.target.value;
      if (k === 'tema_intensidad') { s[k] = +v; e.target.previousElementSibling.lastElementChild.textContent = v; cancelAnimationFrame(cuadro); cuadro = requestAnimationFrame(previa); return; }
      if (k === 'margen_horas') s[k] = Math.min(MARGEN_MAX, Math.max(0, Math.trunc(+v) || 0));
      else if (k === 'valor_inicial') s[k] = Math.min(9999999, Math.max(0, Math.trunc(+v) || 0));
      else if (k === 'periodo_inicio' || k === 'periodo_fin') { const [h, m] = v.split(':').map(Number); if (v) s[k] = h * 60 + m; }
      else if (k === 'desde' && s.tipo === 'contador') {
        // El dia en que se creo conserva su hora; los demas empiezan a medianoche.
        if (v) s[k] = v === soloDia(s.creado_en ?? Date.now()) ? new Date(s.creado_en ?? Date.now()).toISOString() : new Date(`${v}T00:00`).toISOString();
        el.querySelector('[data-verfecha] > span:last-child').lastChild.textContent = `Sale como «Desde el ${diaCorto(s.desde)}»`;
      } else if (k === 'desde' || k === 'hasta') { if (v) s[k] = new Date(v).toISOString(); } else s[k] = v;
      if (k === 'sujeto_texto' && v.trim() && s.sujeto_usuario) { s.sujeto_usuario = null; poner('sujeto'); }
      previa();
    });
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b || ocupado) return;
      if (selCompiten.pulsar(e) || selVen.pulsar(e)) return previa();
      const t = b.dataset;
      if ('cancelar' in t) return volver(de ? `#/contadores/${de.id}` : '#/contadores');
      if ('guardar' in t) return guardar();
      if (t.k) {
        s[t.k] = t.k === 'tema' ? t.v || null : t.v;
        if (t.k === 'color_numero' && s.color_auto) { s.color_auto = false; poner('auto'); }
        if (tono[t.k]) { tono[t.k] = hsvDe(s[t.k]); poner(t.k === 'color_fondo' ? 'fondoLibre' : 'tintaLibre'); }
        if (s.color_auto) s.color_numero = automatica(s);
        if (s.tipo === 'competicion' && s.visibilidad === 'privado') s.visibilidad = 'grupo';
        if (s.tipo === 'competicion' && t.k === 'visibilidad') { for (const u of compiten) if (de?.visibilidad !== 'personas' || !antesCompetian.has(u)) ven.add(u); ponerGentes(); } // los que compiten, ya marcados
        poner(...{ tema: ['temas', 'opciones'], tipo: ['tipo', 'fecha', 'compartir'], periodo: ['fecha'], color_fondo: ['fondos', 'temas'], color_numero: ['tintas', 'temas'], tipografia: ['letras', 'temas', 'opciones'], visibilidad: ['compartir'] }[t.k]);
        $(`[data-k="${t.k}"][data-v="${t.v}"]`).focus({ preventScroll: true });
      }
      if (t.sujeto) { s.sujeto_usuario = s.sujeto_usuario === t.sujeto ? null : t.sujeto; s.sujeto_texto = null; $('#e-lib').value = ''; poner('sujeto'); }
      if (t.permiso) { if (t.u) gentes.find((u) => u.usuario_id === t.u).permiso = t.permiso; else s.grupo_permiso = t.permiso; poner('compartir'); }
      if (t.libre) {
        tono[t.libre] = tono[t.libre] ? null : hsvDe(s[t.libre]);
        poner(...(t.libre === 'color_fondo' ? ['fondos', 'fondoLibre'] : ['tintas', 'tintaLibre']));
        $(`[data-libre=${t.libre}]`).focus({ preventScroll: true });
      }
      if ('auto' in t) { s.color_auto = !s.color_auto; if (s.color_auto) tono.color_numero = null; previa(); poner('auto', 'tintas', 'tintaLibre', 'temas'); }
      if ('margen' in t) { aMano = !t.margen; if (t.margen) s.margen_horas = +t.margen; poner('fecha'); $(aMano ? '#e-mar' : `[data-margen="${t.margen}"]`).focus({ preventScroll: true }); }
      if ('fotosiempre' in t) { s.foto_siempre = !s.foto_siempre; b.setAttribute('aria-checked', s.foto_siempre); }
      if ('abierta' in t) { s.abierta = !s.abierta; b.setAttribute('aria-checked', s.abierta); }
      if ('verfecha' in t) { s.mostrar_desde = !s.mostrar_desde; b.setAttribute('aria-checked', s.mostrar_desde); }
      if ('entera' in t) return entera();
      if (t.dos) { s[t.dos] = !!t.v; poner('opciones'); if (t.dos === 'tema_detalles') poner('temas'); }
      if ('sinimagen' in t) { s.imagen_url = blob = null; poner('imagen', 'temas'); }
      if ('imagen' in t) {
        let f;
        try { f = await fotoEditada('franja', { oscura: true }); } catch (x) { return aviso(mensaje(x)); }
        if (!f || !vivo) return;
        blob = f;
        if (local) URL.revokeObjectURL(local);
        s.imagen_url = local = URL.createObjectURL(blob);
        poner('imagen', 'temas');
      }
      if ('archivar' in t) {
        try { await datos.archivar(de.id, !de.archivado); reemplazar('#/contadores'); } catch (x) { aviso(mensaje(x)); }
        return;
      }
      if ('eliminar' in t) {
        if (!(await confirmar('Eliminar marcador', 'Se borra con toda su cronología y no se puede deshacer. Si solo quieres quitarlo de en medio, archívalo.', 'Eliminar para siempre', { oscura: true }))) return;
        try { await datos.eliminar(de.id); reemplazar('#/contadores'); } catch (x) { aviso(mensaje(x)); }
        return;
      }
      previa();
      // Al elegir un tema (o al volver a poner su animacion) se ve como suma.
      if (temaDe(s) && s.tema_suma && (t.k === 'tema' || (t.dos === 'tema_suma' && t.v))) { const sec = $('[data-previa]').firstElementChild; golpear(sec.querySelector('.cnt-capa'), s); latir(sec.querySelector('.cnt-num'), s); }
    });

    async function guardar() {
      const $err = $('.error');
      const error = (t) => { $err.textContent = t; $err.hidden = false; $err.scrollIntoView({ block: 'center' }); };
      $err.hidden = true;
      if (!s.titulo.trim()) { $('#e-tit').focus(); return error('Ponle un título.'); }
      if (s.tipo !== 'cuenta' && new Date(s.desde) > Date.now()) return error('«Cuenta desde» tiene que ser una fecha pasada.');
      if (s.visibilidad === 'personas' && !gentes.length) return error('Añade al menos a una persona o elige otra opción.');
      if (s.tipo === 'competicion' && !s.participantes.length && !s.abierta) return error('Elige al menos a una persona o deja que cualquiera se una.');
      if (s.tipo === 'competicion' && s.periodo === 'noche' && s.periodo_inicio === s.periodo_fin) return error('La noche tiene que empezar y terminar a horas distintas.');
      if (de && !(await confirmarAnterior({ tipo: de.visibilidad, personas: [de.creador, ...datos.miembrosDe(de.id).map((u) => u.usuario_id)] }, { tipo: s.visibilidad, personas: [...ven] }, { oscura: true }))) return;
      ocupado = true;
      el.querySelectorAll('[data-guardar]').forEach((b) => { b.disabled = true; });
      try {
        if (blob) { s.imagen_url = await subir(blob); blob = null; }
        const claves = ['id', 'titulo', 'tipo', 'sujeto_usuario', 'sujeto_texto', 'imagen_url', 'color_fondo', 'color_numero', 'tipografia', 'visibilidad', 'grupo_permiso', 'mostrar_desde', 'tema', 'tema_letra', 'tema_suma', 'tema_quieto', 'tema_intensidad', 'tema_detalles', 'color_auto'];
        const d = Object.fromEntries(claves.map((k) => [k, s[k] ?? null]));
        d.valor_inicial = s.tipo === 'contador' ? s.valor_inicial : 0;
        d.foto_siempre = (s.tipo === 'contador' || s.tipo === 'competicion') && !!s.foto_siempre;
        d.margen_horas = s.margen_horas;
        d.desde = s.tipo === 'cuenta' ? null : s.desde;
        d.hasta = s.tipo === 'cuenta' ? s.hasta : null;
        if (s.tipo === 'competicion') {
          Object.assign(d, { grupo_permiso: 'ver', sujeto_usuario: null, sujeto_texto: null, abierta: s.abierta, periodo: s.periodo,
            periodo_inicio: s.periodo_inicio, periodo_fin: s.periodo_fin, participantes: s.participantes,
            zona: de?.zona ?? Intl.DateTimeFormat().resolvedOptions().timeZone });
        }
        await datos.guardar(d, s.visibilidad === 'personas' ? gentes : []);
        volver(de ? `#/contadores/${de.id}` : '#/contadores');
      } catch (x) { error(mensaje(x)); }
      ocupado = false;
      el.querySelectorAll('[data-guardar]').forEach((b) => { b.disabled = false; });
    }
  }
  return () => { vivo = false; baja?.(); ojo?.disconnect(); if (local) URL.revokeObjectURL(local); };
}
