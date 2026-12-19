// Los campos para responder segun el tipo: tarjetas (opciones), cifra con regla deslizable (numero) y rueda dia/mes/ano (fecha).
// Uso: const c = crearEntrada(el, p, { valor, resultado, alCambiar }); c.valor() da null si no hay nada valido; c.fin() al irse.
import { html, pintar, crudo } from '../../core/html.js';
import { vibrar } from '../../core/ui.js';
import * as datos from './datos.js';
import { NUNCA } from './datos.js';
import { icono, fotoOpcion } from './piezas.js';

export const crearEntrada = (el, p, o) => ({ opcion: opciones, numero, fecha })[p.tipo](el, p, { alCambiar: () => {}, ...o });

// OPCIONES ---------------------------------------------------------------------------
function opciones(el, p, { valor = null, alCambiar }) {
  let v = valor;
  pintar(el, html`<div class="po-opciones" role="radiogroup">${p.opciones.map((_, i) => datos.opcion(p, i)).map((o, i) => html`<button type="button" role="radio" data-op="${i}" aria-checked="${String(i === v)}">
    ${fotoOpcion(o)}<i>${icono('hecho', 16)}</i><b>${o.texto}</b></button>`)}</div>`);
  const pulsar = (e) => {
    const b = e.target.closest('[data-op]');
    if (!b) return;
    v = +b.dataset.op; vibrar(8);
    el.querySelectorAll('[data-op]').forEach((x) => x.setAttribute('aria-checked', String(+x.dataset.op === v)));
    alCambiar(v);
  };
  el.addEventListener('click', pulsar);
  return { valor: () => v, fin: () => el.removeEventListener('click', pulsar) };
}

