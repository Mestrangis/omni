// Dados (d4 a d20, mezclables, seis estilos) y moneda, en 3D con fisica. Sin WebGL, animacion 2D.
// three.js y la fisica se cargan solo aqui (tres/motor.js).
import { html, pintar, crudo } from '../../core/html.js';
import { hace, aviso } from '../../core/ui.js';
import { volver } from '../../app.js';
import { cabecera, alAzar, icono } from './piezas.js';
import { hayWebGL, golpe, golpeFinal } from './tres/motor.js';
import { sortearMoneda, planGrados } from './tres/sorteo.js';
import { TIPOS, ESTILOS, estilo as estiloDe, icono2D, caras } from './tres/dados-estilos.js';
import { svg as caraMoneda, CANTO } from './tres/moneda-caras.js';
import { escuchar, permitir, pidePermiso, haySensor, esIOS } from './tres/agitar.js';
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';
import { reemplazar } from '../../core/rutas.js';
import * as fisicaApp from './fisica-app.js';
import { segunAncho } from '../../core/pc.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const MAX = 10;
// Preferencias y ultimas tiradas: se guardan en este movil.
const CLAVE = 'azar-dados';
function leerPref() {
  try { return { cuenta: { d6: 2 }, estilo: 'marfil', ultimas: [], monedas: [], agitar: true, ...JSON.parse(localStorage.getItem(CLAVE)) }; }
  catch { return { cuenta: { d6: 2 }, estilo: 'marfil', ultimas: [], monedas: [], agitar: true }; }
}
const guardarPref = (p) => { try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch { /* sin espacio */ } };

const formula = (cuenta) => TIPOS.filter((t) => cuenta[t.id] > 0).map((t) => `${cuenta[t.id]}${t.id}`).join(' + ');
const lista = (cuenta) => TIPOS.flatMap((t) => Array(cuenta[t.id] ?? 0).fill(t.id));
const modos = (modo) => html`<div class="az-seg" role="group" aria-label="Dados o moneda"><button type="button" data-modo="dados" aria-pressed="${String(modo === 'dados')}">Dados</button><button type="button" data-modo="moneda" aria-pressed="${String(modo === 'moneda')}">Moneda</button></div>`;

