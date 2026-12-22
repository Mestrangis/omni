// La sala de los cinco juegos nuevos: entrar, esperar, jugar, volver tras un corte y seguir sin alguien. Cada juego pinta sus rondas en su archivo.
// Lo que ve todo el mundo llega en la fila de la sala; lo secreto (mi parte) se pide aparte con juegos_sala_mio.
import { html, pintar as poner } from '../../core/html.js';
import { aviso, confirmar, elegir, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';
import { mantener } from '../../core/despierta.js';
import { botonVolver } from '../../core/volver.js';
import { reemplazar } from '../../core/rutas.js';
import * as tema from '../../core/tema.js';
import { volver } from '../../app.js';
import * as azar from '../azar/datos.js';
import * as datos from './datos.js';
import { ajustar } from './piezas.js';
import { JUEGOS } from './nuevos.js';
import { ic, etq, boton, pie, cuerpo, caraDe, nombre, nombres, caras, seguirSin, CIFRAS } from './mesa.js';

const cargar = { sintonia: () => import('./sintonia.js'), ranking: () => import('./ranking.js'), telepatia: () => import('./telepatia.js'), contesta: () => import('./contesta.js'), impostor: () => import('./impostor.js') };
export const vestir = (j) => tema.aplicar(j === 'contesta' ? { id: 'juegos', propio: JUEGOS[j].fondo } : { id: 'juegos', oscura: JUEGOS[j].fondo });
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
      ${abiertas.map((s) => html`<a class="jp-abierta" href="#/juegos/sala/${s.id}">${caraDe(s.creador, 40)}<span><b>${s.dentro.includes(yo) ? 'Sigues en esta sala' : `${gente.nombreDe(s.creador)} te espera`}</b><small>${s.codigo} · ${s.dentro.length} dentro</small></span><em>${s.dentro.includes(yo) ? 'Volver' : 'Entrar'}</em></a>`)}
      <section>${etq('Cómo se juega')}${reglas(j)}</section>
      <section>${etq(`¿A quién avisas? · de ${J.min} a ${J.max} personas`)}${quien.pintar()}<p class="jp-suave">Les sale un aviso para entrar. También se puede entrar con el código.</p></section>`)}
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
  datos.salas().then((l) => { abiertas = l.filter((s) => s.juego === j); dibujar(); }).catch(() => {});
  const baja = gente.alCambiar(dibujar);
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); };
}

const TARDA = 30e3; // desde que empieza la fase, para ofrecer seguir sin quien falta
export function montarSala(raiz, id) {
  const yo = miId();
  let vivo = true, s = null, mi = {}, fuera = [], ocupado = false, fallo = null, J = null, juego = null, l = {}, clave = '', hojaAntes = '', entrado = false, directo = false, desde = 0, reloj = 0, tarea = null, otra = false, tot = null, listas = null, borradores = {};

  const P = {
    yo, get s() { return s; }, get d() { return s.datos; }, get mi() { return mi; }, get l() { return l; }, get fuera() { return fuera; }, get ocupado() { return ocupado; },
    get jefe() { return s.creador === yo; }, get listos() { return s.datos.listos ?? []; }, get tarda() { return Date.now() - desde > TARDA; },
    pintar: () => dibujar(),
    // Los botones de seguir sin alguien, sueltos o en el pie.
    sinBotones: (u) => seguirSin(P, u.filter((x) => !P.listos.includes(x))),
    sin: (u) => { const b = P.sinBotones(u); return b && b.length ? pie(b) : ''; },
    // Manda algo a la sala. Devuelve si ha ido bien.
    async jugar(ac, d = {}, r = s.ronda) {
      if (ocupado) return false;
      ocupado = true; dibujar();
      let ok = true;
      try { await datos.jugar(id, ac, d ?? {}, ac === 'puesto' || s.estado !== 'jugando' ? null : r); } catch (e) { ok = false; aviso(mensaje(e)); }
      await refrescar(true); ocupado = false;
      if (ok) l.cambia = false;
      dibujar();
      return ok;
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
        ${pp && fila('porPersona', 'Rondas', `${CIFRAS[pp][0].toUpperCase()}${CIFRAS[pp].slice(1)} por persona`)}
        ${J.bote && fila('', J.enBote, tot?.[J.bote] ?? '…')}
        ${j === 'telepatia' && html`<p class="jp-suave">Cooperativo: ganáis todos a la vez, cuando escribís la misma palabra.</p>`}</section>`)}
      ${pie(P.jefe ? html`${falta > 0 && html`<p class="jp-aguarda quieta">${falta === 1 ? 'Falta una persona' : `Faltan ${CIFRAS[falta]} personas`} para empezar.</p>`}${boton('Empezar', { ac: 'empezar', ico: 'chispa', no: ocupado || falta > 0 })}` : html`<p class="jp-aguarda">Esperando a que ${gente.nombreDe(s.creador)} empiece…</p>`)}`);
  }
  // Ranking a ciegas: el tema del bote o una tier list.
  function elegirLista() {
    const op = (x, f) => html`<button type="button" class="jp-op" data-pon="${JSON.stringify(f)}"><span class="fuerte">${x.texto}</span><b>${x.n ? `${x.n} cosas` : ''}</b>${x.fotos && ic('imagen', 18)}</button>`;
    return marco(s.juego, html`<b class="jp-donde">Qué se ordena</b>`, cuerpo(html`${op({ texto: 'Un tema al azar' }, { fuente: 'azar', lista: null })}${!listas ? html`<p class="jp-suave">Cargando…</p>` : html`<section>${etq('Temas')}${listas.temas.map((x) => op(x, { fuente: 'tema', lista: x.id }))}</section>
      <section>${etq('Tier lists')}${listas.tiers.length ? listas.tiers.map((x) => op(x, { fuente: 'tier', lista: x.id })) : ''}<p class="jp-suave">Salen las que tienen 10 cosas o más. Toda la sala tiene que poder verla.</p></section>`}`));
  }
  const suelta = (t, texto, b = '') => html`<div class="pagina jp jp-${s?.juego ?? 'vacia'}"><header class="jp-cab">${botonVolver('', html`data-volver aria-label="Volver a Juegos"`)}</header>${cuerpo(html`<div class="jp-centro"><h2 class="jp-t2">${t}</h2>${texto && html`<p>${texto}</p>`}</div>`, 'medio')}${b}</div>`;
  const aJuegos = pie(html`<a class="jp-boton suave" href="#/juegos"><span>Volver a Juegos</span></a>`);

  function pantalla() {
    if (fallo) return suelta('No se puede entrar', fallo, aJuegos);
    if (!s || !J) return suelta('Entrando…');
    if (!datos.viva(s)) return suelta('Se acabó', 'La sala se ha cerrado.', aJuegos);
    if (!s.dentro.includes(yo)) return entrado ? suelta('Han seguido sin ti', s.estado === 'jugando' ? 'Tu sitio sigue guardado.' : 'Puedes volver a entrar.', pie(boton('Volver a mi sitio', { dato: 'data-entrar', no: ocupado }))) : suelta('Entrando…');
    if (s.estado === 'esperando') return sala();
    if (!juego) return suelta('Un momento…');
    const d = s.datos, pildora = html`<span class="jp-ronda">${d.fase === 'final' ? 'Final' : juego.ronda(P)}</span>`;
    // Quien ha entrado a mitad mira hasta la ronda siguiente.
    if (!d.juegan.includes(yo) && !['resultado', 'final'].includes(d.fase)) {
      return marco(s.juego, cab(pildora), html`${cuerpo(html`<div class="jp-centro">${etq('Partida en marcha')}<h2 class="jp-t2">${s.juego === 'ranking' ? 'Entras en la próxima' : 'Entras en la ronda siguiente'}</h2><p>Mientras tanto, a mirar.</p></div>${caras(d.juegan, P.listos, P)}${P.sinBotones(d.juegan)}`, 'medio')}`);
    }
    return marco(s.juego, cab(pildora), juego.pintar(P));
  }
  function dibujar() {
    if (!vivo) return;
    // Al cambiar de ronda o de fase se olvida lo que se estaba eligiendo.
    const k = s ? `${s.estado}/${s.ronda}/${s.datos.fase ?? ''}` : '';
    if (k !== clave) {
      const antes = clave; clave = k; l = {}; borradores = {}; desde = Date.now();
      clearTimeout(reloj); reloj = setTimeout(dibujar, TARDA + 200);
      if (antes && s?.estado === 'jugando') { vibrar(s.datos.fase === 'resultado' ? 40 : 15); scrollTo(0, 0); }
      if (s?.estado === 'esperando') { listas = null; datos.totales().then((t) => { tot = t; dibujar(); }).catch(() => {}); }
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
    if (s?.estado === 'jugando' && s.dentro.includes(yo)) juego?.alPintar?.(raiz, P);
  }
  // Pide lo mio y, si ha cambiado, la sala. Si llega otro aviso mientras tanto, se repite una vez.
  function refrescar() {
    if (tarea) { otra = true; return tarea; }
    tarea = (async () => {
      try {
        do {
          otra = false;
          const r = await datos.mio(id, s?.v ?? -1);
          if (!vivo) return;
          if (!r) { if (s) s = { ...s, estado: 'cerrada' }; else fallo = 'Esa sala no existe o no te han invitado. Pide el código.'; break; }
          if (r.sala) s = r.sala;
          mi = r.mi ?? {}; fuera = r.fuera ?? []; fallo = null;
          if (!J) { J = JUEGOS[s.juego]; vestir(s.juego); cargar[s.juego]().then((m) => { juego = m; dibujar(); }).catch((e) => { fallo = mensaje(e); dibujar(); }); }
          if (!entrado && datos.viva(s)) { entrado = true; if (!s.dentro.includes(yo)) { await datos.entrar({ id }); otra = true; } }
        } while (otra && vivo);
      } catch (e) { if (!s || !entrado || !s.dentro.includes(yo)) fallo = mensaje(e); }
    })().finally(() => { tarea = null; dibujar(); });
    return tarea;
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
    if (n === 'porPersona') v = await de('Rondas por persona', [1, 2, 3, 4].map((k) => [k, k === 1 ? 'Una' : `${CIFRAS[k][0].toUpperCase()}${CIFRAS[k].slice(1)}`]));
    if (n === 'rondas') v = await de('Rondas', [2, 3, 4, 6, 8, 10].map((k) => [k, `${k} rondas`]));
    if (n === 'vueltas') v = await de('Vueltas de pistas', [['', 'Según la gente: dos si sois tres, una si sois más'], [1, 'Una'], [2, 'Dos'], [3, 'Tres']]);
    if (n === 'categoria') v = await de('Categoría', [['', 'Todas'], ...Object.entries(tot?.categorias ?? {}).sort().map(([k, c]) => [k, `${k} · ${c}`])]);
    if (v !== null) P.jugar('opciones', { [n]: v === '' ? null : n === 'categoria' ? v : +v });
  }
  const enviar = (n) => { const t = (borradores[n] ?? '').trim(); if (!t) return aviso('Escribe algo primero.'); document.activeElement?.blur(); P.jugar(n, { t }); };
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
    if (e.target.closest('[data-entrar]')) { ocupado = true; dibujar(); try { await datos.entrar({ id }); } catch (x) { aviso(mensaje(x)); } ocupado = false; return refrescar(); }
    const op = e.target.closest('[data-op]'), pon = e.target.closest('[data-pon]'), env = e.target.closest('[data-enviar]'), ac = e.target.closest('[data-ac]');
    if (op) return opcion(op.dataset.op);
    if (pon) { const f = JSON.parse(pon.dataset.pon); if (await P.jugar('opciones', f)) { l.eligiendo = false; dibujar(); } return; }
    if (env) return enviar(env.dataset.enviar);
    if (e.target.closest('[data-cambiar]')) { l.cambia = true; l.i = l.u = undefined; borradores = {}; return dibujar(); }
    if (ac) return mandar(ac);
    if (s.estado === 'jugando') juego?.pulsar?.(e, P);
  };
  const escribir = (e) => { if (e.target.dataset.b) borradores[e.target.dataset.b] = e.target.value; };
  const tecla = (e) => { if (e.key === 'Enter' && e.target.dataset?.b && !e.shiftKey) { e.preventDefault(); enviar(e.target.dataset.b); } };

  // En directo mientras se ve; ademas, un repaso cada poco: dice que sigo aqui y arregla lo que se haya perdido.
  let cortar = null, pulso = 0;
  const latir = () => { clearTimeout(pulso); if (vivo && enPrimerPlano()) pulso = setTimeout(() => refrescar().finally(latir), directo ? 9000 : 3000); };
  const abrir = () => { if (cortar) return; cortar = datos.oirSala(id, () => refrescar(), (si) => { if (si && !directo) refrescar(); directo = si; }); refrescar().finally(latir); };
  const cerrar = () => { cortar?.(); cortar = null; directo = false; clearTimeout(pulso); };
  raiz.addEventListener('click', pulsar); raiz.addEventListener('input', escribir); raiz.addEventListener('keydown', tecla);
  dibujar();
  if (enPrimerPlano()) abrir();
  const soltar = mantener(), bajas = [alCambiarPlano((si) => (si ? abrir() : cerrar())), gente.alCambiar(() => { hojaAntes = ''; dibujar(); })];
  return () => { vivo = false; cerrar(); clearTimeout(reloj); soltar(); bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); raiz.removeEventListener('keydown', tecla); };
}