// NUMERO -----------------------------------------------------------------------------
const numTexto = (n) => (n == null ? '' : String(n).replace('.', ','));
function leerNumero(v) {
  const t = String(v ?? '').trim().replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'), n = Number(t);
  return t !== '' && Number.isFinite(n) && Math.abs(n) < 1e12 ? n : null;
}
// "¿Cuantas canas aguanta...?" -> "canas"
const unidad = (t) => /cu[aá]nt[oa]s\s+(\p{L}+)/iu.exec(t)?.[1]?.toLowerCase() ?? '';
const ANCHO = 26; // px entre rayas
function numero(el, p, { valor = null, resultado, alCambiar }) {
  // pos: donde esta la regla, en pasos (con decimales mientras se arrastra).
  let v = valor, paso = v && Math.abs(v) >= 1000 ? 100 : v && Math.abs(v) >= 200 ? 10 : 1, pos = (v ?? 0) / paso, marco = 0, vivo = true;
  pintar(el, html`<div class="po-numero"><div class="fila"><button type="button" data-mas="-1" aria-label="Menos">${icono('menos', 22)}</button>
      <label><input inputmode="decimal" autocomplete="off" aria-label="${resultado ? 'Resultado' : 'Tu número'}" placeholder="0" value="${numTexto(v)}"><span>${unidad(p.pregunta)}</span></label>
      <button type="button" data-mas="1" aria-label="Más">${icono('mas', 22)}</button></div>
    <div class="po-tarjeta regla" role="slider" tabindex="0" aria-label="Regla"><svg height="76" aria-hidden="true"></svg></div>
    <div class="po-chips saltos" role="group" aria-label="De cuánto en cuánto">${[1, 10, 100, 1000].map((n) => html`<button type="button" data-paso="${n}" aria-pressed="${String(n === paso)}">De ${n.toLocaleString('es-ES')} en ${n.toLocaleString('es-ES')}</button>`)}</div></div>`);
  const $n = el.querySelector('input'), $regla = el.querySelector('.regla'), $svg = $regla.querySelector('svg');
  let W = 358;
  function regla() {
    if (!vivo) return;
    const cerca = Math.round(pos), n = Math.ceil(W / ANCHO / 2) + 1;
    let s = '';
    for (let i = cerca - n; i <= cerca + n; i++) {
      const x = (W / 2 + (i - pos) * ANCHO).toFixed(1), gorda = i % 5 === 0, aqui = i === cerca && v != null;
      s += `<line x1="${x}" x2="${x}" y1="${gorda ? 14 : 22}" y2="44" class="${gorda ? 'g' : ''}"/>`;
      // Las cifras largas no caben en todas las rayas.
      if (gorda || (paso === 1 && Math.abs(cerca) < 90)) s += `<text x="${x}" y="66" class="${aqui ? 'aqui' : ''}">${(i * paso).toLocaleString('es-ES')}</text>`;
    }
    $svg.innerHTML = `${s}<rect x="${W / 2 - 3}" y="2" width="6" height="48" rx="3"/>`;
  }
  const letra = () => { const l = $n.value.length; $n.style.fontSize = `${l < 4 ? 104 : l < 6 ? 72 : l < 9 ? 46 : 30}px`; };
  function poner(n, { mover = true, texto = true } = {}) {
    const cambia = n !== v;
    v = n;
    if (texto) $n.value = numTexto(n);
    if (mover) pos = (n ?? 0) / paso;
    $regla.setAttribute('aria-valuenow', n ?? 0);
    letra(); regla();
    if (cambia) alCambiar(v);
  }
  const aPaso = (x) => Math.round(x) * paso || 0;
  function girar() {
    const n = aPaso(pos);
    if (n !== v) { vibrar(4); poner(n, { mover: false }); } else regla();
  }
  // Al soltar sigue un poco y se para justo en una raya. vel: px por ms.
  function soltar(vel) {
    cancelAnimationFrame(marco);
    const meta = Math.round(pos - (vel * 180) / ANCHO), de = pos, t0 = performance.now(), dura = Math.min(700, 160 + Math.abs(meta - de) * 40);
    const ir = (t) => {
      const k = Math.max(0, Math.min(1, (t - t0) / dura));
      pos = de + (meta - de) * (1 - (1 - k) ** 3);
      girar();
      if (k < 1 && vivo) marco = requestAnimationFrame(ir);
    };
    marco = requestAnimationFrame(ir);
  }
  let x0 = null, p0 = 0, ux = 0, ut = 0, vel = 0;
  $regla.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    cancelAnimationFrame(marco);
    x0 = ux = e.clientX; p0 = pos; ut = e.timeStamp; vel = 0;
    $regla.setPointerCapture(e.pointerId);
  });
  $regla.addEventListener('pointermove', (e) => {
    if (x0 == null) return;
    const dt = e.timeStamp - ut;
    if (dt > 0) vel = 0.6 * vel + (0.4 * (e.clientX - ux)) / dt;
    ux = e.clientX; ut = e.timeStamp;
    if (Math.abs(ux - x0) < 4 && pos === p0) return;
    pos = p0 - (ux - x0) / ANCHO;
    girar();
  });
  const alto = (e) => {
    if (x0 == null) return;
    const toque = pos === p0 && e.type === 'pointerup', caja = $regla.getBoundingClientRect();
    if (toque) { pos = Math.round(pos + (ux - caja.left - caja.width / 2) / ANCHO); girar(); } // un toque lleva a esa raya
    x0 = null;
    soltar(toque || e.timeStamp - ut > 80 ? 0 : vel);
  };
  $regla.addEventListener('pointerup', alto);
  $regla.addEventListener('pointercancel', alto);
  $regla.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
    if (d) { e.preventDefault(); poner(aPaso(pos + d)); }
  });
  const pulsar = (e) => {
    const b = e.target.closest('[data-mas], [data-paso]');
    if (!b) return;
    cancelAnimationFrame(marco); vibrar(8);
    if (b.dataset.paso) {
      paso = +b.dataset.paso; pos = (v ?? 0) / paso;
      el.querySelectorAll('[data-paso]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      return regla();
    }
    poner(Math.round(((v ?? 0) + b.dataset.mas * paso) * 1e4) / 1e4);
  };
  el.addEventListener('click', pulsar);
  $n.addEventListener('input', () => { cancelAnimationFrame(marco); poner(leerNumero($n.value), { texto: false }); });
  $n.addEventListener('focus', () => $n.select());
  const mide = new ResizeObserver(([e]) => { W = e.contentRect.width || W; $svg.setAttribute('width', W); regla(); });
  mide.observe($regla);
  letra(); regla();
  return { valor: () => v, fin() { vivo = false; cancelAnimationFrame(marco); mide.disconnect(); el.removeEventListener('click', pulsar); } };
}