export const montar = (raiz, modo) => segunAncho(raiz, (ancho) => montarEn(raiz, modo, ancho));
function montarEn(raiz, modo, ancho) {
  const pref = leerPref();
  delete pref.fuerza; // de cuando habia selector de sensibilidad
  let vivo = true, motor = null, tirando = false, vista = 'tirada', resultado = null, tm = 0;
  const conTres = hayWebGL();

  // ---------------------------------------------------------------- Moneda
  function pintarMoneda() {
    const historial = html`<div class="az-historial" aria-label="Últimas tiradas"></div>`, boton = html`<button class="az-btn oro" data-tirar><span>Lanzar</span></button>`;
    const mesa = html`<div class="az-mesa-moneda" data-tirar role="button" aria-label="Lanzar la moneda">
        <div class="az-moneda3d"></div>
        <div class="az-salio" aria-live="polite"></div>
        ${!ancho && historial}</div>`;
    pintar(raiz, html`<div class="pagina az az-dym">${cabecera('Dados y moneda')}${ancho ? html`<div class="az-cols"><div class="az-juega az-mesa">${mesa}</div>
      <aside class="az-mandos">${modos('moneda')}<section class="az-sec"><h2 class="az-etq">Últimas tiradas</h2>${historial}</section><div class="az-pie">${boton}</div></aside></div>` : html`${modos('moneda')}${mesa}${boton}`}</div>`);
    pintarSalio(pref.monedas[0] ?? null, false);
    pintarHistorial();
    const caja = raiz.querySelector('.az-moneda3d');
    const inicial = pref.monedas[0] === 'X' ? 'cruz' : 'cara';
    if (conTres) {
      import('./tres/moneda3d.js').then((m) => m.crearMoneda(caja, inicial)).then((m) => { if (vivo) motor = m; else m.destruir(); })
        .catch((e) => { console.warn(e); monedaPlana(caja, inicial); });
    } else monedaPlana(caja, inicial);
  }
  // Sin WebGL: la moneda en CSS 3D del diseno (cara, cruz y 48 laminas de canto).
  let plana = null, grados = 0;
  function monedaPlana(caja, inicial) {
    grados = inicial === 'cruz' ? 180 : 0;
    const laminas = Array.from({ length: 48 }, (_, i) => `<i style="transform:rotateZ(${i * 7.5}deg) translateY(-109.5px) rotateX(90deg)"></i>`).join('');
    pintar(caja, html`<div class="az-moneda-plana"><div class="az-mp-sombra"></div><div class="az-mp-vuelo"><div class="az-mp-giro" style="transform:rotateX(${grados - 14}deg) rotateZ(8deg)">
      <div class="az-mp-canto" style="--a:${CANTO[0]};--b:${CANTO[1]};--c:${CANTO[2]}">${crudo(laminas)}</div>
      <div class="az-mp-cara">${crudo(caraMoneda('cara'))}</div><div class="az-mp-cara cruz">${crudo(caraMoneda('cruz'))}</div></div></div></div>`);
    plana = caja.querySelector('.az-moneda-plana');
  }
  function pintarSalio(r, recien) {
    const el = raiz.querySelector('.az-salio');
    if (el) pintar(el, html`<span class="az-etq">${r ? 'Ha salido' : 'Toca para lanzar'}</span>${r && html`<b class="${recien ? 'sale' : ''}">${r === 'C' ? 'Cara' : 'Cruz'}</b>`}`);
  }
  function pintarHistorial() {
    const el = raiz.querySelector('.az-historial');
    if (el) pintar(el, html`${pref.monedas.map((x) => html`<span class="${x === 'C' ? 'c' : ''}" title="${x === 'C' ? 'Cara' : 'Cruz'}">${x}</span>`)}`);
  }
  async function lanzarMoneda() {
    if (tirando) return;
    tirando = true;
    const sale = sortearMoneda() === 'cara' ? 'C' : 'X';
    raiz.querySelectorAll('button[data-tirar]').forEach((b) => { b.disabled = true; });
    pintarSalio(null, false);
    raiz.querySelector('.az-salio .az-etq').textContent = ' ';
    if (motor) await motor.lanzar(sale === 'C' ? 'cara' : 'cruz');
    else await vueloPlano(sale);
    if (!vivo) return;
    pref.monedas = [sale, ...pref.monedas].slice(0, 6);
    guardarPref(pref);
    tirando = false;
    pintarSalio(sale, true);
    pintarHistorial();
    raiz.querySelectorAll('button[data-tirar]').forEach((b) => { b.disabled = false; });
  }
  function vueloPlano(sale) {
    return new Promise((ok) => {
      if (!plana) return ok();
      const giro = plana.querySelector('.az-mp-giro');
      grados = planGrados(grados, sale === 'C' ? 'cara' : 'cruz');
      plana.classList.remove('vuela'); void plana.offsetWidth; plana.classList.add('vuela');
      giro.style.transform = `rotateX(${grados - 14}deg) rotateZ(8deg)`;
      golpe(true);
      tm = setTimeout(() => { golpeFinal(); ok(); }, quieto.matches ? 150 : 1600);
    });
  }

  // ---------------------------------------------------------------- Dados
  const total = () => lista(pref.cuenta).length;
  function pintarDados() {
    const tapiz = html`<div class="az-tapete" data-tirar role="button" aria-label="Tirar los dados"><div class="az-plano"></div><span class="az-rodando" aria-live="polite"></span></div>`;
    const vistas = html`<div class="az-vista-tirada">
        <div class="az-que"><span class="az-etq">Qué tiras</span><b class="az-formula"></b></div>
        <div class="az-agitar-fila" data-agitar-fila hidden><button type="button" class="az-agitar" role="switch" aria-checked="${String(!!pref.agitar)}" data-agitar><span class="az-interr"></span>Agitar para mover</button></div>
        <div class="az-tipos"></div>
        ${!ancho && tapiz}
        <div class="az-estilos-sec"><span class="az-etq">Estilo</span><div class="az-estilos" role="radiogroup" aria-label="Estilo de los dados"></div></div>
        <div class="az-pie"><button class="az-btn oro" data-tirar><span>Tirar</span></button></div></div>
      <div class="az-vista-resultado" hidden></div>`;
    // En el PC la mesa no se va al salir el resultado: este sale al lado.
    pintar(raiz, html`<div class="pagina az az-dym">${cabecera('Dados y moneda')}${ancho ? html`<div class="az-cols"><div class="az-juega">${tapiz}</div><aside class="az-mandos">${modos('dados')}${vistas}</aside></div>` : html`${modos('dados')}${vistas}`}</div>`);
    pintarControles();
    const tapete = raiz.querySelector('.az-tapete');
    if (conTres) {
      // La fisica es la del laboratorio (panel de admin), tal cual.
      let ultima = null;
      Promise.all([import('./tres/dados3d.js'), fisicaApp.alAbrir((f) => { ultima = f; motor?.fisica(f); })]).then(([m, f]) => m.crearMesa(tapete, f)).then((m) => {
        if (!vivo) return m.destruir();
        motor = m;
        if (ultima) motor.fisica(ultima);
        motor.poner(lista(pref.cuenta), pref.estilo);
        sensor.preparar();
      }).catch((e) => { console.warn(e); pintarPlano(false); });
    } else pintarPlano(false);
  }
  function pintarControles() {
    const c = pref.cuenta, n = total();
    raiz.querySelector('.az-formula').textContent = formula(c) || '—';
    pintar(raiz.querySelector('.az-tipos'), html`${TIPOS.map((t) => {
      const k = c[t.id] ?? 0;
      return html`<div class="az-tipo${k ? ' si' : ''}"><span class="az-tipo-ico">${crudo(icono2D(t.id, pref.estilo, t.caras, 30))}</span><b>${t.id}</b>
        <button type="button" data-menos="${t.id}" aria-label="Quitar ${t.id}" ${k === 0 || tirando ? 'disabled' : ''}>${icono('menos', 12)}</button>
        <span class="az-k">${k}</span>
        <button type="button" data-mas="${t.id}" aria-label="Añadir ${t.id}" ${tirando ? 'disabled' : ''}>${icono('mas', 12)}</button></div>`;
    })}`);
    pintar(raiz.querySelector('.az-estilos'), html`${ESTILOS.map((e) => html`<button type="button" role="radio" data-estilo="${e.id}" aria-checked="${String(e.id === pref.estilo)}" aria-label="${e.nombre}" ${tirando ? 'disabled' : ''}>${crudo(icono2D('d6', e.id, 5, 30))}<span>${e.corto}</span></button>`)}`);
    raiz.querySelectorAll('button[data-tirar]').forEach((b) => { b.disabled = tirando || n === 0; });
    const rod = raiz.querySelector('.az-rodando');
    if (rod) rod.textContent = tirando ? 'Rodando…' : n === 0 ? 'Añade algún dado' : '';
  }
  // Sin WebGL: los dados dibujados en 2D, que caen girando.
  function pintarPlano(rueda, valores) {
    const el = raiz.querySelector('.az-plano');
    if (!el) return;
    const ds = lista(pref.cuenta), giros = [-8, 6, -3, 9, -6, 4, -10, 7, -4, 5];
    pintar(el, html`<div class="${rueda ? 'rueda' : ''}">${ds.map((t, i) => html`<span class="az-dado" style="--r:${giros[i % 10]}deg;--n:${i}">${crudo(icono2D(t, pref.estilo, valores?.[i] ?? caras(t), ds.length > 6 ? 46 : 58))}</span>`)}</div>`);
  }
  function cambiar() {
    resultado = null;
    guardarPref(pref);
    pintarControles();
    if (motor) motor.poner(lista(pref.cuenta), pref.estilo);
    else pintarPlano(false);
  }
  async function tirarDados() {
    if (tirando || total() === 0) return;
    tirando = true;
    mostrarVista('tirada');
    pintarControles();
    let tiradas;
    if (motor) tiradas = await motor.tirar();
    else {
      const ds = lista(pref.cuenta), vals = ds.map((t) => alAzar(caras(t)) + 1);
      pintarPlano(true, vals);
      golpe(true);
      await new Promise((ok) => { tm = setTimeout(ok, quieto.matches ? 150 : 900); });
      golpeFinal();
      tiradas = ds.map((t, i) => ({ tipo: t, valor: vals[i], cara: t === 'd10' ? vals[i] % 10 : vals[i] }));
    }
    if (!vivo) return;
    const suma = tiradas.reduce((a, d) => a + d.valor, 0);
    resultado = { tiradas, total: suma, formula: formula(pref.cuenta), estilo: pref.estilo };
    pref.ultimas = [{ formula: resultado.formula, total: suma, fecha: new Date().toISOString() }, ...pref.ultimas].slice(0, 8);
    guardarPref(pref);
    tirando = false;
    pintarControles();
    // Un momento para ver los dados quietos y luego el resultado.
    tm = setTimeout(() => { if (vivo) { pintarResultado(); mostrarVista('resultado'); } }, quieto.matches ? 0 : 650);
  }
  function mostrarVista(v) {
    vista = v;
    const atras = raiz.querySelector('.volver'), donde = v === 'resultado' ? 'Dados' : 'Azar';
    if (atras) { atras.querySelector('span').textContent = donde; atras.setAttribute('aria-label', `Volver a ${donde}`); }
    raiz.querySelector('.az-vista-tirada').hidden = v !== 'tirada';
    raiz.querySelector('.az-vista-resultado').hidden = v !== 'resultado';
    if (v === 'resultado') scrollTo(0, 0);
  }
  function pintarResultado() {
    const r = resultado, e = estiloDe(r.estilo);
    const grupos = TIPOS.map((t) => ({ t: t.id, ds: r.tiradas.filter((d) => d.tipo === t.id) })).filter((g) => g.ds.length);
    pintar(raiz.querySelector('.az-vista-resultado'), html`
      <div class="az-total-fila"><div><span class="az-etq">Total · ${r.formula}</span><span class="az-total-grande sale">${r.total}</span></div><span class="az-chip">${e.nombre}</span></div>
      <div class="az-desglose">${grupos.map((g) => html`<div class="az-tarjeta az-grupo-dados"><b>${g.ds.length}${g.t}</b>
        <div>${g.ds.map((d) => html`<span>${crudo(icono2D(g.t, r.estilo, d.cara ?? d.valor, 30))}<b>${d.valor}</b></span>`)}</div>
        ${g.ds.length > 1 && html`<small>${g.ds.map((d) => d.valor).join(' + ')} = ${g.ds.reduce((a, d) => a + d.valor, 0)}</small>`}</div>`)}</div>
      ${pref.ultimas.length > 1 && html`<section class="az-ultimas-sec"><span class="az-etq">Últimas tiradas</span><ul>${pref.ultimas.slice(1, 5).map((u) => html`<li><b>${u.formula}</b><small>${hace(u.fecha)}</small><span>${u.total}</span></li>`)}</ul></section>`}
      <div class="az-pie"><button class="az-btn oro" data-repetir>${icono('otra', 22)}<span>Repetir tirada</span></button><button class="az-btn linea" data-cambiar><span>Cambiar dados</span></button></div>`);
  }

  // ---------------------------------------------------------------- Agitar para mover
  // El sensor solo escucha con los dados en pantalla y la app delante; si no hay sensor (o en iPhone no se da
  // permiso), el interruptor no aparece. Mover los dados asi no es una tirada: ni resultado ni historial.
  const sensor = (() => {
    // Se escucha aunque falte el permiso: si no lo hay, simplemente no llegan lecturas.
    let parar = null, hay = false, pedido = false, denegado = false, sondeo = 0;
    const visibleInterruptor = () => hay || (esIOS && pidePermiso && !denegado);
    function pintarInterruptor() {
      const b = raiz.querySelector('[data-agitar]'), fila = raiz.querySelector('[data-agitar-fila]');
      if (!b) return;
      fila.hidden = !visibleInterruptor();
      b.setAttribute('aria-checked', String(!!pref.agitar));
    }
    function alMover(x) {
      if (tirando || !motor) return;
      // Un meneo fuerte con el resultado delante devuelve a la mesa.
      if (vista === 'resultado') { if (x.meneo > 14) mostrarVista('tirada'); return; }
      motor.mover(x);
    }
    function encender() {
      if (parar || !vivo || !motor || !pref.agitar || denegado || !enPrimerPlano()) return;
      parar = escuchar(alMover, () => { hay = true; pintarInterruptor(); });
    }
    function apagar() { parar?.(); parar = null; clearTimeout(sondeo); motor?.soltar?.(); }
    return {
      preparar() {
        pintarInterruptor();
        if (!haySensor) return;
        if (pref.agitar) return encender();
        // Apagado: se escucha un momento solo para saber si hay sensor y mostrar el interruptor.
        if (!esIOS) {
          const p = escuchar(() => {}, () => { hay = true; pintarInterruptor(); p(); });
          sondeo = setTimeout(p, 2500);
        }
      },
      // En iPhone el permiso se pide dentro del toque (sin esperas antes de llamar a permitir()).
      pedir() {
        if (hay || pedido || !pidePermiso || !pref.agitar) return;
        pedido = true;
        permitir().then((ok) => { denegado = !ok; if (!ok) apagar(); pintarInterruptor(); encender(); });
      },
      cambiar() {
        pref.agitar = !pref.agitar;
        guardarPref(pref);
        pintarInterruptor();
        if (pref.agitar) { this.pedir(); encender(); } else apagar();
      },
      plano(v) { if (v) encender(); else apagar(); },
      apagar,
    };
  })();
  const bajaPlano = alCambiarPlano((v) => sensor.plano(v));

  const pulsar = (e) => {
    const t = (q) => e.target.closest(q);
    if (modo === 'dados') {
      if (t('[data-agitar]')) return sensor.cambiar();
      sensor.pedir();
    }
    if (t('[data-volver]')) return vista === 'resultado' ? mostrarVista('tirada') : volver('#/azar');
    if (t('[data-modo]') && t('[data-modo]').dataset.modo !== modo) return reemplazar(`#/azar/${t('[data-modo]').dataset.modo}`);
    if (tirando) return;
    if (modo === 'moneda') { if (t('[data-tirar]')) lanzarMoneda(); return; }
    if (t('[data-mas]')) {
      if (total() >= MAX) return aviso(`Como mucho ${MAX} dados a la vez.`);
      const k = t('[data-mas]').dataset.mas;
      pref.cuenta[k] = (pref.cuenta[k] ?? 0) + 1;
      return cambiar();
    }
    if (t('[data-menos]')) { const k = t('[data-menos]').dataset.menos; pref.cuenta[k] = Math.max(0, (pref.cuenta[k] ?? 0) - 1); return cambiar(); }
    if (t('[data-estilo]')) { pref.estilo = t('[data-estilo]').dataset.estilo; return cambiar(); }
    if (t('[data-repetir]')) return tirarDados();
    if (t('[data-cambiar]')) return mostrarVista('tirada');
    if (t('[data-tirar]')) return tirarDados();
  };
  raiz.addEventListener('click', pulsar);
  if (modo === 'moneda') pintarMoneda(); else pintarDados();
  return () => {
    vivo = false;
    clearTimeout(tm);
    raiz.removeEventListener('click', pulsar);
    sensor.apagar();
    bajaPlano();
    motor?.destruir();
    motor = null;
  };
}
