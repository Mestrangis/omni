// Inicio: escritorio de tarjetas, solo con lo de cada uno. Saludo, herramientas, "Te toca" (porras sin apostar o por resolver
// y competiciones en marcha), contadores fijados, la pista de hoy y sus cartas. Cada uno ordena y oculta las suyas.
import { html, pintar, crear, crudo } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { baldosa } from '../tools/baldosas.js';
import { vibrar, aviso, elegir, abrirCapa } from '../core/ui.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { enlaces } from '../core/enlaces.js';
import * as gente from '../core/gente.js';
import * as cache from '../core/cache.js';
import { hueco, enCalma } from '../core/lista.js';
import { cada } from '../core/vida.js';
import * as orden from '../core/orden.js';
import * as avisos from '../core/avisos.js';
import * as novedades from '../core/novedades.js';
import * as carga from '../core/carga.js';
import * as calma from '../core/calma.js';
import { presentar } from '../core/push.js';
import { reordenable } from '../core/arrastrar.js';
import { mensaje, miId } from '../core/nube.js';
import { pc } from '../core/pc.js';
import { esperar } from '../core/espera.js';

const POR_FILA = 4, FILAS = 5, HUECO = 20;
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const NOMBRES = {
  herramientas: ['Herramientas', 'Siempre a la vista'], toca: ['Te toca', 'Porras y competiciones pendientes'], contadores: ['Contadores fijados', 'Se fijan desde las opciones de cada contador'],
  pista: ['Pista de hoy', 'La del tablón de Cartas'], cartas: ['Tus cartas', 'Las que tienes y las casi encontradas'],
  encuestas: ['Encuestas', 'La que te falta por votar o cómo van'],
};
const CHINCHETA = crudo('<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14.5 2 22 9.500l-2.200 1-3.600 3.600.3 4.400L15 20 4 9l1.500-1.500 4.400.3 3.600-3.600zM8.600 14.200l1.400 1.400-5.500 5.500-1.400-1.400z"/></svg>');
const LAPIZ = crudo('<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path opacity=".35" d="M15.500 3.500l5 5L9 20H4v-5z"/><path d="M15.500 3.500l1.600-1.600a1.400 1.400 0 0 1 2 0l3 3a1.400 1.400 0 0 1 0 2L20.500 8.500zM4 15l5 5H4z"/></svg>');
const ASA = crudo('<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 7h16v2H4zm0 4h16v2H4zm0 4h16v2H4z"/></svg>');
const herramienta = (id) => HERRAMIENTAS.find((h) => h.id === id);

