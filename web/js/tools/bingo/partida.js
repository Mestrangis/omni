// Una partida: mi carton (primero se escribe, casilla a casilla, y luego se marca), "¿Que ha pasado?", los cartones de los demas, el registro y el resumen. Las cinco vistas comparten
// datos y directo. En el PC, la principal ensena a la vez el carton, lo que puede pasar y como van.
import { html, pintar, crear } from '../../core/html.js';
import { aviso, confirmar, elegir, vibrar, hora, hace, abrirCapa } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { hueco } from '../../core/lista.js';
import { cada } from '../../core/vida.js';
import { pc } from '../../core/pc.js';
import { mantener } from '../../core/despierta.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';
import { normal } from '../juegos/motor.js';
import * as datos from './datos.js';
import * as celebra from './celebra.js';
import { escribirCasilla, cargarIdeas, idea } from './casilla.js';
import { claro, cambiarTema } from './apariencia.js';
import { icono, cabecera, cara, caras, quien, mancha, carton, encajar, duracion, nombres, primeros, numero } from './piezas.js';
import { esperar } from '../../core/espera.js';

const DESHACER = 10000;
// Lo ultimo que he marcado, con su "Deshacer". Sigue al pasar de una vista a otra de la misma partida.
let barra = null;
function quitarBarra() { clearTimeout(barra?.t); barra?.el.remove(); barra = null; }
function ponerBarra(id, texto, deshacer) {
  quitarBarra();
  const el = crear(html`<div class="bg bg-deshacer" role="status"><span class="m">${mancha(7)}</span><span class="crece">Marcado: «${texto}».</span><button type="button">Deshacer</button></div>`);
  el.querySelector('button').onclick = () => { quitarBarra(); deshacer(); };
  document.body.append(el);
  barra = { id, el, t: setTimeout(quitarBarra, DESHACER) };
}
// Los premios que ya se han ensenado en este movil: cada uno se celebra una vez.
const clave = (x) => `${x.tipo}:${x.u}:${x.m}`;
function porCelebrar(p) {
  const k = `bingo-visto-${p.id}`;
  let vistos = [];
  try { vistos = JSON.parse(localStorage.getItem(k)) ?? []; } catch { /* nada guardado */ }
  // Solo lo de ahora mismo: al abrir la partida mas tarde no se celebra lo que ya paso.
  const nuevos = p.premios.filter((x) => !vistos.includes(clave(x)) && Date.now() - new Date(x.c) < 3 * 6e4);
  try { if (p.premios.length || vistos.length) localStorage.setItem(k, JSON.stringify(p.premios.map(clave))); } catch { /* sin sitio */ }
  return nuevos;
}

