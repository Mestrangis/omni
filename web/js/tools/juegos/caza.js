// La caza: la sala, los ajustes, el mapa y toda la partida. Diseno: design/putedex-la-caza.html
// La sala es la de siempre (conexion.js). Lo de cada uno (circulo, codigo, punto a la vista) llega en "mi" y nunca en la fila de la sala.
// La posicion de los cazadores no sale de su movil: solo la usa el mapa. La del escondido se manda mientras dura la partida.
import { html, crudo } from '../../core/html.js';
import { aviso, confirmar, elegir, pedirDatos, vibrar, nativa } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { mantener } from '../../core/despierta.js';
import { alCambiarPlano, enPrimerPlano } from '../../core/vida.js';
import { pedirImagen, reducir } from '../../core/imagenes.js';
import { hojas } from '../../core/espera.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { conectar } from './conexion.js';
import { JUEGOS } from './nuevos.js';
import { ic, caraDe, nombre, nombres, enumera, seguirSin, mantenerPulsado } from './mesa.js';
import { vestir, verReglas } from './partida.js';
import * as geo from './caza-geo.js';
import { crearMapa, bajarZona, credito, nombreDe } from './caza-mapa.js';
import { esperar } from '../../core/espera.js';

await hojas(import.meta.url, './caza.css');

const IPHONE = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const MODOS = { rapida: ['Rápida', '20 min', 'cierre cada 2', 500], normal: ['Normal', '30 min', 'cierre cada 5', 850], larga: ['Larga', '45 min', 'cierre cada 7', 1200], medida: ['A medida', 'Tú eliges', 'tiempo y cierres', 850] };
const EQUIPOS = ['Equipo farola', 'Equipo neón'], AVISO = 'A pie, por sitios públicos y mirando al cruzar.';
// Iconos propios del juego.
const T = {
  pin: '<path fill-rule="evenodd" d="M12 2a7.5 7.5 0 0 1 7.5 7.5c0 5.4-7.5 12.5-7.5 12.5S4.5 14.9 4.5 9.5A7.5 7.5 0 0 1 12 2zm0 4.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z"/>',
  dado: '<path fill-rule="evenodd" d="M5.4 3h13.2A2.4 2.4 0 0 1 21 5.4v13.2a2.4 2.4 0 0 1-2.4 2.4H5.4A2.4 2.4 0 0 1 3 18.6V5.4A2.4 2.4 0 0 1 5.4 3zM8 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zm8 8a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zm-4-4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"/>',
  camara: '<path fill-rule="evenodd" d="M8.6 3.5h6.8l1.6 2.6h2.6A2.4 2.4 0 0 1 22 8.5v10a2.4 2.4 0 0 1-2.4 2.4H4.4A2.4 2.4 0 0 1 2 18.5v-10a2.4 2.4 0 0 1 2.4-2.4H7zM12 8.6a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2z"/>',
  borra: '<path d="M9 2.6h6l.8 1.8H20v2.6H4V4.4h4.2zM5.4 8.4h13.2l-1 11.4a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8z"/>',
  alerta: '<path fill-rule="evenodd" d="M10.3 3.2a2 2 0 0 1 3.4 0l8.6 15a2 2 0 0 1-1.7 3H3.4a2 2 0 0 1-1.7-3zM10.8 9v5.4h2.4V9zm0 7v2.4h2.4V16z"/>',
  flecha: '<path d="M12 2 20 21l-8-4.4L4 21z"/>',
  bandera: '<path d="M4.4 2.6h2.4V22H4.4zM8.4 3.4h11.2l-2.8 4.8 2.8 4.8H8.4z"/>',
  aspa: '<path d="M6.2 4.4 12 10.2l5.8-5.8 1.8 1.8-5.8 5.8 5.8 5.8-1.8 1.8-5.8-5.8-5.8 5.8-1.8-1.8 5.8-5.8-5.8-5.8z"/>',
  singps: '<path fill-rule="evenodd" d="M3.4 2 22 20.6 20.6 22l-3.2-3.2A7.4 7.4 0 0 1 13 20.9V23h-2v-2.1A9 9 0 0 1 3.1 13H1v-2h2.1a9 9 0 0 1 1.600-4L2 3.4zM12 3a9 9 0 0 1 8.900 8H23v2h-2.1a9 9 0 0 1-.9 3L8 4c1.200-.6 2.500-.9 4-1z"/><path d="M11 1h2v2.100h-2z"/>',
  sinred: '<path d="M2.6 2.4 21.6 21.4 20.2 22.8l-6.400-6.400-1.800 2.400-8.600-10.600A15 15 0 0 1 6.400 6.400L1.200 3.800zM12 3.200c4.200 0 8 1.600 10.800 4.200l-5.200 6.400L8.600 4.800A16 16 0 0 1 12 3.200z"/>',
  sale: '<path d="M4 3h9a2 2 0 0 1 2 2v3h-2.4V5.4H6.4v13.2h6.2V16H15v3a2 2 0 0 1-2 2H4z"/><path d="M16 7.6 20.4 12 16 16.4v-3.2H9.4v-2.4H16z"/>',
  para: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
  centra: '<path fill-rule="evenodd" d="M10.900 1.500h2.200V4a8.100 8.100 0 0 1 6.900 6.900h2.500v2.200H20a8.100 8.100 0 0 1-6.900 6.900v2.500h-2.200V20A8.100 8.100 0 0 1 4 13.100H1.500v-2.200H4A8.100 8.100 0 0 1 10.900 4zM12 6.200a5.800 5.800 0 1 0 0 11.600 5.800 5.800 0 0 0 0-11.600zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>',
};
const icz = (n, t = 20) => (T[n] ? crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${T[n]}</svg>`) : ic(n, t));
const etq = (t, c = '') => html`<div class="cz-etq ${c}">${t}</div>`;
const grande = (t, { a, i = '', sub = '', no = false, clase = '' }) => html`<button type="button" class="cz-grande ${clase}" data-cz="${a}" ${no ? crudo('disabled') : ''}>${i && icz(i, 26)}<span>${t}${sub && html`<small>${sub}</small>`}</span></button>`;
const seg = (n, v, op, si = true) => html`<div class="cz-seg">${op.map(([k, t, i]) => html`<button type="button" data-pon="${JSON.stringify({ [n]: k })}" aria-pressed="${String(v === k)}" ${si ? '' : crudo('disabled')}>${i && icz(i, 18)}${t}</button>`)}</div>`;
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const corto = (ms) => mmss(ms).replace(/^0/, '');
// Un reloj que se pone al dia solo, sin repintar la pantalla.
const reloj = (hasta, f = 'mm') => html`<span data-hasta="${hasta}" data-f="${f}">00:00</span>`;
const valor = (k, n) => Math.round(250 - 190 * k / Math.max(n, 1));
const haceCuanto = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`; };