function queda(cierre) {
  const m = Math.max(1, Math.floor((new Date(cierre) - Date.now()) / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d ? `${d} d${h % 24 ? ` ${h % 24} h` : ''}` : h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}

const { modulos } = carga;
const guardado = Promise.all([cache.leer('inicio-pista'), modulos.then(([c, p, k, e]) => Promise.all([c.cargarCache(), p.cargarCache(), k.cargarCache(), e.cargarCache()]))]);
const encuestas = import('../tools/encuestas/inicio.js');
guardado.catch(() => {}); encuestas.catch(() => {});

export function montar(raiz) {
  let arrastre = null, vivo = true, todoToca = false, pista = null;
  let cnt = null, por = null, car = null, enc = null; // modulos de datos de Contadores, Porras y Cartas, y la tarjeta de Encuestas
  const bajas = [];

  pintar(raiz, html`<div class="pagina inicio"><header class="ini-cab"></header><div class="ini-rejilla">${orden.BLOQUES.map((k) => html`<div class="ini-hueco" data-b="${k}"></div>`)}</div>
    <button type="button" class="ini-editar" data-editar>${LAPIZ}Editar inicio</button></div>`);
  const $rejilla = raiz.querySelector('.ini-rejilla'), cabecera = hueco(raiz.querySelector('.ini-cab'));
  // Cada tarjeta se repinta solo si cambia lo suyo.
  const cajas = Object.fromEntries([...raiz.querySelectorAll('[data-b]')].map((el) => [el.dataset.b, { el, pon: hueco(el) }]));

  // En el PC, dos o tres columnas: cada bloque va a la que este mas corta, en el orden de cada uno, y las herramientas, arriba.
  function repartir() {
    if (arrastre?.activo) return;
    const n = !pc.matches ? 0 : innerWidth < 1200 ? 2 : 3, altos = Array(n).fill(0);
    const bloques = [...$rejilla.children].filter((el) => el.firstElementChild);
    $rejilla.style.setProperty('--n', n);
    if (n) bloques.sort((a, b) => (b.dataset.b === 'herramientas') - (a.dataset.b === 'herramientas'));
    for (const el of bloques) {
      if (!n) { el.style.gridArea = ''; continue; }
      const fijos = el.dataset.b === 'contadores' ? el.childElementCount : 0, w = el.dataset.b === 'herramientas' ? n : fijos > 4 ? 2 : 1;
      el.style.setProperty('--w', w);
      let c = 0, y = Infinity;
      for (let i = 0; i + w <= n; i++) { const t = Math.max(...altos.slice(i, i + w)); if (t < y) { y = t; c = i; } }
      el.style.gridColumn = `${c + 1} / span ${w}`;
      const alto = Math.ceil(el.getBoundingClientRect().height) + HUECO;
      el.style.gridRow = `${y + 1} / span ${alto}`;
      altos.fill(y + alto, c, c + w);
    }
  }
  const medir = new ResizeObserver(repartir);
  for (const k in cajas) medir.observe(cajas[k].el);

  // Lo que me toca a mi: las porras que veo y no he apostado, las mias sin resultado y las competiciones en marcha donde estoy.
  function pendientes() {
    const l = por?.todas() ?? [], cuando = (a, b) => new Date(a.cierre) - new Date(b.cierre);
    const numero = new Map([...l].sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en)).map((p, i) => [p.id, `Nº ${String(i + 1).padStart(3, '0')}`]));
    return [
      ...l.filter((p) => por.estado(p) === 'abierta' && !por.miApuesta(p.id)).sort(cuando).map((p) => html`<div class="ini-fila">${baldosa(herramienta('porras'), 28)}
        <a href="#/porras/${p.id}"><b>${p.pregunta}</b><small class="${new Date(p.cierre) - Date.now() < 864e5 ? 'rojo' : ''}">Cierra en ${queda(p.cierre)} · no has apostado</small></a><span class="oscuro" aria-hidden="true">Apostar</span></div>`),
      ...l.filter((p) => por.estado(p) === 'cerrada' && p.creador === miId()).sort(cuando).map((p) => html`<div class="ini-fila">${baldosa(herramienta('porras'), 28)}
        <a href="#/porras/${p.id}"><b>${numero.get(p.id)} · ${p.pregunta}</b><small>Es tuya: falta el resultado</small></a><span aria-hidden="true">Resolver</span></div>`),
      ...(cnt?.todos() ?? []).filter((c) => cnt.esCompeticion(c) && !c.archivado && cnt.participa(c) && cnt.vistaDe(c) === 'actual').map((c) => html`<div class="ini-fila">${baldosa(herramienta('contadores'), 28)}
        <a href="#/contadores/${c.id}"><b>${c.titulo}</b><small>${cnt.nombrePeriodo(c, true)} · llevas ${cnt.valorDe(c).toLocaleString('es-ES')}</small></a><button type="button" data-sumar="${c.id}" aria-label="Sumarte 1 en ${c.titulo}">+1</button></div>`),
    ];
  }
  const fijados = () => cnt?.fijadosEnInicio().map((id) => cnt.uno(id)).filter((c) => c && !c.archivado) ?? [];

  const DIBUJAR = {
    herramientas() {
      return html`<nav class="ini-lanzador" aria-label="Herramientas" style="--cols:${POR_FILA}">${orden.lista().map((h) => html`<a ${h.url ? html`href="${h.url}" target="_blank" rel="noopener noreferrer" data-enlace="${h.id}"` : html`href="#/${h.ruta}"`} data-herramienta>${baldosa(h, 62)}${novedades.hay(h.id) && html`<i class="ini-punto" role="img" aria-label="Hay algo nuevo"></i>`}<span>${h.nombre}</span></a>`)}</nav>`;
    },
    toca() {
      if (!por?.todas() || !cnt?.todos()) return html`<section style="grid-column:1/-1">${esperar('poco')}</section>`; // aun no se sabe
      const l = pendientes(), ver = todoToca ? l : l.slice(0, FILAS);
      if (!l.length) return html`<section class="ini-tarjeta ancha ini-nada"><span>${icono('hecho', 18)}</span><div><b>Nada pendiente</b><small>Tus porras y competiciones saldrán aquí.</small></div></section>`;
      return html`<section class="ini-tarjeta ancha ini-toca"><header><h2>Te toca</h2><span>${l.length}</span></header>${ver}
        ${l.length > ver.length && html`<button type="button" class="ini-mas" data-mas>Ver ${l.length - ver.length} más</button>`}</section>`;
    },
    contadores() {
      if (!cnt?.todos()) return '';
      const l = fijados();
      if (!l.length) return html`<section class="ini-fija">${CHINCHETA}<b>Fija un contador y súmale desde aquí</b><button type="button" data-elegir>Elegir</button></section>`;
      return html`${l.map(contador)}`;
    },
    pista() {
      if (!pista) return '';
      const l = pista.palabras, p = l[0] ?? '';
      return html`<a class="ini-tarjeta cuadra ini-pista" href="#/cartas/pistas"><span class="ini-rot">Pista de hoy</span>
        ${p ? html`<b class="${p.length > 9 ? 'largo' : ''}">${p}</b><small>De una carta que no tienes${l.length > 1 && ` · y ${l.length - 1} más`}</small>`
          : html`<small>${(car?.todo() ? car.todas() : pista.yaTienes) ? 'Ya tienes todas las cartas. Toca crear más' : pista.tachadas ? 'Las pistas de hoy ya están tachadas' : 'Ahora no hay pistas'}</small>`}</a>`;
    },
    cartas() {
      const e = car?.todo();
      if (!e) return '';
      const { tengo: n, total, casi } = car.cuenta(), vuelta = 2 * Math.PI * 34;
      return html`<section class="ini-tarjeta cuadra ini-cartas"><span class="ini-rot">Tus cartas · de ${total}</span>
        ${crudo(`<svg class="aro" viewBox="0 0 84 84" role="img" aria-label="${n} de ${total}"><circle cx="42" cy="42" r="34" fill="none" stroke="var(--c-line-2)" stroke-width="6"/>${n ? `<circle cx="42" cy="42" r="34" fill="none" stroke="var(--c-ink)" stroke-width="6" stroke-dasharray="${(vuelta * n / total).toFixed(1)} ${vuelta.toFixed(1)}" transform="rotate(-90 42 42)"/>` : ''}<text x="42" y="48" text-anchor="middle">${n}</text></svg>`)}
        ${casi ? html`<a href="#/cartas/casi">${casi === 1 ? '1 casi encontrada' : `${casi} casi encontradas`} ›</a>` : html`<a href="#/cartas/descubrir">Ir a Descubrir ›</a>`}</section>`;
    },
  };
  DIBUJAR.encuestas = () => enc?.tarjeta(baldosa(herramienta('encuestas'), 56)) ?? '';
  function contador(c) {
    const img = c.imagen_url ? gente.miniatura(c.imagen_url, gente.anchoPara(Math.min(innerWidth, 560) / 2)) : null;
    const suma = (c.tipo === 'contador' || c.tipo === 'competicion'), puede = suma && cnt.puedeSumar(c);
    let valor, unidad = '';
    if (suma) valor = cnt.valorDe(c).toLocaleString('es-ES');
    else {
      const d = Math.floor(Math.max(0, c.tipo === 'cuenta' ? new Date(c.hasta) - Date.now() : Date.now() - new Date(c.desde)) / 864e5);
      valor = d.toLocaleString('es-ES'); unidad = d === 1 ? 'día' : 'días';
    }
    return html`<article class="ini-tarjeta cuadra ini-cnt"><i style="${img ? `background-image:url("${img}")` : `background-color:${c.color_fondo ?? '#3A2A22'}`}"></i>
      <a href="#/contadores/${c.id}"><span class="ini-rot">${c.titulo}</span><b class="${valor.length > 5 ? 'largo' : ''}">${valor}${unidad && html`<small>${unidad}</small>`}</b></a>
      ${puede && html`<button type="button" data-sumar="${c.id}" aria-label="Sumar 1 a ${c.titulo}">+1</button>`}</article>`;
  }

  function dibujar() {
    if (!vivo) return;
    const yo = gente.yo(), hoy = new Date(), { orden: sitio, ocultos } = orden.bloques();
    cabecera(html`<div><span>${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES[hoy.getMonth()]}</span><h1>Hola${yo && `, ${yo.nombre}`}</h1></div>
      <a href="#/perfil" aria-label="Tu perfil">${gente.avatar(yo?.id, 44)}</a>`);
    if (!arrastre?.activo) {
      if ([...$rejilla.children].some((el, i) => el.dataset.b !== sitio[i])) $rejilla.append(...sitio.map((k) => cajas[k].el));
      cajas.herramientas.pon(DIBUJAR.herramientas());
    }
    for (const k of sitio) if (k !== 'herramientas') cajas[k].pon(ocultos.includes(k) ? '' : DIBUJAR[k]());
    repartir();
  }

  const guardar = (promesa) => { dibujar(); promesa.catch((e) => { aviso(mensaje(e)); dibujar(); }); };
  const mover = (l, desde, hasta) => { const n = [...l], [x] = n.splice(desde, 1); n.splice(hasta, 0, x); return n; };

  // Mostrar, ocultar y ordenar las tarjetas. Se aplica al momento y se guarda en su cuenta.
  function editar() {
    const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Editar inicio"><h2>Editar inicio</h2>
      <p>Arrastra para cambiar el orden y apaga lo que no quieras ver. Solo cambia el tuyo.</p><div data-filas></div>
      <button type="button" class="boton secundario" data-por-uso>Volver a ordenar por uso</button><button type="button" class="boton principal" data-listo>Listo</button></section></div>`);
    const $filas = el.querySelector('[data-filas]'), filas = hueco($filas);
    let coger = null;
    const ver = () => {
      const { orden: sitio, ocultos } = orden.bloques(), accesos = enlaces();
      filas(html`<div class="ini-orden">${sitio.map((k) => html`<div data-fila="${k}" class="${ocultos.includes(k) ? 'oculto' : ''}"><span class="asa" role="img" aria-label="Arrastra para mover ${NOMBRES[k][0]}">${ASA}</span>
        <span class="crece"><b>${NOMBRES[k][0]}</b><small>${NOMBRES[k][1]}</small></span>
        ${k !== 'herramientas' && html`<button type="button" class="interruptor" role="switch" aria-checked="${String(!ocultos.includes(k))}" aria-label="Mostrar ${NOMBRES[k][0]}" data-ver="${k}"></button>`}</div>`)}</div>
        ${accesos.length > 0 && html`<h3 class="etiqueta">Accesos directos</h3><div class="ini-orden">${accesos.map((h) => html`<div class="${ocultos.includes(h.id) ? 'oculto' : ''}">${baldosa(h, 28)}<span class="crece"><b>${h.nombre}</b></span>
        <button type="button" class="interruptor" role="switch" aria-checked="${String(!ocultos.includes(h.id))}" aria-label="Mostrar ${h.nombre}" data-ver="${h.id}"></button></div>`)}</div>`}`);
      el.querySelector('[data-por-uso]').hidden = !orden.aMano();
    };
    const poner = (nuevo) => { const p = orden.guardarBloques(nuevo); ver(); guardar(p); p.catch(ver); };
    const capa = abrirCapa(el, () => coger?.fin());
    ver();
    coger = reordenable($filas, '[data-fila]', (desde, hasta) => { const b = orden.bloques(); poner({ ...b, orden: mover(b.orden, desde, hasta) }); }, { asa: '.asa' });
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-listo]')) return capa.cerrar();
      if (e.target.closest('[data-por-uso]')) { const p = orden.ordenar(null); ver(); return guardar(p); }
      const k = e.target.closest('[data-ver]')?.dataset.ver;
      if (!k) return;
      const b = orden.bloques();
      poner({ ...b, ocultos: b.ocultos.includes(k) ? b.ocultos.filter((x) => x !== k) : [...b.ocultos, k] });
      el.querySelector(`[data-ver="${k}"]`).focus({ preventScroll: true });
    });
  }
  async function elegirContador() {
    const l = (cnt.todos() ?? []).filter((c) => !c.archivado);
    if (!l.length) { location.hash = '#/contadores/nuevo'; return; }
    const id = await elegir({ titulo: 'Fijar un contador', texto: 'Para fijar más, usa las opciones de cada contador.', opciones: l.map((c) => ({ id: c.id, nombre: c.titulo })) });
    if (id) cnt.fijarEnInicio(id, true).catch((e) => aviso(mensaje(e)));
  }

  function alPulsar(e) {
    const t = (q) => e.target.closest(q);
    if (t('[data-enlace]')) return orden.contar(t('[data-enlace]').dataset.enlace); // se abre solo: en Android, con el navegador o la app que tenga esa web
    if (t('[data-mas]')) { todoToca = true; return dibujar(); }
    if (t('[data-editar]')) return editar();
    if (t('[data-elegir]')) return elegirContador();
    const c = t('[data-sumar]') && cnt?.uno(t('[data-sumar]').dataset.sumar);
    if (c) { vibrar(12); cnt.apuntar(c, 'suma').promesa.catch(() => {}); }
  }
  raiz.addEventListener('click', alPulsar);
  addEventListener('resize', repartir);
  pc.addEventListener('change', dibujar);
  // Manteniendo pulsada una herramienta se cambia de sitio; desde entonces se respeta ese orden.
  arrastre = reordenable(cajas.herramientas.el, '[data-herramienta]', (desde, hasta) => guardar(orden.ordenar(mover(orden.lista().map((h) => h.id), desde, hasta))));
  dibujar(); // saludo y herramientas, sin esperar a nada

  async function cargarPista(dado) {
    try {
      const t = dado ?? await car.tablon();
      pista = { palabras: t.pistas.filter((p) => p.turno === t.turno && !p.descubierta).map((p) => p.palabra), yaTienes: t.todas, tachadas: t.pistas.some((p) => p.turno === t.turno) };
      cache.guardar('inicio-pista', pista);
      dibujar();
    } catch { /* sin pista */ }
  }

  (async () => {
    const [c, p, k, votos] = await modulos;
    [cnt, por, car] = [c, p, k];
    if (!vivo) return;
    bajas.push(cnt.alCambiar(dibujar), por.alCambiar(dibujar), car.alCambiar(dibujar), cada(30e3, dibujar)); // cada 30 s, la cuenta atras
    dibujar();
    // Todo en una peticion (core/carga.js): al entrar, al volver a la app o al recuperar la red.
    let primera = true;
    bajas.push(carga.mirar((r) => {
      if (r?.tablon) cargarPista(r.tablon);
      dibujar();
      if (!primera) return;
      primera = false;
      const hola = setTimeout(presentar, 800);
      bajas.push(() => clearTimeout(hola));
      // La coleccion se deja lista para abrirla al instante.
      enCalma(() => { if (vivo) Promise.all([import('../tools/cartas/coleccion.js'), car.cargarCache(), import('../tools/cartas/index.js')]).then(([m]) => m.preparar()).catch(() => {}); });
    }));
    // En directo mientras el inicio esta delante: cada herramienta trae lo suyo y aqui solo se miran los puntos.
    let t = 0;
    const puntos = () => { clearTimeout(t); t = setTimeout(novedades.refrescar, calma.falta() + 400 + Math.random() * 1600); };
    const oir = setTimeout(() => bajas.push(cnt.enDirecto(puntos), por.enDirecto(puntos), car.enDirecto(() => { cargarPista(); puntos(); }), votos.enDirecto()), carga.respiro());
    bajas.push(() => { clearTimeout(t); clearTimeout(oir); });
    guardado.then(([gp]) => { pista ??= gp ?? null; dibujar(); }, () => {});
    const m = await encuestas;
    if (!vivo) return;
    enc = m; bajas.push(votos.alCambiar(dibujar)); dibujar();
  })().catch((e) => { console.warn(e); aviso('No se ha podido cargar el inicio.'); });
  bajas.push(gente.alCambiar(dibujar), novedades.alCambiar(dibujar), avisos.alCambiar(() => { if (!carga.enMarcha()) novedades.refrescar(); }));
  let vuelta = Date.now(); // cada minuto, los puntos; al volver a la app ya vienen con lo demas
  bajas.push(cada(60e3, () => { if (Date.now() - vuelta > 50e3 && !carga.enMarcha() && !calma.falta()) novedades.refrescar(); vuelta = Date.now(); }));
  return () => { vivo = false; raiz.removeEventListener('click', alPulsar); arrastre.fin(); medir.disconnect(); removeEventListener('resize', repartir); pc.removeEventListener('change', dibujar); bajas.forEach((f) => f()); };
}