// FECHA ------------------------------------------------------------------------------
const dos = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${String(y).padStart(4, '0')}-${dos(m + 1)}-${dos(d)}`;
const de = (v) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const aIso = (d) => iso(d.getFullYear(), d.getMonth(), d.getDate());
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MIN = 1000, MAX = 9999, ALTO = 44;
const diasDe = (y, m) => new Date(y, m + 1, 0).getDate();
// "3/4/2031" -> "2031-04-03"; null si no es una fecha de verdad.
function leer(t) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  if (!m || +m[3] < MIN) return null;
  const d = new Date(+m[3], m[2] - 1, +m[1], 12);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[1] ? aIso(d) : null;
}
const escrita = (v) => { if (!v || v === NUNCA) return ''; const [y, m, d] = v.split('-'); return `${d}/${m}/${y}`; };
const fechaGrande = (v) => {
  const d = de(v), s = d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
  return `${s[0].toUpperCase()}${s.slice(1)} ${d.getDate()} de ${MESES[d.getMonth()]}, ${d.getFullYear()}`;
};
export const fechaCorta = (v) => { const d = de(v); return `${d.getDate()} de ${MESES[d.getMonth()]}${d.getFullYear() === new Date().getFullYear() ? '' : ` de ${d.getFullYear()}`}`; };
function distancia(v) {
  const n = Math.round((de(v) - de(aIso(new Date()))) / 864e5), a = Math.abs(n);
  if (!n) return 'hoy';
  const t = a === 1 ? '1 día' : a < 365 * 2 ? `${a.toLocaleString('es-ES')} días` : `${Math.floor(a / 365.25 + 0.01)} años`;
  return n > 0 ? `dentro de ${t}` : `hace ${t}`;
}
function sumar(v, anos) {
  const d = de(v), y = d.getFullYear() + anos;
  return y > MAX ? v : iso(y, d.getMonth(), Math.min(d.getDate(), diasDe(y, d.getMonth())));
}
const verano = () => { const h = new Date(), y = h.getFullYear(); return iso(h > new Date(y, 6, 15) ? y + 1 : y, 6, 15); };
const finDeMes = () => { const h = new Date(); return iso(h.getFullYear(), h.getMonth(), diasDe(h.getFullYear(), h.getMonth())); };

function fecha(el, p, { valor = null, resultado, alCambiar }) {
  const hoy = aIso(new Date()), este = new Date().getFullYear();
  let v = valor, mal = false; // v: null, 'nunca' o una fecha
  let [y, m, d] = (v && v !== NUNCA ? v : hoy).split('-').map(Number); // lo que marca la rueda
  m--;
  // De 100 anos atras a 200 adelante; si se escribe uno de fuera, la rueda se mueve a su alrededor.
  let desde = este - 100;
  const centrar = () => { desde = y < este - 100 || y > este + 200 ? Math.max(MIN, Math.min(MAX - 300, y - 150)) : este - 100; };
  centrar();
  const CHIPS = resultado ? [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['nunca', 'No ha pasado / no pasará']]
    : [['mes', 'Este mes'], ['verano', 'En verano'], ['1', '+1 año'], ['5', '+5 años'], ['10', '+10 años'], ['25', '+25 años'], ['nunca', 'Nunca']];
  pintar(el, html`<div class="po-fecha"><div class="dicho" aria-live="polite"><b></b><span></span></div>
    <div class="po-tarjeta rueda"><i></i>${[['d', 'Día'], ['m', 'Mes'], ['y', 'Año']].map(([k, n]) => html`<div class="col ${k}" data-col="${k}" role="listbox" tabindex="0" aria-label="${n}"></div>`)}</div>
    <div class="po-chips">${CHIPS.map(([k, n]) => html`<button type="button" data-chip="${k}" aria-pressed="false">${k === 'nunca' && icono('nunca', 15)}${n}</button>`)}</div>
    <label class="escribe"><span>O escríbela</span><input inputmode="numeric" autocomplete="off" maxlength="10" placeholder="dd/mm/aaaa" value="${escrita(v)}"></label></div>`);
  const cols = Object.fromEntries([...el.querySelectorAll('.col')].map((c) => [c.dataset.col, c])), $t = el.querySelector('.escribe input');
  const listas = { d: () => Array.from({ length: diasDe(y, m) }, (_, i) => i + 1), m: () => MESES, y: () => Array.from({ length: 301 }, (_, i) => desde + i) };
  const sitio = { d: () => d - 1, m: () => m, y: () => y - desde };
  const puestas = {}, mirados = { d: [], m: [], y: [] }, relojes = {};
  function pintarCol(k) {
    const l = listas[k](), clave = `${l[0]}-${l.length}`, c = cols[k];
    if (puestas[k] !== clave) { puestas[k] = clave; pintar(c, crudo(l.map((x) => `<button type="button" role="option" tabindex="-1">${x}</button>`).join(''))); }
    if (!relojes[k] && Math.abs(c.scrollTop - sitio[k]() * ALTO) > 1) c.scrollTop = sitio[k]() * ALTO;
    marcar(k);
  }
  // Las de alrededor se van apagando y girando.
  function marcar(k) {
    const c = cols[k], x = c.scrollTop / ALTO, n = Math.round(x);
    for (const b of mirados[k]) { b.removeAttribute('style'); b.removeAttribute('aria-selected'); }
    mirados[k] = [];
    for (let i = Math.max(0, n - 3); i <= n + 3 && c.children[i]; i++) {
      const b = c.children[i], lejos = i - x;
      b.style.cssText = `opacity:${Math.max(0.1, 1 - Math.abs(lejos) * 0.32).toFixed(2)};transform:perspective(300px) rotateX(${(-lejos * 18).toFixed(1)}deg)`;
      if (i === n) b.setAttribute('aria-selected', 'true');
      mirados[k].push(b);
    }
  }
  function dibujar() {
    for (const k of ['y', 'm', 'd']) pintarCol(k);
    const b = el.querySelector('.dicho b'), s = el.querySelector('.dicho span');
    b.textContent = v === NUNCA ? (resultado ? 'No ha pasado' : 'Nunca') : v ? fechaGrande(v) : mal ? 'Esa fecha no existe' : resultado ? '¿Cuándo fue?' : 'Elige una fecha';
    s.textContent = v === NUNCA ? (resultado ? 'ganan los de «Nunca»' : 'no pasará') : v ? distancia(v) : 'mueve la rueda';
    el.firstElementChild.classList.toggle('nunca', v === NUNCA);
    el.querySelector('[data-chip=nunca]').setAttribute('aria-pressed', String(v === NUNCA));
  }
  function poner(n, { texto = true } = {}) {
    const cambia = n !== v;
    v = n; mal = false;
    if (n && n !== NUNCA) { [y, m, d] = n.split('-').map(Number); m--; centrar(); }
    if (texto) $t.value = escrita(n);
    dibujar();
    if (cambia) alCambiar(v);
  }
  // Al pararse una columna se lee lo que ha quedado en medio.
  function leerCol(k) {
    const c = cols[k], n = Math.max(0, Math.min(c.children.length - 1, Math.round(c.scrollTop / ALTO)));
    if (n === sitio[k]()) return;
    if (k === 'd') d = n + 1; else if (k === 'm') m = n; else y = desde + n;
    d = Math.min(d, diasDe(y, m));
    vibrar(6);
    poner(iso(y, m, d));
  }
  for (const [k, c] of Object.entries(cols)) {
    c.addEventListener('scroll', () => { marcar(k); clearTimeout(relojes[k]); relojes[k] = setTimeout(() => { relojes[k] = 0; leerCol(k); }, 110); }, { passive: true });
    c.addEventListener('keydown', (e) => {
      const s = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 }[e.key];
      if (s) { e.preventDefault(); c.scrollTop = (sitio[k]() + s) * ALTO; }
    });
  }
  const pulsar = (e) => {
    const b = e.target.closest('.col button, [data-chip]');
    if (!b) return;
    const k = b.dataset.chip;
    vibrar(8);
    for (const c in relojes) { clearTimeout(relojes[c]); relojes[c] = 0; }
    if (!k) {
      const c = b.closest('.col'), i = [...c.children].indexOf(b);
      // La que ya esta en medio tambien se puede tocar: asi se elige la de hoy sin mover nada.
      if (i === sitio[c.dataset.col]()) poner(iso(y, m, d)); else c.scrollTo({ top: i * ALTO, behavior: 'smooth' });
      return;
    }
    if (k === 'nunca') return poner(v === NUNCA ? null : NUNCA);
    const ayer = new Date();
    ayer.setDate(ayer.getDate() - 1);
    poner({ hoy, ayer: aIso(ayer), mes: finDeMes(), verano: verano() }[k] ?? sumar(v && v !== NUNCA ? v : hoy, +k));
  };
  el.addEventListener('click', pulsar);
  // Escribiendo: pone las barras solas y, en cuanto la fecha esta completa, la elige.
  $t.addEventListener('input', (e) => {
    let t = $t.value.replace(/[.\-\s]/g, '/').replace(/[^\d/]/g, '').replace(/\/+/g, '/');
    if (/^\d{3,8}$/.test(t)) t = [t.slice(0, 2), t.slice(2, 4), t.slice(4)].filter(Boolean).join('/');
    if (!e.inputType?.startsWith('delete') && /^(\d{2}|\d{1,2}\/\d{2})$/.test(t)) t += '/';
    if (t !== $t.value) $t.value = t;
    poner(leer(t), { texto: false });
    if (!v && /\/\d{4}$/.test(t)) { mal = true; dibujar(); }
  });
  dibujar();
  return { valor: () => v, fin() { Object.values(relojes).forEach(clearTimeout); el.removeEventListener('click', pulsar); } };
}