export function montar(raiz, id, vista) {
  let vivo = true, p = datos.guardada(id), buscado = '', huecos = {}, soltar = null, antes = null, cambiando = false, rellenando = false;
  const enCurso = new Map(); // frase -> marca puesta antes de que conteste el servidor
  const aqui = `#/bingo/${id}`, yo = miId();
  const $ = (s) => raiz.querySelector(s);
  const abierta = () => p?.estado === 'abierta';
  const ancha = () => pc.matches && (vista === '' || vista === 'pasado');
  // Lo que se ve: lo del servidor y lo que acabo de tocar.
  const visto = () => (enCurso.size ? { ...p, marcas: [...p.marcas, ...[...enCurso.values()].filter((m) => !p.marcas.some((x) => x.f === m.f))] } : p);

  const faltan = (v = p) => datos.porEscribir(v, yo), cerrado = () => datos.cerrado(visto(), yo);
  // Mi carton esta en modo de escribir mientras le falte algo, o si lo estoy cambiando antes de la primera marca.
  const escribiendo = () => abierta() && !cerrado() && (faltan() > 0 || cambiando);
  const total = (v) => v.frases.filter((x) => x.texto).length;

  // Trozos --------------------------------------------------------------------
  const opciones = () => html`<button type="button" class="bg-cuadro" data-a="menu" aria-label="Opciones de la partida">${icono('puntos', 18)}</button>`;
  const premiados = (v) => { const b = primeros(v, 'bingo'), l = primeros(v, 'linea'), x = b.length ? b : l; return x.length ? `${b.length ? 'Bingo' : 'Línea'}: ${nombres(x)} · ${hora(x[0].c)}` : ''; };
  const TROZOS = {
    titulo: (v) => html`${cabecera(ancha() ? `${v.nombre} · tu cartón` : v.nombre, { extra: html`${!ancha() && html`<a class="bg-cuadro con" href="${aqui}/cartones">${icono('gente', 16)}Cartones</a>`}${opciones()}` })}`,
    estado: (v) => html`<div class="bg-estado">${caras(v.jugadores)}<span class="crece">${premiados(v) || (abierta() ? 'Nadie ha cantado línea' : 'Nadie cantó línea')}</span><span class="bg-pildora">${icono('reloj', 13)}${duracion(v)}</span></div>`,
    carton: (v) => html`<div class="bg-carton"><div><strong>PUTEBINGO</strong><small>Cartón Nº ${numero(v, yo)}</small></div>${carton(v, yo, escribiendo() ? { escribe: true } : { tocable: true })}</div>`,
    cuenta(v) {
      if (escribiendo()) return html`<div class="bg-cuenta"><b>${v.lado ** 2 - faltan(v)}<small> / ${v.lado ** 2}</small></b><span>${faltan(v) ? 'casillas escritas' : 'Cartón completo'}</span></div>`;
      const s = datos.situacion(v, yo), que = s.linea ? 'bingo' : 'línea';
      return html`<div class="bg-cuenta"><b>${s.n}<small> / ${s.total}</small></b>${s.bingo ? html`<span class="oro">${icono('copa', 16)}¡Bingo! Cartón completo</span>`
        : abierta() && html`<span class="${s.faltan === 1 ? 'casi' : ''}">${s.faltan === 1 ? html`<i></i>Te falta 1 para ${que}` : `Te faltan ${s.faltan} para ${que}`}</span>`}</div>`;
    },
    reciente: (v) => html`<div class="bg-reciente">${v.marcas.slice(-2).reverse().map((m) => fila(v, m, true))}${v.marcas.length > 0 && html`<a href="${aqui}/registro">Ver todo lo que ha pasado</a>`}</div>`,
    pie: () => (escribiendo() ? html`${faltan() ? html`<button type="button" class="bg-boton" data-a="seguir">${icono('lapiz', 20)}${faltan() === p.lado ** 2 ? 'Escribir mi cartón' : `Seguir · ${faltan() === 1 ? 'falta 1' : `faltan ${faltan()}`}`}</button>
        <button type="button" class="bg-boton dos" data-a="rellenar" ${rellenando ? 'disabled' : ''}>${icono('chispas', 20)}Rellenar con ideas</button>` : html`<button type="button" class="bg-boton" data-a="listo">Listo</button>`}
        <small>Escribe en cada casilla algo que creas que va a pasar. Podrás cambiarlo hasta que marques la primera.</small>`
      : abierta() ? html`<a class="bg-boton" href="${aqui}/pasado">${icono('chispas', 20)}Ha pasado algo</a>${!cerrado() && html`<button type="button" class="bg-boton dos" data-a="cambiar">${icono('lapiz', 18)}Cambiar casillas</button>`}<small>Toca una casilla cuando pase. ${cerrado() ? 'Cada uno marca las de su cartón.' : 'Con la primera marca, tu cartón se cierra.'}</small>`
      : html`<a class="bg-boton" href="${aqui}/resumen">Resumen de la noche</a>`),
    escribir: () => (escribiendo() ? TROZOS.pie() : abierta() && !cerrado() ? html`<button type="button" class="bg-boton dos" data-a="cambiar">${icono('lapiz', 18)}Cambiar casillas</button>` : ''),
    pasar(v) {
      const m = datos.marcasDe(v), q = normal(buscado), mias = new Set(v.cartones[yo]), l = v.frases.map((x, f) => ({ f, texto: x.texto })).filter((x) => x.texto && (mias.has(x.f) || m.has(x.f))).filter((x) => !q || normal(x.texto).includes(q));
      const falta = escribiendo(), en = l.filter((x) => !m.has(x.f)).sort((a, b) => a.texto.localeCompare(b.texto, 'es')), ya = v.marcas.filter((x) => l.some((y) => y.f === x.f)).reverse();
      return html`${!l.length && html`<p class="bg-texto">${q ? 'No hay nada con eso en tu cartón.' : 'Aún no has escrito nada en tu cartón.'}</p>`}${falta && html`<p class="bg-texto">Termina de escribir tu cartón para empezar a marcar.</p>`}
        ${en.length > 0 && html`<section class="bg-sec"><h2>${abierta() ? 'En tu cartón' : 'No pasó'} · ${en.length}</h2>${en.map((x) => html`<div class="bg-linea"><span class="crece"><b>${x.texto}</b></span>${abierta() && !falta && html`<button type="button" class="bg-ha" data-f="${x.f}" aria-label="Ha pasado: ${x.texto}">Ha pasado</button>`}</div>`)}</section>`}
        ${ya.length > 0 && html`<section class="bg-sec"><h2>Ya pasó · ${ya.length}</h2>${ya.map((x) => html`<div class="bg-linea ya"><span class="m">${mancha(x.f)}</span><b class="crece">${v.frases[x.f].texto}</b>${cara(x.u, 22)}<time>${hora(x.c)}</time></div>`)}</section>`}`;
    },
    van(v) {
      const l = v.jugadores.map((u) => [u, datos.situacion(v, u)]).sort((a, b) => b[1].n - a[1].n);
      return html`${premiados(v) && html`<p class="bg-premio chico">${icono('copa', 16)}${premiados(v)}</p>`}${l.map(([u, s]) => html`<button type="button" class="bg-va" data-de="${u}">${cara(u, 30)}<b>${quien(u)}</b>${abierta() && datos.porEscribir(v, u) ? html`<small>escribe · ${s.total - datos.porEscribir(v, u)}/${s.total}</small>` : html`<i><u style="width:${(s.n / s.total) * 100}%"></u></i><span>${s.n}</span>`}</button>`)}
        <a class="bg-enlace" href="${aqui}/cartones">Ver sus cartones</a><a class="bg-enlace" href="${aqui}/registro">Ver todo lo que ha pasado</a>`;
    },
    cartones(v) {
      const l = v.jugadores.map((u) => [u, datos.situacion(v, u)]).sort((a, b) => !!b[1].bingo - !!a[1].bingo || b[1].n - a[1].n);
      return html`${premiados(v) && html`<p class="bg-premio">${caras(primeros(v, primeros(v, 'bingo').length ? 'bingo' : 'linea').map((x) => x.u), 3, 34)}<b>${premiados(v)}</b>${icono('copa', 20)}</p>`}
        <div class="bg-todos">${l.map(([u, s]) => html`<button type="button" data-de="${u}" aria-label="Cartón de ${quien(u)}: ${s.n} de ${s.total}"><span>${cara(u, 30)}<b>${quien(u)}</b><i>${s.n}</i></span>${carton(v, u, { textos: false })}
          ${s.bingo ? html`<em class="oro">BINGO</em>` : s.linea ? html`<em class="oro">LÍNEA</em>` : ''}${abierta() && datos.porEscribir(v, u) > 0 && html`<small>Lleva escritas ${s.total - datos.porEscribir(v, u)} de ${s.total}</small>`}${!s.bingo && s.faltan === 1 && abierta() && html`<em>${soy(u) ? 'Te' : 'Le'} falta 1${s.linea ? ' para bingo' : ''}</em>`}</button>`)}</div>`;
    },
    registro: (v) => (v.marcas.length ? html`<section class="bg-sec">${[...v.marcas].reverse().map((m) => html`${v.premios.filter((x) => x.m === m.id).reverse().map((x) => html`<p class="bg-premio chico">${cara(x.u, 24)}<b>${quien(x.u)} ${soy(x.u) ? 'cantaste' : 'cantó'} ${x.tipo === 'bingo' ? 'bingo' : 'línea'}</b><time>${hora(x.c)}</time></p>`)}${fila(v, m)}`)}</section>`
      : html`<p class="bg-texto">Todavía no ha pasado nada.</p>`),
    resumen(v) {
      const b = primeros(v, 'bingo'), l = primeros(v, 'linea'), m = datos.marcasDe(v), no = [...new Set(v.frases.filter((x, f) => x.texto && !m.has(f)).map((x) => x.texto))];
      return html`<div class="bg-corona">${(b.length ? b : l).slice(0, 3).map((x) => cara(x.u, 58, 'oro'))}<span class="crece"><b>${b.length ? `Bingo: ${nombres(b)}` : l.length ? `Línea: ${nombres(l)}` : abierta() ? 'Nadie ha cantado aún' : 'Nadie cantó nada'}</b>
          <small>${b.length ? `${l.length ? `Línea: ${nombres(l)}, a las ${hora(l[0].c)}` : ''}` : l.length ? `A las ${hora(l[0].c)}. ${abierta() ? 'Aún no hay bingo' : 'No hubo bingo'}` : `${v.marcas.length} de ${total(v)} casillas`}</small></span>${icono('copa', 26)}</div>
        <div class="bg-datos"><div><b>${duracion(v)}</b><small>horas de noche</small></div><div><b>${v.marcas.length}/${total(v)}</b><small>casillas marcadas</small></div><div><b>${v.jugadores.length}</b><small>jugadores</small></div></div>
        ${v.premios.length > 0 && html`<section class="bg-sec"><h2>Quién cantó</h2>${['bingo', 'linea'].flatMap((t) => v.premios.filter((x) => x.tipo === t)).map((x) => html`<div class="bg-linea"><strong>${x.puesto}.º</strong>${cara(x.u, 26)}<b class="crece">${quien(x.u)}</b><em class="${x.tipo}">${x.tipo === 'bingo' ? 'Bingo' : 'Línea'}</em><time>${hora(x.c)}</time></div>`)}</section>`}
        ${v.marcas.length > 0 && html`<section class="bg-sec"><h2>Lo que pasó</h2>${v.marcas.map((x) => html`<div class="bg-linea"><span class="m">${mancha(x.f)}</span><span class="crece"><b>${v.frases[x.f].texto}</b><small>${soy(x.u) ? 'Lo marcaste tú' : `Lo marcó ${gente.nombreDe(x.u)}`}</small></span><time>${hora(x.c)}</time></div>`)}</section>`}
        ${no.length > 0 && html`<section class="bg-sec"><h2>${abierta() ? 'Lo que falta' : 'Lo que no pasó'}</h2><div class="bg-no">${no.map((x) => html`<span>${x}</span>`)}</div></section>`}
        <footer>${abierta() ? v.creador === yo && html`<button type="button" class="bg-boton" data-a="terminar">Terminar la partida</button>` : html`<a class="bg-boton" href="#/bingo/nueva">${icono('mas', 20)}Nueva partida</a>`}
          <button type="button" class="bg-boton dos" data-a="compartir">${icono('comparte', 20)}Compartir resumen</button></footer>`;
    },
  };
  const soy = datos.soyYo;
  const fila = (v, m, corta = false) => html`<div class="bg-suceso">${cara(m.u, 22)}<span class="crece">${soy(m.u) ? 'Marcaste' : `${gente.nombreDe(m.u)} marcó`} «${v.frases[m.f].texto}»</span><time>${corta ? hace(m.c) : hora(m.c)}</time></div>`;

  // Esqueleto de cada vista: los huecos solo se repintan si cambian (asi no se pierde lo escrito en el buscador).
  const BUSCADOR = html`<label class="bg-buscar">${icono('buscar', 18)}<input data-buscar placeholder="Buscar en tu cartón…" autocomplete="off" aria-label="Buscar en tu cartón"></label>`;
  const h = (n) => html`<div data-h="${n}"></div>`;
  function armar() {
    const CUERPOS = {
      pasado: html`${cabecera('¿Qué ha pasado?')}${BUSCADOR}${h('pasar')}`,
      cartones: html`${cabecera('Cartones', { extra: opciones() })}${h('cartones')}`,
      registro: html`${cabecera('Lo que ha pasado', { extra: html`<a class="bg-cuadro con" href="${aqui}/resumen">Resumen</a>` })}${h('registro')}`,
      resumen: html`${cabecera('Resumen de la noche', { extra: opciones() })}${h('resumen')}`,
    };
    pintar(raiz, !p ? html`<div class="pagina bg">${cabecera('Bingo')}<p class="bg-texto">${esperar()}</p></div>`
      : ancha() ? html`<div class="pagina bg bg-ancha"><div>${h('titulo')}${h('carton')}${h('cuenta')}${h('escribir')}</div><div><h2>¿Qué ha pasado?</h2>${BUSCADOR}${h('pasar')}</div><div><h2>Cómo van</h2>${h('van')}</div></div>`
        : html`<div class="pagina bg v-${vista || 'carton'}">${CUERPOS[vista] ?? html`${h('titulo')}${h('estado')}${h('carton')}${h('cuenta')}${h('reciente')}<footer data-h="pie"></footer>`}</div>`);
    huecos = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
    if ($('[data-buscar]')) $('[data-buscar]').value = buscado;
  }
  function dibujar() {
    if (!vivo || !p) return;
    const v = visto();
    for (const k in huecos) {
      if (!huecos[k](TROZOS[k](v)) || k !== 'carton') continue;
      encajar(raiz);
      // Las manchas recien puestas caen sobre el carton.
      if (antes && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const c of raiz.querySelectorAll('.bg-carton .marcada')) if (!antes.has(+c.dataset.f)) c.querySelector('.bg-mancha').animate([{ scale: 0.2, opacity: 0 }, { scale: 1.15, opacity: 1, offset: 0.6 }, { scale: 1 }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.5,1)' });
      }
    }
    antes = new Set(v.marcas.map((m) => m.f));
  }

  // Datos ---------------------------------------------------------------------
  function recibir(nueva) {
    if (!vivo) return;
    if (!nueva) {
      pintar(raiz, html`<div class="pagina bg">${cabecera('Bingo')}<p class="bg-texto">Esta partida ya no existe o no juegas en ella.</p></div>`);
      huecos = {}; p = null;
      soltar?.(); soltar = null;
      return;
    }
    const era = p;
    p = nueva;
    if (!era) armar();
    if (abierta()) soltar ??= mantener(); else { soltar?.(); soltar = null; }
    dibujar();
    celebra.revisar(p);
    const l = porCelebrar(p), bingos = l.filter((x) => x.tipo === 'bingo');
    if (bingos.length) celebra.bingo(p, bingos.filter((x) => x.m === bingos.at(-1).m));
    else if (l.length) celebra.linea(p, l.filter((x) => x.m === l.at(-1).m));
    if (era?.estado === 'abierta' && !abierta()) {
      quitarBarra();
      aviso('La partida ha terminado.');
      if (vista !== 'resumen') reemplazar(`${aqui}/resumen`);
    }
  }
  const refrescar = () => datos.partida(id).then(recibir);
  const cargar = () => refrescar().catch((e) => { if (vivo) aviso(mensaje(e)); });

  async function marcar(f) {
    const ya = datos.marcasDe(visto()).get(f);
    if (ya) return aviso(`Lo marcaste a las ${hora(ya.c)}.`);
    if (!abierta()) return aviso('Esta partida ya ha terminado.');
    const { texto } = p.frases[f];
    if (!cerrado() && !(await confirmar('Marcar la primera', `«${texto}». A partir de aquí ya no podrás cambiar lo que has escrito en tu cartón.`, 'Marcar', { oscura: true, peligro: false }))) return;
    if (!vivo || enCurso.has(f)) return;
    enCurso.set(f, { f, u: yo, c: new Date().toISOString() });
    vibrar(20);
    dibujar();
    try {
      const r = await datos.marcar(id, f);
      if (r.estado === 'ya') aviso('Ya lo habías marcado.');
      else ponerBarra(id, texto, () => deshacer(r.marca.id));
      await refrescar();
    } catch (e) { aviso(mensaje(e)); }
    enCurso.delete(f);
    dibujar();
  }
  async function deshacer(marca) {
    try { await datos.deshacer(id, marca); aviso('Deshecho.'); await refrescar(); } catch (e) { aviso(mensaje(e)); }
  }
  function verCarton(u) {
    const v = visto(), s = datos.situacion(v, u);
    const el = crear(html`<div class="velo oscura"><section class="hoja bg-hoja" role="dialog" aria-modal="true" aria-label="Cartón de ${quien(u)}"><div class="bg"><div class="bg-de">${cara(u, 34)}<b class="crece">${quien(u)}</b><span>${s.n} / ${s.total}</span></div><div class="bg-carton">${carton(v, u)}</div></div>
      <button type="button" class="boton fantasma">Cerrar</button></section></div>`);
    const capa = abrirCapa(el);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.boton')) capa.cerrar(); });
    encajar(el);
  }
  const guardar = async (casillas) => { await datos.escribir(id, casillas); await refrescar(); };
  const casilla = (i) => escribirCasilla(i, { partida: () => p, u: yo, guardar });
  const ACCIONES = {
    seguir: async () => casilla(datos.textos(p, yo).findIndex((t) => !t)),
    cambiar: async () => { cambiando = true; dibujar(); aviso('Toca la casilla que quieras cambiar.'); },
    listo: async () => { cambiando = false; dibujar(); },
    async rellenar() {
      if (rellenando) return;
      rellenando = true;
      try {
        await cargarIdeas();
        const l = datos.textos(p, yo), dichas = new Set(), van = [];
        for (const [i, t] of [...l.entries()]) { if (t) continue; const x = idea(l, dichas); if (!x) break; l[i] = x.texto; van.push({ i, texto: x.texto, id: x.id }); }
        if (van.length) await guardar(van);
        if (faltan()) aviso(van.length ? 'No hay más ideas: el resto, a mano.' : 'No hay ideas que no tengas ya. Escribe las tuyas.');
      } finally { rellenando = false; dibujar(); }
    },
    async menu() {
      const mio = p.creador === yo, que = await elegir({ titulo: p.nombre, oscura: true, opciones: [
        vista !== 'registro' && { id: 'registro', nombre: 'Lo que ha pasado' }, vista !== 'resumen' && { id: 'resumen', nombre: abierta() ? 'Resumen hasta ahora' : 'Resumen de la noche' },
        vista !== '' && { id: 'carton', nombre: 'Mi cartón' }, { id: 'tema', nombre: claro() ? 'Tema oscuro' : 'Tema claro' },
        mio && abierta() && { id: 'terminar', nombre: 'Terminar la partida' }, mio && { id: 'borrar', nombre: 'Borrar la partida', clase: 'peligro' }].filter(Boolean) });
      if (que === 'registro' || que === 'resumen') location.hash = `${aqui}/${que}`;
      else if (que === 'carton') volver(aqui);
      else if (que === 'tema') cambiarTema();
      else if (que) await ACCIONES[que]();
    },
    async terminar() {
      if (!(await confirmar('Terminar la partida', 'Ya no se podrá marcar nada más. Todos verán el resumen de la noche.', 'Terminar', { oscura: true, peligro: false }))) return;
      await datos.terminar(id);
      await refrescar();
    },
    async borrar() {
      if (!(await confirmar('Borrar la partida', 'Desaparece para todos, con su resumen. No se puede recuperar.', 'Borrar', { oscura: true }))) return;
      await datos.borrar(id);
      volver('#/bingo');
    },
    async compartir() {
      const n = (t) => primeros(p, t).map((x) => `${gente.nombreDe(x.u)} (${hora(x.c)})`).join(', ') || 'nadie';
      const texto = [`Putebingo · ${p.nombre}`, `Bingo: ${n('bingo')}`, `Línea: ${n('linea')}`, '', `Pasaron ${p.marcas.length} de ${total(p)}:`, ...p.marcas.map((m) => `${hora(m.c)} ${p.frases[m.f].texto}`)].join('\n');
      if (navigator.share) { try { await navigator.share({ text: texto }); } catch { /* cancelado */ } return; }
      try { await navigator.clipboard.writeText(texto); aviso('Copiado. Pégalo donde quieras.'); } catch { aviso('No se ha podido copiar.'); }
    },
  };

  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver(vista && !(vista === 'resumen' && !abierta()) ? aqui : '#/bingo');
    const b = e.target.closest('[data-f], [data-i], [data-a], [data-de]');
    if (!b || !p) return;
    if (b.dataset.i) casilla(+b.dataset.i);
    else if (b.dataset.f) marcar(+b.dataset.f);
    else if (b.dataset.de) verCarton(b.dataset.de);
    else ACCIONES[b.dataset.a]().catch((x) => aviso(mensaje(x)));
  };
  const escribir = (e) => { if (e.target.matches('[data-buscar]')) { buscado = e.target.value; dibujar(); } };
  const ajustar = () => encajar(raiz), girar = () => { if (p) { armar(); dibujar(); } };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('input', escribir);
  addEventListener('resize', ajustar);
  pc.addEventListener('change', girar);
  armar();
  if (p) { dibujar(); if (abierta()) soltar = mantener(); }
  document.fonts.ready.then(ajustar);
  cargar();
  avisos.ver(id);
  const bajas = [datos.enPartida(id, cargar), gente.alCambiar(dibujar), cada(30000, dibujar), avisos.alCambiar(() => { if (avisos.sinVer(id)) avisos.ver(id); })];
  return () => {
    vivo = false;
    bajas.forEach((f) => f());
    soltar?.();
    if (barra && !location.hash.startsWith(aqui)) quitarBarra();
    raiz.removeEventListener('click', pulsar);
    raiz.removeEventListener('input', escribir);
    removeEventListener('resize', ajustar);
    pc.removeEventListener('change', girar);
  };
}
