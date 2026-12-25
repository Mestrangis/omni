// La sala de los cinco juegos nuevos: entrar, esperar, jugar, volver tras un corte y seguir sin alguien. Cada juego pinta sus rondas en su archivo.
// Lo que ve todo el mundo llega en la fila de la sala; lo secreto (mi parte) se pide aparte con juegos_sala_mio.
import { html, pintar as poner } from '../../core/html.js';
import { aviso, confirmar, elegir, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { mantener } from '../../core/despierta.js';
import { botonVolver } from '../../core/volver.js';
import { reemplazar } from '../../core/rutas.js';
import * as tema from '../../core/tema.js';
import { volver } from '../../app.js';
import * as azar from '../azar/datos.js';
import * as datos from './datos.js';
import { conectar } from './conexion.js';
import { ajustar } from './piezas.js';
import { JUEGOS } from './nuevos.js';
import { ic, etq, boton, pie, cuerpo, caraDe, nombre, nombres, caras, seguirSin, destapar, datosSala, CIFRAS } from './mesa.js';
import { esperar } from '../../core/espera.js';

const cargar = { sintonia: () => import('./sintonia.js'), ranking: () => import('./ranking.js'), telepatia: () => import('./telepatia.js'), contesta: () => import('./contesta.js'), impostor: () => import('./impostor.js') };
const RUEDA = { sintonia: '#FF6B4A', ranking: '#D4FF3A', telepatia: '#FF8AD4', contesta: '#FF6A3D', caza: '#FFD23A', impostor: '#FF2E43' }; // el --ac de cada uno
export const vestir = (j) => tema.aplicar({ id: 'juegos', rueda: RUEDA[j], [j === 'contesta' ? 'propio' : 'oscura']: JUEGOS[j].fondo });
export const marco = (j, cab, dentro) => html`<div class="pagina jp jp-${j}"><header class="jp-cab">${botonVolver('', html`data-volver aria-label="Salir"`)}${cab}</header>${dentro}</div>`;
export const contenido = (j) => JUEGOS[j].bote && html`<a class="jp-pildora" href="#/juegos/bote/${JUEGOS[j].bote}">${ic('lista', 18)}Contenido</a>`;
export const reglas = (j) => html`<ol class="jp-reglas">${JUEGOS[j].reglas.map((r) => html`<li>${r}</li>`)}</ol>`;
export const verReglas = (j) => elegir({ titulo: `Cómo se juega a ${JUEGOS[j].nombre}`, texto: html`${JUEGOS[j].reglas.map((r, i) => html`${i > 0 && html`<br><br>`}${r}`)}`, oscura: j !== 'contesta', opciones: [{ id: 'vale', nombre: 'Entendido', clase: 'principal' }] });

// La pantalla de un juego, antes de abrir sala.
export function montarJuego(raiz, j) {
  const J = JUEGOS[j], yo = miId(), si = new Set([yo, ...azar.presentes()]);
  let vivo = true, ocupado = false, abiertas = [];
  const quien = selector({ personas: () => gente.gente().filter((p) => p.activo).map((p) => p.id), si, cambia: () => dibujar(), fijo: (u) => u === yo, cara: (u) => caraDe(u, 56) });
  function dibujar() {
    if (!vivo) return;
    poner(raiz, marco(j, html`<span class="crece"></span>${contenido(j)}`, html`${cuerpo(html`<h1>${J.nombre}</h1><p class="jp-frase">${J.frase}</p>
      ${J.unMovil && html`<div class="jp-seg"><button type="button" aria-pressed="true">${ic('moviles', 20)}Varios móviles</button><a href="#/juegos/impostor/un-movil">${ic('movil', 20)}Un solo móvil</a></div>`}
      ${abiertas.map((s) => html`<a class="jp-abierta" href="#/juegos/sala/${s.id}">${caraDe(s.abrio, 48)}<span><b>Sala de ${gente.nombreDe(s.abrio)}</b><small>${datosSala(s)}</small></span><em>${s.dentro ? 'Volver' : s.llena ? 'Llena' : 'Entrar'}</em></a>`)}
      <section>${etq('Cómo se juega')}${reglas(j)}</section>
      <section>${etq(`¿A quién avisas? · de ${J.min} a ${J.max}, mejor con ${J.mejor}`)}${quien.pintar()}<p class="jp-suave">Les sale un aviso para entrar. También se puede entrar con el código.</p></section>`)}
      ${pie(boton('Abrir sala', { dato: 'data-abrir', ico: 'chispa', no: ocupado }))}`));
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/juegos');
    if (quien.pulsar(e)) return;
    if (e.target.closest('[data-abrir]') && !ocupado) {
      ocupado = true; dibujar();
      try { const id = await datos.abrir(j, [...si]); reemplazar(`#/juegos/sala/${id}`); } catch (x) { aviso(mensaje(x)); ocupado = false; dibujar(); }
    }
  };
  raiz.addEventListener('click', pulsar);
  vestir(j); dibujar();
  datos.visto(j).catch(() => {});
  datos.abiertas().then((l) => { abiertas = l.filter((s) => s.juego === j); dibujar(); }).catch(() => {});
  const baja = gente.alCambiar(dibujar);
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); };
}