export function montarSala(raiz, id) {
  const yo = miId(), J = JUEGOS.caza;
  let vivo = true, C = null, s = null, mi = {}, fallo = null, entrado = false, ocupado = false;
  let l = {}, clave = '', antesH = '', permiso = null, pidiendoPermiso = false, desde = Date.now();
  // Mi ubicacion: lecturas de los ultimos segundos y las que el escondido tiene por mandar.
  let yoEstoy = null, sinGps = false, parar = null, lecturas = [], porMandar = [], mandando = false, mandado = 0, confirmando = false, ultimoIntento = 0;
  let cierre = null, visto = null, movido = false, bajada = null, avisoSalida = null, desdeVisible = 0, soloFoto = new Set(), marcas = new Set(), vino = true;
  let fotos = new Map(), enviandoFoto = false;

  raiz.innerHTML = '<div class="jp jp-caza"><div class="cz-vista"></div></div>';
  const $v = raiz.querySelector('.cz-vista');
  const mapa = crearMapa({ tocado: () => { if (!movido) { movido = true; dibujar(); } }, listo: () => { antesH = ''; dibujar(); } });

  const d = () => s?.datos ?? {}, ahora = () => C.ahora(), jefe = () => s?.creador === yo, soyEl = () => d().oculto === yo;
  const enMarcha = () => s?.estado === 'jugando' && ['escondiendo', 'buscando'].includes(d().fase) && s.dentro.includes(yo) && !!d().juegan?.includes(yo);
  const toca = (k = d().k) => (k < d().n ? d().empieza + (k + 1) * d().cada : d().fin); // cuando se cierra el siguiente, o cuando acaba
  const el = () => nombre(d().oculto), P = { yo, get s() { return s; }, get jefe() { return jefe(); }, get fuera() { return C.fuera; }, get tarda() { return Date.now() - desde > 30e3; } };
  // El circulo que toca ver: el ultimo que se ha cerrado aqui, aunque el servidor aun no lo haya dicho.
  const circulo = () => (cierre && mi.circulo && cierre.a.n > mi.circulo.n ? cierre.a : mi.circulo);
  const kVista = () => Math.max(d().k ?? 0, cierre?.a.n ?? 0);

  // ---------- Pantallas
  const cab = (t, extra = '') => html`<header class="cz-cab">${enMarcha() && l.codigo === undefined ? html`<button type="button" class="cz-pastilla" data-volver>${icz('sale', 16)}Salir</button>` : html`<button type="button" class="cz-redondo" data-volver aria-label="Salir">${crudo('<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14.6 4.2 6.8 12l7.8 7.8 2-2L10.8 12l5.8-5.8z"/></svg>')}</button>`}<b>${t}</b>${extra || html`<i class="hueco"></i>`}</header>`;
  const hoja = (c, cuerpo, pie = '', clase = '') => html`<div class="cz-hoja ${clase}">${c}<div class="cz-cuerpo">${cuerpo}</div>${pie && html`<div class="cz-pie">${pie}</div>`}</div>`;
  const suelta = (t, x, b = '') => hoja(cab(''), html`<div class="cz-centro"><h1 class="dp">${t}</h1>${x && html`<p>${x}</p>`}</div>`, b, 'medio');
  const aJuegos = html`<a class="cz-grande suave" href="#/juegos"><span>Volver a Juegos</span></a>`;
  // El mapa a toda pantalla con lo de arriba y lo de abajo encima. Salir, siempre a la vista.
  const conMapa = (arriba, abajo, clase = '') => html`<div class="cz-juego ${clase}"><div class="cz-sitio" data-mapa></div><div class="cz-capa"><div class="cz-arriba">
    <div class="cz-barra"><button type="button" class="cz-pastilla" data-volver>${icz('sale', 16)}Salir</button>${jefe() && enMarcha() && html`<button type="button" class="cz-pastilla" data-cz="parar">${icz('para', 14)}Parar</button>`}<span class="crece"></span>${movido && html`<button type="button" class="cz-pastilla" data-cz="centrar">${icz('centra', 16)}Centrar</button>`}</div>${arriba}</div>
    <div class="crece"></div><div class="cz-abajo"><div class="cz-credito-sitio">${credito()}</div>${abajo}</div></div></div>`;

  function sala() {
    const o = s.opciones, G = s.dentro, si = jefe(), falta = J.min - G.length, h = o.quien === 'elegir' && o.oculto && G.includes(o.oculto) ? o.oculto : null, esperan = s.jugadores.filter((u) => !G.includes(u));
    const caidos = G.filter((u) => C.fuera.includes(u)), puntos = d().puntos ?? {}, hay = Object.values(puntos).some(Boolean);
    const equipo = (k) => html`<div class="cz-equipo e${k}">${etq(EQUIPOS[k])}<div>${G.filter((u) => o.lados?.[u] === k).map((u) => html`<button type="button" data-lado="${u}" aria-label="${nombre(u)}: cambiar de equipo" ${si ? '' : crudo('disabled')}>${caraDe(u, 40)}</button>`)}</div></div>`;
    return hoja(cab(`Sala ${s.codigo}`, html`<button type="button" class="cz-redondo" data-cz="reglas" aria-label="Reglas">?</button><span class="cz-cuantos">${ic('gente', 16)}${G.length}</span>`), html`
      <h1 class="dp cz-titulo">La caza</h1><p class="cz-frase">${J.frase}</p>
      <div class="cz-gente">${G.map((u) => html`<div class="${C.fuera.includes(u) ? 'fuera' : ''}">${caraDe(u, 46)}<span>${nombre(u)}</span>${hay && html`<b>${puntos[u] ?? 0}</b>`}</div>`)}</div>
      ${esperan.length > 0 && html`<p class="cz-suave">Sin entrar todavía: ${nombres(esperan)}.</p>`}${si && caidos.length > 0 && seguirSin(P, caidos)}
      ${etq('Quién se esconde')}${seg('quien', o.quien, [['azar', 'Al azar', 'dado'], ['elegir', 'Elegir']], si)}
      ${o.quien === 'elegir' ? html`<button type="button" class="cz-quien" data-cz="elegir" ${si ? '' : crudo('disabled')}>${h ? caraDe(h, 52) : html`<i class="cz-duda">?</i>`}<span class="crece"><b class="dp">${h ? nombre(h) : 'Elige'}</b><small>${h ? 'Se esconde esta ronda' : 'Alguien de la sala'}</small></span>${si && html`<em>Cambiar</em>`}</button>`
        : html`<div class="cz-quien punteado"><i class="cz-duda">?</i><span class="crece"><b class="dp">Se sortea</b><small>Al empezar, entre ${G.length === 1 ? 'quienes estéis' : `los ${G.length}`}</small></span></div>`}
      ${etq('Cómo buscáis')}${seg('equipos', !!o.equipos, [[false, 'Por libre'], [true, 'Por equipos']], si)}
      ${o.equipos && html`<div class="cz-equipos">${equipo(0)}${equipo(1)}</div><p class="cz-suave">Gana puntos el equipo de quien le encuentre.${si ? ' Toca a alguien para cambiarle de equipo.' : ''}</p>`}`,
    html`<p class="cz-calle">${icz('alerta', 18)}${AVISO}</p>
      <button type="button" class="cz-resumen" data-cz="ajustes">${ic('reloj', 18)}<span>${MODOS[o.modo]?.[0]} · ${o.min} min · cierre cada ${o.cada}</span><b>${si ? 'Ajustes' : 'Ver'}</b></button>
      ${si ? (!o.sitio ? grande('Colocar la salida', { a: 'zona', i: 'pin' }) : grande(falta > 0 ? 'Falta una persona' : 'Empezar', { a: 'empezar', no: ocupado || falta > 0 || (o.quien === 'elegir' && !h) })) : html`<p class="cz-espera">Esperando a que ${gente.nombreDe(s.creador)} empiece…</p>`}`);
  }
  function ajustes() {
    const o = s.opciones, si = jefe(), z = mi.zona, iphone = d().iphone ?? [];
    return hoja(cab('Ajustes'), html`<div class="cz-modos">${Object.entries(MODOS).map(([k, [n, a, b]]) => html`<button type="button" data-pon="${JSON.stringify({ modo: k })}" aria-pressed="${String(o.modo === k)}" ${si ? '' : crudo('disabled')}><b class="dp">${n}</b><strong>${k === 'medida' && o.modo === k ? `${o.min} min` : a}</strong><small>${k === 'medida' && o.modo === k ? `cierre cada ${o.cada}` : b}</small></button>`)}</div>
      ${o.modo === 'medida' && html`<div class="cz-dos"><button type="button" class="cz-linea" data-cz="min" ${si ? '' : crudo('disabled')}><span>Duración</span><b>${o.min} min</b></button><button type="button" class="cz-linea" data-cz="cada" ${si ? '' : crudo('disabled')}><span>Cierre cada</span><b>${o.cada} min</b></button></div>`}
      ${iphone.length > 0 && html`<p class="cz-consejo${o.cada < 5 ? ' ojo' : ''}">${ic('movil', 18)}<span>${iphone.length === 1 ? `${nombre(iphone[0])} juega` : 'Jugáis varios'} con iPhone: mejor cierres de 5 minutos o más, que hay que abrir la app en cada uno.</span></p>`}
      <button type="button" class="cz-zona" data-cz="zona" ${si ? '' : crudo('disabled')}><span class="cz-sitio" data-mapa="mini"></span><span class="cz-rotulo"><b>${z ? `Zona de ${geo.medida(z.r * 2)}` : 'Zona y salida'}</b><small>${z ? `Salida: ${mi.salida?.nombre || 'en el mapa'}` : 'Sin colocar'}</small></span></button>
      ${etq('Tiempo para esconderse')}${seg('esconder', o.esconder, [[5, '5 min'], [10, '10 min'], [15, '15 min']], si)}
      <button type="button" class="cz-linea" role="switch" aria-checked="${String(!!o.foto)}" data-pon="${JSON.stringify({ foto: !o.foto })}" ${si ? '' : crudo('disabled')}>${icz('camara', 20)}<span>Foto pista en cada cierre</span><i class="cz-inter"></i></button>
      ${etq('Quien se esconde')}${seg('quieto', !!o.quieto, [[false, 'Se mueve', 'corre'], [true, 'Quieto']], si)}${o.quieto && html`<p class="cz-suave">Si al confirmar se ha alejado más de 50 m, se ve su punto exacto.</p>`}`, grande(si ? 'Guardar' : 'Volver', { a: 'sala' }));
  }
  function zona() {
    const z = l.z;
    if (!z) return suelta('Buscando dónde estás…', 'Para colocar la salida.', html`<button type="button" class="cz-texto" data-cz="zona-mano">Colocarla a mano</button>`);
    return conMapa(html`<div class="cz-panel">${etq('Zona inicial')}<div class="dp cz-m40">${geo.medida(z.r * 2)}</div><p>Arrastra el círculo para moverlo y tira del borde para cambiar el tamaño. El punto azul es la salida.</p></div>`,
      html`<button type="button" class="cz-panel fila cz-nombre" data-cz="nombre">${icz('pin', 22)}<span class="crece"><b>${z.nombre || 'Ponle nombre a la salida'}</b><small>Ahí esperan quienes buscan</small></span><em>Cambiar</em></button>${grande('Usar esta zona', { a: 'usar', no: ocupado })}`);
  }
  const pedirPermiso = () => hoja(cab(''), html`<div class="cz-pinazo">${icz('pin', 64)}</div><h1 class="dp cz-m46 centro">Tu ubicación,<br>solo para jugar</h1>
    ${[['reloj', 'Solo durante la partida', 'Se apaga al terminar o si sales.'], ['caza', 'Se ve el círculo, no tu punto', 'Si buscas, tu posición no sale de tu móvil. Si te escondes, tu punto solo se ve si te sales del círculo o no confirmas.'], ['borra', 'Se borra al acabar', 'El recorrido se enseña en el final y luego desaparece.']].map(([i, a, b]) => html`<div class="cz-razon"><i>${icz(i, 24)}</i><div><b>${a}</b><p>${b}</p></div></div>`)}
    ${l.negado && html`<p class="cz-consejo ojo">${icz('alerta', 18)}<span>El móvil no la permite. ${nativa ? 'Actívala en los ajustes del teléfono: Aplicaciones, Putedex, Permisos, Ubicación.' : IPHONE ? 'En Ajustes del iPhone: Privacidad, Localización, Safari. Y vuelve a abrir Putedex.' : 'Actívala en los permisos de esta web, en el navegador.'}</span></p>`}`,
  html`${grande('Permitir ubicación', { a: 'permitir', i: 'pin', sub: 'solo durante la partida', no: pidiendoPermiso, clase: 'alto' })}<p class="cz-suave centro">Sin ubicación no se puede jugar a La caza</p>`);

  // Avisos por encima: sin red, sin GPS o alguien que se va.
  function apuros() {
    if (C.cortado) return html`<div class="cz-aviso">${icz('sinred', 34)}<div><b class="dp">Sin conexión</b><p>Reconectando. ${d().fase === 'buscando' ? html`El cierre sigue a su hora: ${reloj(toca())}. ` : ''}${soyEl() ? 'Lo tuyo se manda al volver.' : 'El círculo se pondrá al día al volver.'}</p></div></div>`;
    if (sinGps) return html`<div class="cz-aviso">${icz('singps', 34)}<div><b class="dp">Sin GPS</b><p>${yoEstoy ? html`Tu última posición es de hace ${reloj(yoEstoy.llego, 'hace')}. ` : ''}Sal a la calle o aléjate de los edificios altos.</p></div></div>`;
    if (avisoSalida) return html`<div class="cz-panel fila">${caraDe(avisoSalida, 38)}<div class="crece"><b>${nombre(avisoSalida)} ha abandonado</b><small>${d().juegan.length - 1 === 1 ? 'Queda una persona buscando' : `Seguís ${d().juegan.length - 1} buscando`}</small></div>${icz('sale', 20)}</div>`;
    return '';
  }
  const espera10 = () => toca() - ahora() <= 10e3 && kVista() < d().n;
  const cuentaAtras = (dcha) => html`<div class="cz-panel fila cz-tiempo${espera10() ? ' ya' : ''}"><div class="crece">${etq(kVista() < d().n ? 'Próximo cierre' : 'Final')}<div class="dp cz-cifra">${reloj(toca(kVista()))}</div></div>${dcha}</div>`;
  const cierreDe = () => html`<div class="cz-dcha">${etq('Cierre')}<div class="dp cz-m34">${Math.min(kVista() + (kVista() < d().n ? 1 : 0), d().n)}<small>/${d().n}</small></div></div>`;

  function escondiendo() {
    if (!soyEl()) {
      const L = d().juegan.filter((u) => u !== d().oculto), listo = d().listos?.includes(yo);
      return hoja(cab('La caza', jefe() ? html`<button type="button" class="cz-pastilla" data-cz="parar">${icz('para', 14)}Parar</button>` : ''), html`<div class="centro">${etq(`${el()} se está escondiendo`)}</div><div class="dp cz-enorme">${reloj(d().hasta)}</div><h1 class="dp cz-m46 centro">No le sigáis</h1>
        <p class="centro cz-frase">Esperad en la salida${mi.salida?.nombre ? `: ${mi.salida.nombre}` : ''}.</p><div class="cz-corro">${L.map((u) => html`<i class="${d().listos?.includes(u) ? 'si' : ''}">${caraDe(u, 46)}${d().listos?.includes(u) && html`<em>${ic('hecho', 13)}</em>`}</i>`)}</div>
        <p class="cz-suave centro">${bajada?.faltan === 0 ? 'Mapa de la zona descargado: aguanta sin cobertura.' : bajada ? `Descargando el mapa de la zona: ${bajada.p} %` : ''}</p>${apuros()}`, listo ? html`<p class="cz-espera">${icz('hecho', 18)} Ya saben que estás en la salida</p>` : grande('Estoy en la salida', { a: 'salida', i: 'pin', clase: 'suave', no: ocupado }), 'medio');
    }
    return conMapa(html`<div class="cz-panel">${etq('Escóndete')}<div class="dp cz-m84 oro">${reloj(d().hasta)}</div><p>Quédate dentro de la zona blanca. El resto espera en el punto azul${mi.salida?.nombre ? `, ${mi.salida.nombre}` : ''}.</p></div>${apuros()}`, grande('Ya estoy escondido', { a: 'escondido', i: 'hecho', no: ocupado || !yoEstoy, sub: yoEstoy ? '' : 'buscando tu posición…' }));
  }
  const tocaConfirmar = () => soyEl() && d().fase === 'buscando' && ((d().pide && (mi.conf ?? 0) < d().pide) || d().visible === 'falta');
  // El cierre que se esta confirmando: al confirmar, el servidor deja de pedirlo, pero aun queda la foto.
  const pedido = () => d().pide ?? ((mi.conf ?? 0) > d().k ? mi.conf : 0);
  const faltaFoto = () => { const n = pedido() || d().k; return s.opciones.foto && n > 0 && soyEl() && d().fase === 'buscando' && !d().fotos?.[n] ? n : 0; };
  const codigo = () => html`<button type="button" class="cz-codigo" data-codigo>${ic('dedo', 28)}<span class="crece"><b>Mantén pulsado</b><small>para ver tu código</small></span><em class="dp">····</em></button>`;
  function escondido() {
    const n = pedido(), c = circulo();
    // Un minuto antes de cada cierre: confirmar (se hace solo) y la foto pista.
    if (n && !l.luego && (tocaConfirmar() || faltaFoto())) {
      const ya = !tocaConfirmar();
      return hoja(cab(''), html`<div class="cz-confirma"><div class="cz-rueda"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="53"/><circle cx="60" cy="60" r="53" data-rueda="${toca()}"/></svg><b class="dp">${reloj(toca(), 'm')}</b></div><div>${etq(`Cierre ${n} de ${d().n}`, 'oro')}<h1 class="dp cz-m40">${ya ? 'Ya está confirmado' : 'Confirma dónde estás'}</h1></div></div>
        <div class="cz-sitio cz-mini" data-mapa="mini"></div>
        ${!ya && html`<p class="cz-consejo${l.malConf ? ' ojo' : ''}">${icz('pin', 18)}<span>${l.malConf ?? (confirmando ? 'Confirmando tu posición…' : 'Buscando tu posición. Se confirma sola.')}</span></p>`}
        ${s.opciones.foto && html`<div class="cz-panel fila">${icz('camara', 30)}<div class="crece"><b>${d().fotos?.[n] ? 'Foto pista enviada' : 'Toca foto pista'}</b><small>${enviandoFoto ? 'Mandándola…' : 'Algo que tengas cerca. Sin caras ni nombres de calle.'}</small></div></div>`}${apuros()}`,
      html`${ya ? grande('Hacer la foto', { a: 'foto', i: 'camara', no: enviandoFoto }) : grande('Confirmar aquí', { a: 'confirmar', i: 'pin', sub: s.opciones.foto ? 'y hacer la foto' : '', no: confirmando })}${ya && html`<button type="button" class="cz-texto" data-cz="luego">Seguir sin foto</button>`}`);
    }
    const v = d().visible, f = faltaFoto(), dist = yoEstoy && c ? geo.metros(yoEstoy, c) - c.r : 0;
    const abajo = html`${f > 0 && html`<button type="button" class="cz-panel fila" data-cz="foto">${icz('camara', 26)}<span class="crece"><b>${enviandoFoto ? 'Mandando la foto…' : 'Falta tu foto pista'}</b><small>Cierre ${f}. Aún puedes mandarla.</small></span></button>`}`;
    if (v) {
      const T1 = { fuera: ['Fuera del círculo', 'Tu punto exacto sale en todos los móviles hasta que vuelvas.'], falta: ['No has confirmado', 'Ven tu última posición hasta que confirmes. Si fallas otro cierre seguido, se acaba la ronda.'], lejos: ['Te has movido', 'Te has alejado más de 50 m de tu escondite. Vuelve y confirma.'] }[v];
      return conMapa(html`<div class="cz-alarma"><div class="cz-fila">${icz('alerta', 22)}${etq(T1[0])}</div><div class="dp cz-m60">Te están<br>viendo</div><p>${T1[1]}</p></div>${apuros()}`,
        html`<div class="cz-panel fila">${v === 'fuera' && dist > 0 ? html`<i class="cz-gira" data-gira style="transform:rotate(${Math.round(geo.rumbo(yoEstoy, c))}deg)">${icz('flecha', 44)}</i><div class="crece"><div class="dp cz-m40">${geo.medida(dist)} ${geo.haciaDonde(geo.rumbo(yoEstoy, c))}</div>` : html`<div class="crece"><div class="dp cz-m34">${v === 'fuera' ? 'Ya estás dentro' : `Próximo cierre `}${v !== 'fuera' && reloj(toca())}</div>`}${crudo('')}<small>Visible desde hace ${reloj(desdeVisible, 'desde')}</small></div></div>
        ${v !== 'fuera' ? grande('Confirmar aquí', { a: 'confirmar', i: 'pin', no: confirmando }) : codigo()}`, 'alarma');
    }
    const L = d().juegan.filter((u) => u !== yo);
    return conMapa(html`${cuentaAtras(cierreDe())}${apuros()}`, html`<div class="cz-buscan"><span>${L.slice(0, 8).map((u) => caraDe(u, 28))}${L.length > 8 && html`<b>+${L.length - 8}</b>`}</span>te buscan</div>${abajo}${codigo()}`);
  }
  function ultimaFoto() {
    if (!s.opciones.foto) return '';
    const F = d().fotos ?? {}, n = Math.max(0, ...Object.keys(F).filter((k) => F[k]).map(Number)), k = d().k, no = k > 0 && F[k] === false, img = n && fotos.get(n);
    if (!n && !no) return '';
    return html`<button type="button" class="cz-panel fila cz-foto" ${n ? crudo('data-cz="ver-foto"') : ''}>${n ? (typeof img === 'string' ? html`<img src="${img}" alt="Foto pista del cierre ${n}">` : html`<i class="cz-nofoto">${icz('camara', 24)}</i>`) : html`<i class="cz-nofoto">${icz('camara', 24)}</i>`}
      <span class="crece"><b>${no ? `Cierre ${k}: no ha mandado foto` : 'Última foto pista'}</b><small>${n ? `Cierre ${n} · hace ${haceCuanto(Math.max(0, ahora() - (d().foto_en ?? ahora())))}` : 'De momento no hay ninguna'}</small></span>${n > 0 && ic('ojo', 22)}</button>`;
  }
  function cazador() {
    if (l.celebra) return html`<div class="cz-hoja medio cz-cazado"><div class="cz-cuerpo"><div class="cz-centro"><i class="cz-rayos"></i>${caraDe(d().oculto, 120)}<h1 class="dp cz-m84">¡Cazado!</h1><p><b>Le has encontrado en el minuto ${d().minuto}</b></p><div class="cz-cajas">${[...l.celebra].map((c) => html`<i>${c}</i>`)}</div><div class="dp cz-m60">+${d().valor}</div></div></div><div class="cz-pie">${grande('Ver el final', { a: 'final', clase: 'oscuro' })}</div></div>`;
    const espera = mi.espera && mi.espera > ahora();
    if (l.mal) return html`<div class="cz-hoja medio cz-noes"><div class="cz-cuerpo"><div class="cz-centro">${icz('aspa', 88)}<h1 class="dp cz-m84">No es<br>ese</h1><div class="cz-cajas">${[...l.mal].map((c) => html`<i>${c}</i>`)}</div><p>${espera ? html`Un minuto sin poder probar: ${reloj(mi.espera, 'm')}` : 'Te queda 1 intento. Si fallas, 1 minuto sin poder probar.'}</p></div></div><div class="cz-pie">${grande(espera ? 'Volver al mapa' : 'Volver a escribir', { a: espera ? 'mapa' : 'otra-vez', clase: 'oscuro' })}</div></div>`;
    if (l.codigo !== undefined) return hoja(cab(''), html`<div class="cz-fila">${caraDe(d().oculto, 60)}<div>${etq(`Has encontrado a ${el()}`)}<h1 class="dp cz-m40">Escribe su código</h1></div></div><p class="cz-frase">Te lo enseña en su móvil. Cuatro caracteres.</p>
      <label class="cz-cajas viva"><input data-c maxlength="4" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Código de cuatro caracteres">${[0, 1, 2, 3].map((i) => html`<i data-caja="${i}"></i>`)}</label>${espera && html`<p class="cz-consejo ojo">${ic('reloj', 18)}<span>Podrás probar en ${reloj(mi.espera, 'm')}</span></p>`}${apuros()}`, grande('Comprobar', { a: 'comprobar', i: 'hecho', no: ocupado }));
    if (l.foto) return html`<div class="cz-verfoto" data-cz="cerrar-foto"><img src="${l.foto}" alt="Foto pista"><button type="button" class="cz-redondo" aria-label="Cerrar">${icz('aspa', 20)}</button></div>`;
    const v = d().visible, k = kVista(), tengo = grande('Lo tengo', { a: 'tengo', i: 'bandera', clase: 'alto', no: C.cortado });
    if (v && mi.punto) {
      const [a, b, c] = { fuera: [`${el()} está fuera del círculo`, html`Ahí está.<br>¡Corred!`, 'Se ve mientras siga fuera.'], falta: [`${el()} no ha confirmado`, html`Estaba<br>aquí`, 'Su última posición, hasta que confirme.'], lejos: [`${el()} se ha movido`, html`Ahí está.<br>¡Corred!`, 'Tenía que estarse en su sitio.'] }[v];
      return conMapa(html`<div class="cz-alarma">${etq(a)}<div class="dp cz-m48">${b}</div><p>${c} Cierre en ${reloj(toca(k))}.</p></div>${apuros()}`, html`${ultimaFoto()}${tengo}`, 'pillado');
    }
    return conMapa(html`${cuentaAtras(html`<div class="cz-dcha">${etq('Vale ahora')}<div class="dp cz-m46 oro">${valor(k, d().n)}</div><small>puntos</small></div>`)}${apuros()}`, html`${ultimaFoto()}${tengo}`);
  }
  const cerrando = () => conMapa(html`<div class="cz-cerrando">${etq(`Cierre ${cierre.a.n} de ${d().n}`, 'oro')}<div class="dp cz-m84">Cerrando</div><p>La zona se queda en ${geo.medida(cierre.a.r * 2)}</p></div>`, html`<div class="cz-panel fila"><div class="crece">${etq('Vale ahora')}<div class="dp cz-m40 oro">${valor(cierre.a.n - 1, d().n)} <small>→</small> ${valor(cierre.a.n, d().n)}</div></div></div>`, 'cerrando');

  function resultado() {
    const como = d().como, S = d().sumas ?? {}, tot = d().puntos ?? {}, o = el(), n = d().n;
    const [t, x] = { encontrado: ['Encontrado', `${d().quien === yo ? 'Has dado' : `${nombre(d().quien)} ha dado`} con ${o === 'Tú' ? 'tu escondite' : o}${d().k ? ` en el cierre ${d().k}` : ' antes del primer cierre'}.`], escapado: ['Ha escapado', `${o === 'Tú' ? 'Has aguantado' : `${o} ha aguantado`} los ${n} cierres.`], nula: ['Ronda nula', `${o === 'Tú' ? 'No has confirmado' : `${o} no ha confirmado`} dos cierres seguidos. No puntúa nadie.`],
      abandona: ['Se acabó', `${o === 'Tú' ? 'Has salido' : `${o} ha salido`} de la partida. No puntúa nadie.`], parada: ['Parada', 'Se ha parado para todos. No cuenta para los puntos.'] }[como] ?? ['Final', ''];
    const orden = Object.keys(tot).sort((a, b) => (S[b] ?? 0) - (S[a] ?? 0) || tot[b] - tot[a]), dm = d().metros;
    const arriba = html`<div class="cz-panel">${etq(`Ronda ${s.ronda} · minuto ${d().minuto ?? 0}`)}<div class="dp cz-m60${como === 'escapado' ? ' oro' : ''}">${t}</div><p>${x}${dm > 20 ? ` Recorrido: ${geo.medida(dm)}.` : ''}</p></div>`;
    const lista = html`<div class="cz-panel cz-puntos-l">${orden.map((u) => html`<div>${caraDe(u, 34)}<b class="crece">${nombre(u)}</b><small>${tot[u]} en total</small><span class="dp${S[u] ? ' oro' : ''}">${S[u] ? `+${S[u]}` : '0'}</span></div>`)}</div>`;
    const pie = jefe() ? html`${grande('Siguiente ronda', { a: 'siguiente', i: 'otra', no: ocupado || s.dentro.length < 2 })}<button type="button" class="cz-texto" data-cz="otra">Cambiar los ajustes</button>` : html`<p class="cz-espera">Esperando a que ${gente.nombreDe(s.creador)} siga…</p>`;
    return mi.recorrido ? conMapa(arriba, html`${lista}${pie}`, 'final') : hoja(cab('La caza'), html`${arriba}${lista}`, pie);
  }
  function pantalla() {
    if (fallo) return suelta('No se puede entrar', fallo, aJuegos);
    if (s && !datos.viva(s)) return suelta('Se acabó', 'La sala se ha cerrado.', aJuegos);
    if (!s) return suelta(esperar('', 'Entrando en la sala'));
    if (!s.dentro.includes(yo)) return entrado ? suelta('Has salido', s.estado === 'jugando' ? 'Puedes volver mientras dure la partida.' : 'Puedes volver a entrar.', grande('Volver a la sala', { a: 'entrar', no: ocupado })) : suelta(esperar('', 'Entrando en la sala'));
    if (l.vista === 'permiso') return pedirPermiso();
    if (s.estado === 'esperando') return l.vista === 'zona' && jefe() ? zona() : l.vista === 'ajustes' ? ajustes() : sala();
    if (d().fase === 'resultado') return l.celebra ? cazador() : resultado();
    if (!d().juegan?.includes(yo)) return suelta('Entras en la ronda siguiente', 'Hay una caza en marcha.');
    if (mi.perdida) return suelta('La ronda se ha perdido', 'El servidor se ha reiniciado.', jefe() ? grande('Parar y empezar otra', { a: 'parar-ya', no: ocupado }) : html`<p class="cz-espera">Quien lleva la sala puede empezar otra.</p>`);
    if (permiso === false) return pedirPermiso();
    if (!mi.circulo) return suelta(esperar('', 'Preparando la partida'));
    if (d().fase === 'escondiendo') return escondiendo();
    if (cierre?.viva && !(soyEl() && d().visible)) return cerrando();
    return soyEl() ? escondido() : cazador();
  }

  // ---------- Pintar
  const PUNTO = (t) => html`<i></i>${t && html`<span>${t}</span>`}`;
  function enMapa() {
    const p = [], z = mi.zona, sitio = mi.salida && { id: 'salida', ...mi.salida, clase: 'salida', html: PUNTO('SALIDA') }, yoP = yoEstoy && { id: 'yo', ...yoEstoy, clase: `yo${sinGps ? ' vieja' : ''}${soyEl() ? ' oculto' : ''}${soyEl() && d().visible ? ' mal' : ''}`, html: PUNTO('TÚ') };
    if (s.estado === 'esperando') {
      const Z = l.vista === 'zona' ? l.z : z && { ...z, sal: mi.salida };
      if (!Z) return {};
      const c = { lat: Z.lat, lng: Z.lng, r: Z.r }; p.push({ id: 'salida', ...Z.sal, clase: `salida${l.vista === 'zona' ? ' coge' : ''}`, html: PUNTO('SALIDA') });
      if (l.vista === 'zona') p.push({ id: 'centro', ...c, clase: 'asa centro coge', html: icz('centra', 24) }, { id: 'borde', ...geo.mueve(c, c.r * 0.92, -c.r * 0.39), clase: 'asa coge', html: ic('corro', 18) });
      return { circulo: c, puntos: p };
    }
    if (d().fase === 'resultado') {
      const R = mi.recorrido ?? [], f = R.at(-1), L = mi.circulos ?? [];
      if (R[0]) p.push({ id: 'ini', lat: R[0][0], lng: R[0][1], clase: 'arranque', html: icz('bandera', 14) });
      if (f) p.push({ id: 'fin', lat: f[0], lng: f[1], clase: 'cara', html: html`${caraDe(d().oculto, 40)}${d().como === 'encontrado' && caraDe(d().quien, 30)}` });
      return { circulo: L.at(-1), viejos: L.slice(0, -1), recorrido: R, puntos: p };
    }
    if (d().fase === 'escondiendo') { p.push(sitio, yoP); return { circulo: mi.circulo, blanco: true, puntos: p }; }
    if (!soyEl() && mi.punto && d().visible) p.push({ id: 'el', ...mi.punto, clase: 'cara presa', html: caraDe(d().oculto, 46) });
    p.push(yoP);
    if (cierre?.viva) return { circulo: cierre.ahora, prox: cierre.fase < 2 ? cierre.a : null, banda: cierre.banda, viejos: cierre.fase >= 1 ? [cierre.de] : [], puntos: p };
    return { circulo: circulo(), prox: mi.prox && mi.prox.n > (circulo()?.n ?? 0) ? mi.prox : null, puntos: p };
  }
  // Lo que tiene que caber: circulo, mi punto (si no esta en la otra punta) y el suyo. Los paneles no lo tapan.
  function encuadrar(ms = 500) {
    const v = $v.querySelector('.cz-juego'), mini = !v, M = enMapa();
    if (!M.circulo && !M.puntos?.length) return;
    const caja = mapa.el.getBoundingClientRect(), arriba = v?.querySelector('.cz-arriba').getBoundingClientRect().bottom ?? caja.top, abajo = v?.querySelector('.cz-abajo').getBoundingClientRect().top ?? caja.bottom;
    const L = [M.circulo, ...(M.puntos ?? []).filter((x) => x?.id && !['borde', 'centro'].includes(x.id) && !(x.id === 'yo' && (d().fase === 'resultado' || (M.circulo && geo.metros(x, M.circulo) > 6000))))];
    if (M.recorrido?.length) L.push(...M.recorrido.map(([lat, lng]) => ({ lat, lng })));
    mapa.encuadra(L, mini ? { top: 14, bottom: 14, left: 14, right: 14 } : { top: arriba - caja.top + 26, bottom: caja.bottom - abajo + 24, left: 26, right: 26 }, ms);
  }
  let medido = '';
  function dibujar() {
    if (!vivo || !C) return;
    if ($v.querySelector('.viendo') && s && `${s.estado}/${s.ronda}/${d().fase}` === clave) return pintaMapa();
    const k = s ? `${s.estado}/${s.ronda}/${d().fase ?? ''}` : '';
    if (k !== clave) cambiaFase(k);
    const h = String(pantalla());
    if (h !== antesH) {
      const c = $v.querySelector('[data-c]')?.value, foco = document.activeElement?.matches?.('[data-c]'), y = $v.querySelector('.cz-puntos-l')?.scrollTop, cred = $v.querySelector('.cz-credito')?.open;
      antesH = h; mapa.el.remove(); $v.innerHTML = h;
      const S = $v.querySelector('[data-mapa]'); S?.append(mapa.el); mapa.el.classList.toggle('mini', S?.dataset.mapa === 'mini');
      const nuevo = $v.querySelector('[data-c]'); if (nuevo) { nuevo.value = c ?? l.codigo ?? ''; cajas(); if (foco || c === undefined) nuevo.focus({ preventScroll: true }); }
      if (y) $v.querySelector('.cz-puntos-l')?.scrollTo(0, y);
      const cr = $v.querySelector('.cz-credito'); if (cr) { cr.open = l.credito ??= 'si'; if (cred === false || l.credito === 'no') cr.open = false; }
      const b = $v.querySelector('[data-codigo]'); if (b) mantenerPulsado(b, () => html`<span class="cz-etq">Tu código</span><strong class="dp">${mi.codigo ?? '····'}</strong><small>Enséñalo solo a quien te pille. Suelta para taparlo.</small>`);
      relojes();
    }
    pintaMapa();
  }
  function pintaMapa() {
    if (!s || !$v.contains(mapa.el)) return;
    mapa.pinta(enMapa());
    // Se vuelve a encuadrar si cambian los paneles, el circulo o si me salgo de lo que se ve.
    const v = $v.querySelector('.cz-juego'), A = v?.querySelector('.cz-arriba').offsetHeight ?? 0, B = v?.querySelector('.cz-abajo').offsetHeight ?? 0, c = enMapa().circulo, M = `${mapa.el.clientWidth}/${mapa.el.clientHeight}/${A}/${B}/${s.estado}/${d().fase}/${l.vista}/${s.estado === 'jugando' && !cierre?.viva ? c?.r : ''}/${!!mi.punto}/${!!yoEstoy}`;
    if (M !== medido) { const nuevo = !mapa.tiene() || medido.split('/')[5] !== M.split('/')[5]; medido = M; if (!movido) encuadrar(nuevo ? 0 : 500); return; }
    if (movido || cierre?.viva || l.vista === 'zona') return;
    const q = enMapa().puntos?.find((x) => x?.id === 'el') ?? yoEstoy;
    if (q && v) { const p = mapa.a(q), W = mapa.el.clientWidth, H = mapa.el.clientHeight; if (p.x < 18 || p.x > W - 18 || p.y < A + 10 || p.y > H - B - 10) if (Date.now() - (l.enc ?? 0) > 2500) { l.enc = Date.now(); encuadrar(); } }
  }
  function cambiaFase(k) {
    const antes = clave, l0 = l; clave = k; movido = false; medido = ''; desde = Date.now();
    l = { vista: s?.estado === 'esperando' && antes.startsWith('esperando') ? l0.vista : undefined, credito: l0.credito, celebra: d().fase === 'resultado' ? l0.celebra : undefined, permisoVisto: l0.permisoVisto };
    if (!antes || antes.split('/')[1] !== k.split('/')[1]) { cierre = null; visto = null; marcas = new Set(); fotos = new Map(); lecturas = []; porMandar = []; soloFoto = new Set(); avisoSalida = null; bajada = null; }
    if (antes && s?.estado === 'jugando') vibrar(d().fase === 'buscando' ? 400 : 120);
    ubicar();
    if (s?.estado === 'jugando' && d().fase !== 'resultado') bajar();
  }

  // ---------- Ubicacion: solo con la partida en marcha
  async function ubicar() {
    if (!enMarcha()) { parar?.(); parar = null; lecturas = []; porMandar = []; if (s?.estado === 'jugando') yoEstoy = null; sinGps = false; return; }
    if (parar) return;
    parar = () => {}; // mientras se mira el permiso
    permiso = await geo.permitida();
    if (!vivo || !enMarcha()) { parar = null; return; }
    if (!permiso) { parar = null; return dibujar(); }
    parar = geo.seguir({
      nueva(x) {
        sinGps = false; yoEstoy = { lat: x.lat, lng: x.lng, prec: x.prec, llego: ahora() };
        const y = { ...x, lat: +x.lat.toFixed(6), lng: +x.lng.toFixed(6), en: Math.round(x.en + ahora() - Date.now()) };
        lecturas = [...lecturas, { ...y, llego: Date.now() }].slice(-12);
        if (soyEl()) porMandar = [...porMandar, y].slice(-180);
        l.primera ??= Date.now(); dibujar();
      },
      falla(q) { if (q === 'permiso') { permiso = false; l.negado = true; parar?.(); parar = null; } else sinGps = true; dibujar(); },
    });
    dibujar();
  }
  // Lo del escondido: cada 5 segundos si esta cerca del borde y cada 10 si no.
  async function mandar() {
    if (!soyEl() || !enMarcha() || mandando || confirmando || !porMandar.length || !enPrimerPlano()) return;
    const c = circulo(), cerca = d().visible || !c || !yoEstoy || geo.metros(yoEstoy, c) > c.r - 60;
    if (Date.now() - mandado < (cerca ? 5e3 : 10e3)) return;
    mandando = true; mandado = Date.now();
    const van = porMandar, r = s.ronda; porMandar = [];
    const e = await C.callado('punto', { p: van.map(({ lat, lng, prec, en }) => ({ lat, lng, prec, en })) }, r);
    if (e?.red && s.ronda === r) porMandar = [...van, ...porMandar].slice(-180);
    mandando = false;
  }
  async function confirma(aMano = false) {
    if (confirmando || !tocaConfirmar() && !aMano) return;
    const buenas = lecturas.filter((x) => Date.now() - x.llego < 12e3 && (aMano || x.prec <= 60));
    // Con dos lecturas se sabe si esta fuera sin fiarse de una mala; si no llegan, con lo que haya.
    if (!buenas.length || (buenas.length < 2 && !aMano && Date.now() - (l.primera ?? Date.now()) < 5e3)) { if (aMano) aviso('Aún no hay señal de GPS.'); return; }
    if (!aMano && Date.now() - ultimoIntento < 3e3) return;
    ultimoIntento = Date.now(); confirmando = true; dibujar();
    const e = await C.callado('confirma', { p: buenas.slice(-3).map(({ lat, lng, prec, en }) => ({ lat, lng, prec, en })) }, s.ronda);
    confirmando = false; l.malConf = e ? (e.red ? 'Sin conexión. Se manda en cuanto vuelva.' : e.texto) : undefined;
    if (!e) { vibrar(60); porMandar = []; }
    dibujar();
    // Al llegar desde el aviso, la camara se abre sola (en el iPhone hace falta un toque).
    const n = faltaFoto();
    if (!e && n && pedido() && nativa && (vino || aMano) && !soloFoto.has(n)) { soloFoto.add(n); hacerFoto(); }
  }
  async function hacerFoto() {
    const n = faltaFoto();
    if (!n || enviandoFoto) return;
    let f;
    try { f = await pedirImagen(true); } catch (e) { return aviso(mensaje(e)); }
    if (!f || !vivo) return;
    enviandoFoto = true; dibujar();
    try {
      let b = null;
      for (const [lado, q] of [[1000, 0.72], [800, 0.6], [640, 0.5]]) { b = (await reducir(f, [{ lado }], q))[0].blob; if (b.size < 340e3) break; }
      const foto = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
      let e = null;
      for (let i = 0; i < 6; i++) { e = await C.callado('foto', { n, foto }, s.ronda); if (!e?.red || !vivo) break; await new Promise((ok) => setTimeout(ok, 2500)); }
      if (e) aviso(e.texto); else { vibrar(40); aviso('Foto pista enviada.'); }
    } catch (e) { console.warn(e); aviso('No se ha podido preparar la foto.'); }
    enviandoFoto = false; dibujar();
  }
  async function traerFotos() {
    if (!s?.opciones.foto || soyEl() || !enMarcha()) return;
    const F = d().fotos ?? {}, n = Math.max(0, ...Object.keys(F).filter((k) => F[k]).map(Number));
    if (!n || fotos.has(n) && fotos.get(`en${n}`) === d().foto_en) return;
    fotos.set(n, fotos.get(n) ?? null); fotos.set(`en${n}`, d().foto_en);
    try { const f = await datos.fotoPista(id, n); if (f) { fotos.set(n, f); dibujar(); } else fotos.delete(n); } catch { fotos.delete(n); }
  }
  async function bajar() {
    const z = mi.zona;
    if (bajada || !z) return;
    bajada = { p: 0, faltan: null };
    const intenta = async () => { const f = await bajarZona(z, (a, b) => { const p = Math.round(a / b * 100); if (p - bajada?.p >= 5 || p === 100) { bajada.p = p; if (d().fase === 'escondiendo') dibujar(); } }); if (bajada) bajada.faltan = f; dibujar(); return f; };
    for (let i = 0; i < 5 && vivo && await intenta() > 0; i++) await new Promise((ok) => setTimeout(ok, 15e3));
  }

  // ---------- El momento del cierre
  function cerrar(de, a) {
    if (cierre?.a.n >= a.n) return;
    const t0 = performance.now(), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches || !enPrimerPlano();
    cierre = { de, a, ahora: de, fase: 0, banda: 0, viva: !quieto };
    if (quieto) { antesH = ''; return dibujar(); }
    vibrar(300); movido = false; dibujar();
    const paso = (t) => {
      if (!vivo || !cierre?.viva) return;
      const ms = t - t0;
      if (ms < 400) cierre.banda = ms / 400;
      else if (ms < 2000) {
        if (!cierre.fase) { cierre.fase = 1; mapa.encuadra([a, geo.metros(yoEstoy ?? a, a) < a.r * 3 ? yoEstoy : null], margen(), 1600); }
        const x = (ms - 400) / 1600, q = x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;
        cierre.banda = 1 - q; cierre.ahora = { lat: de.lat + (a.lat - de.lat) * q, lng: de.lng + (a.lng - de.lng) * q, r: de.r + (a.r - de.r) * q };
      } else if (ms < 2300) { if (cierre.fase < 2) { cierre.fase = 2; cierre.ahora = a; $v.querySelector('.cz-juego')?.classList.add('destello'); vibrar(80); } }
      else { cierre.viva = false; medido = ''; return dibujar(); }
      if ($v.contains(mapa.el)) mapa.pinta(enMapa());
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  const margen = () => { const v = $v.querySelector('.cz-juego'), c = mapa.el.getBoundingClientRect(); return v ? { top: v.querySelector('.cz-arriba').getBoundingClientRect().bottom - c.top + 26, bottom: c.bottom - v.querySelector('.cz-abajo').getBoundingClientRect().top + 24, left: 26, right: 26 } : { top: 14, bottom: 14, left: 14, right: 14 }; };
  const unaVez = (k, f) => { if (!marcas.has(k)) { marcas.add(k); f(); } };
  function relojes() {
    const t = ahora();
    for (const e of $v.querySelectorAll('[data-hasta]')) {
      const h = +e.dataset.hasta, x = { mm: () => mmss(h - t), m: () => corto(h - t), hace: () => haceCuanto(Math.max(0, t - h)), desde: () => corto(t - h) }[e.dataset.f]();
      if (e.textContent !== x) e.textContent = x;
    }
    for (const e of $v.querySelectorAll('[data-rueda]')) e.style.strokeDashoffset = String(333 * (1 - Math.min(1, Math.max(0, (e.dataset.rueda - t) / 60e3))));
  }
  // Cinco veces por segundo: los relojes, lo que toca a cada hora y lo que manda el escondido.
  function tic() {
    if (!vivo || !C || !s) return;
    relojes();
    if (!enMarcha()) return;
    const t = ahora(), D = d();
    if (D.fase === 'escondiendo') { if (t > D.hasta) unaVez(`e${Math.floor((t - D.hasta) / 3000)}`, () => setTimeout(C.refrescar, Math.random() * 800)); }
    else {
      const k = mi.circulo?.n ?? D.k, h = toca(k), q = h - t;
      if (k < D.n) {
        if (soyEl() && q < 60e3) unaVez(`p${k}`, () => setTimeout(C.refrescar, 200));
        if (q < 9.8e3 && !(mi.prox?.n > k)) unaVez(`x${k}/${Math.floor(q / 2500)}`, () => setTimeout(C.refrescar, Math.random() * 1200));
        if (q < 10e3 && q > 0) unaVez(`v${k}`, () => { vibrar(200); dibujar(); });
        if (q <= 0 && mi.prox?.n === k + 1) { const de = mi.circulo, a = mi.prox; if (q > -6e3) cerrar(de, a); else if (!(cierre?.a.n >= a.n)) cierre = { de, a, viva: false }; }
      }
      if (q < -500) unaVez(`f${k}/${Math.floor(-q / 3000)}`, () => setTimeout(C.refrescar, Math.random() * 1200));
      // Mientras se le ve, su punto se pide cada 5 segundos.
      if (!soyEl() && D.visible) unaVez(`s${Math.floor(t / 5000)}`, () => setTimeout(C.refrescar, Math.random() * 1000));
      confirma();
    }
    mandar();
  }
  const latido = setInterval(tic, 200);

  function cambia() {
    const vis = d().visible;
    ({ s, mi, fallo, entrado, ocupado } = C);
    if (!s) return dibujar();
    if (vis !== d().visible) { desdeVisible = ahora(); if (d().visible) { vibrar(500); movido = false; } }
    // Un circulo nuevo que no se vio venir (sin red o recien abierto): se cierra igual si acaba de pasar.
    const c = mi.circulo;
    if (c && visto && c.n === visto.n + 1 && !(cierre?.a.n >= c.n) && ahora() - (d().empieza + c.n * d().cada) < 5e3) cerrar(visto, c);
    if (c) visto = c;
    if (cierre && c && c.n > cierre.a.n) cierre = null;
    if (d().salio && d().salio.u !== yo && ahora() - d().salio.en < 8e3) unaVez(`sal${d().salio.en}`, () => { avisoSalida = d().salio.u; setTimeout(() => { avisoSalida = null; dibujar(); }, 8e3); });
    if (s.estado === 'esperando' && IPHONE && s.dentro.includes(yo) && !d().iphone?.includes(yo)) unaVez('soy', () => C.callado('soy', { iphone: true }, null));
    if (s.estado === 'esperando' && jefe() && s.dentro.includes(yo) && !s.opciones.sitio) unaVez('sitio', salidaDeSerie);
    if (pedido() !== l.pide) { l.pide = pedido(); l.luego = false; l.malConf = undefined; if (l.pide && !marcas.has(`pi${l.pide}`)) { marcas.add(`pi${l.pide}`); if (soyEl()) vibrar(500); } }
    dibujar(); traerFotos();
    if (enMarcha() && !bajada) bajar();
    if (enMarcha() && !parar && permiso !== false) ubicar();
  }
  // La salida, de serie, donde esta quien crea la sala. Solo si ya dio permiso: si no, se le explica al colocarla.
  async function salidaDeSerie() {
    if (!(await geo.permitida())) return;
    try { const x = await geo.una(); if (!vivo || s.opciones.sitio) return; const r = MODOS[s.opciones.modo][3]; await C.callado('zona', { lat: x.lat, lng: x.lng, nombre: '', zlat: x.lat, zlng: x.lng, zr: r }, null); const n = await nombreDe(x); if (vivo && n && s.estado === 'esperando' && !mi.salida?.nombre && l.vista !== 'zona' && mi.zona?.lat === mi.salida?.lat) await C.callado('zona', { lat: mi.salida.lat, lng: mi.salida.lng, nombre: n, zlat: mi.zona.lat, zlng: mi.zona.lng, zr: mi.zona.r }, null); } catch { /* la coloca a mano */ }
  }
  async function abrirZona() {
    l.vista = 'zona'; movido = false; medido = '';
    if (mi.zona) { l.z = { lat: mi.zona.lat, lng: mi.zona.lng, r: mi.zona.r, sal: { lat: mi.salida.lat, lng: mi.salida.lng }, nombre: mi.salida.nombre, puesto: !!mi.salida.nombre }; dibujar(); return bautiza(); }
    if (!(await geo.permitida()) && !l.permisoVisto) { l.vista = 'permiso'; l.tras = 'zona'; return dibujar(); }
    dibujar();
    try { const x = await geo.una(); ponZona(x); } catch { if (l.vista === 'zona' && !l.z) ponZona({ lat: 43.5414, lng: -5.6622 }); aviso('No se ha podido saber dónde estás. Colócala en el mapa.'); }
  }
  function ponZona(x) { if (l.vista !== 'zona' || l.z) return; l.z = { lat: x.lat, lng: x.lng, r: MODOS[s.opciones.modo][3], sal: { lat: x.lat, lng: x.lng }, nombre: '' }; dibujar(); bautiza(); }
  // Le pone el nombre de la calle o el sitio mas cercano, si no lo han escrito.
  let tB = 0;
  const bautiza = () => {
    clearTimeout(tB);
    if (!l.z || l.z.puesto) return;
    tB = setTimeout(async () => { const z = l.z, p = z?.sal; if (!vivo || !z) return; const n = await nombreDe(p).catch(() => ''); if (vivo && n && l.z === z && !z.puesto && z.sal === p) { z.nombre = n; dibujar(); } }, 500);
  };

  async function salir() {
    if (l.vista && l.vista !== 'permiso') { l.vista = l.vista === 'zona' && l.tras2 ? 'ajustes' : undefined; l.z = null; medido = ''; return dibujar(); }
    if (l.vista === 'permiso' || l.codigo !== undefined) { l.vista = undefined; l.codigo = l.mal = undefined; if (enMarcha() && permiso === false) { /* sigue abajo */ } else return dibujar(); }
    if (s && datos.viva(s) && s.dentro.includes(yo)) {
      const t = !enMarcha() ? 'Puedes volver a entrar desde Juegos.' : soyEl() ? 'Dejas de compartir tu ubicación al momento y se acaba la ronda para todos.' : 'La partida sigue sin ti. Puedes volver desde Juegos.';
      if (!(await confirmar(enMarcha() ? 'Salir de la partida' : 'Salir de la sala', t, 'Salir', { oscura: true }))) return;
      parar?.(); parar = () => {}; porMandar = []; lecturas = [];
      try { await datos.salir(id); } catch (x) { console.warn(x); }
    }
    volver('#/juegos');
  }
  async function comprobar() {
    const c = ($v.querySelector('[data-c]')?.value ?? '').trim().toUpperCase();
    if (c.length !== 4) return aviso('Son cuatro caracteres.');
    if (mi.espera && mi.espera > ahora()) return aviso('Espera a que pase el minuto.');
    document.activeElement?.blur();
    if (!(await C.jugar('codigo', { c }, s.ronda))) return;
    if (d().fase === 'resultado') { if (d().como === 'encontrado' && d().quien === yo) { l.celebra = c; vibrar(600); } }
    else { l.mal = c; vibrar(300); }
    antesH = ''; dibujar();
  }
  const personas = async (titulo, no) => elegir({ titulo, oscura: true, opciones: s.dentro.filter((u) => u !== no).map((u) => ({ id: u, nombre: nombre(u) })) });
  const cuantos = (titulo, l2) => elegir({ titulo, oscura: true, opciones: l2.map((n) => ({ id: String(n), nombre: `${n} minutos` })) });
  const HACE = {
    reglas: () => verReglas('caza'), sala: () => { l.vista = undefined; dibujar(); }, ajustes: () => { l.vista = 'ajustes'; medido = ''; movido = false; dibujar(); },
    zona: () => { l.tras2 = l.vista === 'ajustes'; abrirZona(); }, 'zona-mano': () => ponZona({ lat: 43.5414, lng: -5.6622 }),
    async elegir() { const u = await personas('Quién se esconde'); if (u) C.jugar('opciones', { oculto: u }); },
    async min() { const n = await cuantos('Cuánto dura', [10, 15, 20, 25, 30, 40, 45, 60, 75, 90]); if (n) C.jugar('opciones', { modo: 'medida', min: +n }); },
    async cada() { const n = await cuantos('Cada cuánto se cierra', [2, 3, 4, 5, 6, 7, 8, 10, 12, 15].filter((x) => x < s.opciones.min / 4)); if (n) C.jugar('opciones', { modo: 'medida', cada: +n }); },
    async nombre() { await pedirDatos({ titulo: 'Nombre de la salida', campos: [{ id: 'n', nombre: 'Cómo se llama', valor: l.z.nombre, max: 60 }], alEnviar: (f) => { l.z.nombre = String(f.n ?? '').trim(); l.z.puesto = true; dibujar(); } }); },
    async usar() { const z = l.z; if (await C.jugar('zona', { lat: z.sal.lat, lng: z.sal.lng, nombre: z.nombre, zlat: z.lat, zlng: z.lng, zr: Math.round(z.r) })) { l.vista = l.tras2 ? 'ajustes' : undefined; l.z = null; medido = ''; dibujar(); } },
    empezar: () => C.jugar('empezar'), entrar: () => C.entrar(),
    async permitir() {
      pidiendoPermiso = true; dibujar();
      try { await geo.una(15e3); permiso = true; l.negado = false; } catch (e) { permiso = e.message !== 'permiso'; l.negado = !permiso; }
      pidiendoPermiso = false;
      if (permiso) { l.vista = undefined; if (l.tras === 'zona') { l.tras = null; l.permisoVisto = true; return abrirZona(); } ubicar(); }
      dibujar();
    },
    salida: () => C.jugar('salida', {}, s.ronda),
    async escondido() { const p = lecturas.slice(-3).map(({ lat, lng, prec, en }) => ({ lat, lng, prec, en })); if (!p.length) return aviso('Aún no hay señal de GPS.'); await C.jugar('escondido', { p }, s.ronda); },
    confirmar: () => confirma(true), foto: hacerFoto, luego: () => { l.luego = true; dibujar(); },
    centrar: () => { movido = false; dibujar(); encuadrar(); },
    tengo: () => { l.codigo = ''; l.mal = undefined; dibujar(); $v.querySelector('[data-c]')?.focus(); }, comprobar, mapa: () => { l.mal = l.codigo = undefined; dibujar(); }, 'otra-vez': () => { l.mal = undefined; l.codigo = ''; dibujar(); $v.querySelector('[data-c]')?.focus(); },
    final: () => { l.celebra = undefined; dibujar(); },
    'ver-foto': () => { const n = Math.max(0, ...Object.keys(d().fotos).filter((k) => d().fotos[k]).map(Number)); if (fotos.get(n)) { l.foto = fotos.get(n); dibujar(); } else traerFotos(); }, 'cerrar-foto': () => { l.foto = null; dibujar(); },
    async parar() { if (await confirmar('¿Parar la partida para todos?', `Se acaba ya en los ${s.dentro.length} móviles. No cuenta para los puntos.`, 'Parar para todos', { oscura: true })) C.jugar('parar', {}, s.ronda); }, 'parar-ya': () => C.jugar('parar', {}, s.ronda),
    async siguiente() { let u = null; if (s.opciones.quien === 'elegir') { u = await personas('Quién se esconde ahora', d().oculto); if (!u) return; } C.jugar('siguiente', { oculto: u }, s.ronda); },
    otra: () => C.jugar('otra', {}, s.ronda),
  };
  const cajas = () => { const c = $v.querySelector('[data-c]'); if (!c) return; for (const e of $v.querySelectorAll('[data-caja]')) { const i = +e.dataset.caja; e.textContent = c.value[i] ?? ''; e.classList.toggle('ahora', i === Math.min(c.value.length, 3)); } };
  const pulsar = async (e) => {
    const q = (x) => e.target.closest(x);
    if (q('.cz-credito a')) return;
    if (q('[data-volver]')) return salir();
    if (!s) return;
    const a = q('[data-cz]'), p = q('[data-pon]'), lado = q('[data-lado]'), ac = q('[data-ac]');
    if (a && !a.disabled) return HACE[a.dataset.cz]?.();
    if (p) return C.jugar('opciones', JSON.parse(p.dataset.pon));
    if (lado) { const u = lado.dataset.lado; return C.jugar('opciones', { lados: { ...s.opciones.lados, [u]: 1 - (s.opciones.lados?.[u] ?? 0) } }); }
    if (ac) { const [t, x, si] = (ac.dataset.pregunta ?? '').split('|'); if (!t || await confirmar(t, x, si, { oscura: true, peligro: false })) C.jugar(ac.dataset.ac, JSON.parse(ac.dataset.d ?? '{}')); }
  };
  const escribir = (e) => { if (e.target.matches('[data-c]')) { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); l.codigo = e.target.value; cajas(); if (l.codigo.length === 4) vibrar(15); } };
  const tecla = (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-c]')) { e.preventDefault(); comprobar(); } };
  // El credito del mapa se recoge solo a los 5 segundos; la (i) se queda.
  const plegar = (e) => { if (e.target.matches?.('.cz-credito')) { l.credito = e.target.open ? 'si' : 'no'; if (e.target.open) setTimeout(() => { if (vivo) { l.credito = 'no'; const c = $v.querySelector('.cz-credito'); if (c) c.open = false; } }, 5e3); } };
  // Colocar la zona: se arrastran la salida, el centro y el borde.
  const coger = (e) => {
    const m = e.target.closest('.coge');
    if (!m || l.vista !== 'zona' || !l.z) return;
    e.preventDefault(); m.setPointerCapture(e.pointerId);
    const que = m.dataset.id, z0 = structuredClone(l.z), c = mapa.el.getBoundingClientRect(), p0 = mapa.a(que === 'salida' ? z0.sal : z0), dx = e.clientX - c.left - p0.x, dy = e.clientY - c.top - p0.y;
    const mueve = (x) => {
      const p = mapa.de(x.clientX - c.left - (que === 'borde' ? 0 : dx), x.clientY - c.top - (que === 'borde' ? 0 : dy));
      if (que === 'salida') { l.z.sal = p; if (!z0.puesto) l.z.nombre = ''; } else if (que === 'borde') l.z.r = Math.min(2000, Math.max(150, geo.metros(l.z, p))); else Object.assign(l.z, p);
      const t = $v.querySelector('.cz-m40'); if (t) t.textContent = geo.medida(l.z.r * 2);
      mapa.pinta(enMapa());
    };
    const fin = () => { m.removeEventListener('pointermove', mueve); m.removeEventListener('pointerup', fin); m.removeEventListener('pointercancel', fin); if (que === 'salida') bautiza(); if (geo.metros(l.z, l.z.sal) > 4900) { Object.assign(l.z, z0); aviso('La salida tiene que estar cerca de la zona.'); } antesH = ''; dibujar(); };
    m.addEventListener('pointermove', mueve); m.addEventListener('pointerup', fin); m.addEventListener('pointercancel', fin);
  };
  raiz.addEventListener('click', pulsar); raiz.addEventListener('input', escribir); raiz.addEventListener('keydown', tecla); raiz.addEventListener('tapado', dibujar); raiz.addEventListener('toggle', plegar, true); raiz.addEventListener('pointerdown', coger);
  vestir('caza');
  C = conectar(id, { cambia: () => C && cambia(), falla: aviso });
  dibujar();
  const soltar = mantener(), bajas = [gente.alCambiar(() => { antesH = ''; dibujar(); }), alCambiarPlano((si) => { if (si) { vino = true; lecturas = []; l.primera = undefined; ultimoIntento = 0; setTimeout(() => { vino = false; }, 40e3); } })];
  setTimeout(() => { vino = false; }, 40e3);
  return () => { vivo = false; clearInterval(latido); clearTimeout(tB); parar?.(); mapa.fin(); C.fin(); soltar(); bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); raiz.removeEventListener('keydown', tecla); raiz.removeEventListener('tapado', dibujar); raiz.removeEventListener('toggle', plegar, true); raiz.removeEventListener('pointerdown', coger); };
}