const TARDA = 30e3; // desde que empieza la fase, para ofrecer seguir sin quien falta
export function montarSala(raiz, id) {
  const yo = miId();
  let cuenta = 0; // cuanto hay en el bote: no corre prisa
  let vivo = true, C = null, s = null, mi = {}, fuera = [], ocupado = false, fallo = null, J = null, juego = null, l = {}, clave = '', hojaAntes = '', entrado = false, desde = 0, reloj = 0, tot = null, listas = null, borradores = {};

  const P = {
    yo, get s() { return s; }, get d() { return s.datos; }, get mi() { return mi; }, get l() { return l; }, get fuera() { return fuera; }, get ocupado() { return ocupado; },
    get jefe() { return s.creador === yo; }, get listos() { return s.datos.listos ?? []; }, get tarda() { return Date.now() - desde > TARDA; },
    pintar: () => dibujar(),
    // Los botones de seguir sin alguien, sueltos o en el pie.
    sinBotones: (u) => seguirSin(P, u.filter((x) => !P.listos.includes(x))),
    sin: (u) => { const b = P.sinBotones(u); return b ? pie(b) : ''; },
    // Manda algo a la sala: se ve al momento y, si falla, vuelve a como estaba. Devuelve si ha ido bien.
    async jugar(ac, d = {}, r = s.ronda) {
      l.cambia = false;
      return C.jugar(ac, d ?? {}, ac === 'puesto' || s.estado !== 'jugando' ? null : r);
    },
  };

  const cab = (t) => html`<span class="crece"></span><button type="button" class="jp-redondo" data-reglas aria-label="Reglas">?</button>${t}`;
  function sala() {
    const j = s.juego, d = s.dentro, falta = J.min - d.length, esperan = s.jugadores.filter((u) => !d.includes(u)), o = s.opciones, caidos = d.filter((u) => fuera.includes(u));
    if (l.eligiendo) return elegirLista();
    const fila = (n, t, v) => (P.jefe && n ? html`<button type="button" class="jp-op" data-op="${n}"><span>${t}</span><b>${v}</b>${ic('sigue', 16)}</button>` : html`<div class="jp-op"><span>${t}</span><b>${v}</b></div>`);
    const seg = (n, v, op) => html`<div class="jp-seg">${op.map(([k, t, i]) => html`<button type="button" data-pon="${JSON.stringify({ [n]: k })}" aria-pressed="${String(v === k)}" ${P.jefe ? '' : html`disabled`}>${i && ic(i, 18)}${t}</button>`)}</div>`;
    const vueltas = o.vueltas ?? (d.length === 3 ? 2 : 1), pp = o.porPersona;
    return marco(j, cab(contenido(j)), html`${cuerpo(html`<h1>${J.nombre}</h1><p class="jp-frase">${J.frase}</p>
      <div class="jp-codigo"><div>${etq('Código de sala')}<b>${s.codigo}</b></div><span>Juegos ›<br>Unirse</span></div>
      <section>${etq(`${d.length} en la sala`)}<div class="jp-gente">${d.map((u) => html`<div class="${fuera.includes(u) ? 'fuera' : ''}"><i>${caraDe(u, 56)}${u === s.creador && html`<em aria-label="Lleva la sala">${ic('corona', 14)}</em>`}</i><span>${nombre(u)}</span></div>`)}${d.length < J.max && html`<div class="libre"><i>${ic('mas', 20)}</i><span>Libre</span></div>`}</div>
        ${esperan.length > 0 && html`<p class="jp-suave">Sin entrar todavía: ${nombres(esperan)}.</p>`}${P.jefe && caidos.length > 0 && html`<div class="jp-caidos">${seguirSin(P, caidos)}</div>`}</section>
      <section class="jp-ops">${j === 'ranking' && html`${o.fotos && html`${etq('Cómo salen')}${seg('imagen', o.imagen, [[true, 'Con imagen', 'imagen'], [false, 'Solo texto', 'texto']])}`}${fila('lista', o.fuente === 'tier' ? 'Tier list' : 'Tema', o.nombre ?? 'Al azar')}`}
        ${j === 'impostor' && html`${etq('El impostor')}${seg('modo', o.modo, [['sin', 'Sin palabra'], ['parecida', 'Palabra parecida']])}<p class="jp-suave">${o.modo === 'sin' ? 'Sabe que es el impostor y ve la categoría.' : 'Recibe una palabra parecida y nadie le avisa.'}</p>${fila('categoria', 'Categoría', o.categoria ?? 'Todas')}${fila('vueltas', 'Vueltas de pistas', `${vueltas}${o.vueltas ? '' : ' · según la gente'}`)}${fila('rondas', 'Rondas', o.rondas)}`}
        ${pp && fila('porPersona', j === 'sintonia' ? 'Pistas' : 'Rondas', `${CIFRAS[pp][0].toUpperCase()}${CIFRAS[pp].slice(1)} por persona`)}
        ${J.bote && fila('', J.enBote, tot?.[J.bote] ?? '…')}
        ${j === 'telepatia' && html`<p class="jp-suave">Cooperativo: ganáis todos a la vez, cuando escribís la misma palabra.</p>`}</section>`)}
      ${pie(P.jefe ? html`${falta > 0 && html`<p class="jp-aguarda quieta">${falta === 1 ? 'Falta una persona' : `Faltan ${CIFRAS[falta]} personas`} para empezar.</p>`}${boton('Empezar', { ac: 'empezar', ico: 'chispa', no: ocupado || falta > 0 })}` : html`<p class="jp-aguarda">Esperando a que ${gente.nombreDe(s.creador)} empiece…</p>`)}`);
  }
  // Ranking a ciegas: el tema del bote o una tier list.
  function elegirLista() {
    const op = (x, f) => html`<button type="button" class="jp-op" data-pon="${JSON.stringify(f)}"><span class="fuerte">${x.texto}</span><b>${x.n ? `${x.n} cosas` : ''}</b>${x.fotos && ic('imagen', 18)}</button>`;
    return marco(s.juego, html`<b class="jp-donde">Qué se ordena</b>`, cuerpo(html`${op({ texto: 'Un tema al azar' }, { fuente: 'azar', lista: null })}${!listas ? html`<p class="jp-suave">${esperar('poco')}</p>` : html`<section>${etq('Temas')}${listas.temas.map((x) => op(x, { fuente: 'tema', lista: x.id }))}</section>
      <section>${etq('Tier lists')}${listas.tiers.length ? listas.tiers.map((x) => op(x, { fuente: 'tier', lista: x.id })) : ''}<p class="jp-suave">Salen las que tienen 10 cosas o más. Toda la sala tiene que poder verla.</p></section>`}`));
  }
  const suelta = (t, texto, b = '') => html`<div class="pagina jp jp-${s?.juego ?? 'vacia'}"><header class="jp-cab">${botonVolver('', html`data-volver aria-label="Volver a Juegos"`)}</header>${cuerpo(html`<div class="jp-centro"><h2 class="jp-t2">${t}</h2>${texto && html`<p>${texto}</p>`}</div>`, 'medio')}${b}</div>`;
  const aJuegos = pie(html`<a class="jp-boton suave" href="#/juegos"><span>Volver a Juegos</span></a>`);

  function pantalla() {
    if (fallo) return suelta('No se puede entrar', fallo, aJuegos);
    if (s && !datos.viva(s)) return suelta('Se acabó', 'La sala se ha cerrado.', aJuegos);
    if (!s || !J) return suelta(esperar('', 'Entrando en la sala'));
    if (!s.dentro.includes(yo)) return entrado ? suelta('Han seguido sin ti', s.estado === 'jugando' ? 'Tu sitio sigue guardado.' : 'Puedes volver a entrar.', pie(boton('Volver a mi sitio', { dato: 'data-entrar', no: ocupado }))) : suelta(esperar('', 'Entrando en la sala'));
    if (s.estado === 'esperando') return sala();
    if (!juego) return suelta(esperar('', 'Preparando la partida'));
    const d = s.datos, pildora = html`<span class="jp-ronda">${d.fase === 'final' ? 'Final' : juego.ronda(P)}</span>`;
    // Quien ha entrado a mitad mira hasta la ronda siguiente.
    if (!d.juegan.includes(yo) && !['resultado', 'final'].includes(d.fase)) {
      return marco(s.juego, cab(pildora), html`${cuerpo(html`<div class="jp-centro">${etq('Partida en marcha')}<h2 class="jp-t2">${s.juego === 'ranking' ? 'Entras en la próxima' : 'Entras en la ronda siguiente'}</h2><p>Mientras tanto, a mirar.</p></div>${caras(d.juegan, P.listos, P)}${P.sinBotones(d.juegan)}`, 'medio')}`);
    }
    return marco(s.juego, cab(pildora), juego.pintar(P));
  }
  function dibujar() {
    if (!vivo) return;
    // Mientras se mantiene pulsado algo secreto no se repinta: se hace al soltar.
    if (raiz.querySelector('.viendo') && s && `${s.estado}/${s.ronda}/${s.datos.fase ?? ''}` === clave) return;
    // Al cambiar de ronda o de fase se olvida lo que se estaba eligiendo.
    const k = s ? `${s.estado}/${s.ronda}/${s.datos.fase ?? ''}` : '';
    if (k !== clave) {
      const antes = clave; clave = k; l = {}; borradores = {}; desde = Date.now();
      clearTimeout(reloj); reloj = setTimeout(dibujar, TARDA + 200);
      if (antes && s?.estado === 'jugando') { vibrar(s.datos.fase === 'resultado' ? 40 : 15); scrollTo(0, 0); }
      if (s?.estado === 'esperando') { listas = null; clearTimeout(cuenta); cuenta = setTimeout(() => datos.totales().then((t) => { tot = t; dibujar(); }).catch(() => {}), tot ? 0 : 1500 + Math.random() * 3000); }
    }
    const h = String(pantalla());
    if (h !== hojaAntes) {
      const foco = raiz.contains(document.activeElement) && document.activeElement.dataset.b, y = scrollY;
      hojaAntes = h; raiz.innerHTML = h;
      for (const c of raiz.querySelectorAll('[data-b]')) {
        c.value = borradores[c.dataset.b] ??= mi.respuesta && typeof mi.respuesta === 'string' ? mi.respuesta : '';
        if (c.dataset.b === foco) { c.focus({ preventScroll: true }); c.setSelectionRange(c.value.length, c.value.length); }
      }
      if (scrollY !== y && foco) scrollTo(0, y);
      ajustar(raiz);
    }
    if (s?.estado === 'jugando' && s.dentro.includes(yo) && juego) { destapar(raiz, (que) => juego.secreto?.(P, que)); juego.alPintar?.(raiz, P); }
  }
  // Cada novedad de la sala (ver conexion.js).
  function cambia() {
    ({ s, mi, fuera, fallo, entrado, ocupado } = C);
    if (s && !J) { J = JUEGOS[s.juego]; vestir(s.juego); cargar[s.juego]().then((m) => { juego = m; dibujar(); }).catch((e) => { aviso(mensaje(e)); }); }
    dibujar();
  }
  const mandar = async (b) => {
    const { ac, d, pregunta } = b.dataset;
    if (pregunta) { const [t, x, si] = pregunta.split('|'); if (!(await confirmar(t, x, si, { oscura: s.juego !== 'contesta', peligro: false }))) return; }
    await P.jugar(ac, d ? JSON.parse(d) : {});
  };
  async function opcion(n) {
    const oscura = true, de = (t, l2) => elegir({ titulo: t, oscura, opciones: l2.map(([k, x]) => ({ id: String(k), nombre: x })) });
    if (n === 'lista') { l.eligiendo = true; dibujar(); scrollTo(0, 0); listas = await datos.listas().catch((e) => { aviso(mensaje(e)); return null; }); return dibujar(); }
    let v = null;
    if (n === 'porPersona') v = await de(s.juego === 'sintonia' ? 'Pistas por persona' : 'Rondas por persona', (s.juego === 'sintonia' ? [1, 2] : [1, 2, 3, 4]).map((k) => [k, k === 1 ? 'Una' : `${CIFRAS[k][0].toUpperCase()}${CIFRAS[k].slice(1)}`]));
    if (n === 'rondas') v = await de('Rondas', [2, 3, 4, 6, 8, 10].map((k) => [k, `${k} rondas`]));
    if (n === 'vueltas') v = await de('Vueltas de pistas', [['', 'Según la gente: dos si sois tres, una si sois más'], [1, 'Una'], [2, 'Dos'], [3, 'Tres']]);
    if (n === 'categoria') v = await de('Categoría', [['', 'Todas'], ...Object.entries(tot?.categorias ?? {}).sort().map(([k, c]) => [k, `${k} · ${c}`])]);
    if (v !== null) P.jugar('opciones', { [n]: v === '' ? null : n === 'categoria' ? v : +v });
  }
  const enviar = (n) => { const t = (borradores[n] ?? '').trim(); if (!t) return aviso('Escribe algo primero.'); document.activeElement?.blur(); P.jugar(n.replace(/\d+$/, ''), /\d$/.test(n) ? { i: +n.match(/\d+$/)[0], t } : { t }); };
  async function salir() {
    if (l.eligiendo) { l.eligiendo = false; return dibujar(); }
    if (s && datos.viva(s) && s.dentro.includes(yo)) {
      if (s.datos.fase !== 'final' && !(await confirmar('Salir de la sala', s.estado === 'jugando' ? 'La partida sigue sin ti. Puedes volver a tu sitio desde Juegos.' : 'Puedes volver a entrar desde Juegos.', 'Salir', { oscura: s.juego !== 'contesta' }))) return;
      try { await datos.salir(id); } catch (x) { console.warn(x); }
    }
    volver('#/juegos');
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return salir();
    if (!s) return;
    if (e.target.closest('[data-reglas]')) return verReglas(s.juego);
    if (e.target.closest('[data-entrar]')) { return C.entrar(); }
    const op = e.target.closest('[data-op]'), pon = e.target.closest('[data-pon]'), env = e.target.closest('[data-enviar]'), ac = e.target.closest('[data-ac]');
    if (op) return opcion(op.dataset.op);
    if (pon) { const f = JSON.parse(pon.dataset.pon); if (await P.jugar('opciones', f)) { l.eligiendo = false; dibujar(); } return; }
    if (env) return enviar(env.dataset.enviar);
    if (e.target.closest('[data-cambiar]')) { l.cambia = true; l.i = l.u = null; borradores = {}; return dibujar(); }
    if (ac) return mandar(ac);
    if (s.estado === 'jugando') juego?.pulsar?.(e, P);
  };
  const escribir = (e) => { if (e.target.dataset.b) borradores[e.target.dataset.b] = e.target.value; };
  const tecla = (e) => { if (e.key === 'Enter' && e.target.dataset?.b && !e.shiftKey) { e.preventDefault(); enviar(e.target.dataset.b); } };

  raiz.addEventListener('click', pulsar); raiz.addEventListener('input', escribir); raiz.addEventListener('keydown', tecla); raiz.addEventListener('tapado', dibujar);
  dibujar();
  C = conectar(id, { cambia: () => C && cambia(), falla: aviso });
  const soltar = mantener(), bajas = [gente.alCambiar(() => { hojaAntes = ''; dibujar(); })];
  return () => { vivo = false; C.fin(); clearTimeout(reloj); soltar(); bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); raiz.removeEventListener('keydown', tecla); raiz.removeEventListener('tapado', dibujar); };
}
