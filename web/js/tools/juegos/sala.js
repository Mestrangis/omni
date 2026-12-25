// ¿Quien es mas probable que…?: una sala, todos votan desde su movil a la vez y se revela al votar todos.
// En directo solo esta pantalla y solo en primer plano (ver conexion.js).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { mantener } from '../../core/despierta.js';
import { volver } from '../../app.js';
import * as azar from '../azar/datos.js';
import * as datos from './datos.js';
import { conectar } from './conexion.js';
import { noMola } from './nomola.js';
import { tapado, destapar } from './mesa.js';
import { icono, cabecera, caraDe, tono as etiquetaTono, ajustar } from './piezas.js';
import { reemplazar } from '../../core/rutas.js';
import { esperar } from '../../core/espera.js';

const interruptor = (dato, si, texto) => html`<button type="button" class="az-agitar jg-interr" role="switch" aria-checked="${String(si)}" ${dato}><span class="az-interr"></span>${texto}</button>`;

export function montarNueva(raiz) {
  let tonos = new Set(['suave', 'picante']), anonima = false, ocupado = false, tot = null;
  const yo = miId(), si = new Set([yo, ...azar.presentes()]);
  const quien = selector({ personas: () => gente.gente().filter((p) => p.activo).map((p) => p.id), si, cambia: () => dibujar(), fijo: (u) => u === yo, cara: (u) => caraDe(u, 60) });
  function dibujar() {
    pintar(raiz, html`<div class="pagina az jg">${cabecera('Nueva sala')}
      <p class="az-texto">¿Quién es más probable que…? Sale una pregunta, cada uno vota desde su móvil y al votar todos se ve quién se lleva los votos.</p>
      <section class="az-sec"><h2 class="az-etq">Tonos que entran</h2>
        <div class="jg-chips">${Object.entries(datos.TONOS).map(([k, v]) => html`<button type="button" data-t="${k}" aria-pressed="${String(tonos.has(k))}">${v}${tot && html`<small>${tot.tonos?.[k] ?? 0}</small>`}</button>`)}</div></section>
      <section class="az-sec"><h2 class="az-etq">¿Quién juega?</h2>
        ${quien.pintar()}
        <p class="az-texto">Les sale un aviso en la app para entrar. Cualquiera puede unirse también con el código.</p></section>
      ${interruptor('data-anonima', anonima, 'Votos anónimos: solo se ve el recuento')}
      <div class="az-pie"><button class="az-btn oro" data-crear ${ocupado || !tonos.size ? 'disabled' : ''}>${icono('sala', 20)}<span>Crear sala</span></button></div></div>`);
    ajustar(raiz);
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/juegos');
    const t = e.target.closest('[data-t]');
    if (quien.pulsar(e)) return;
    if (t) { if (!tonos.delete(t.dataset.t)) tonos.add(t.dataset.t); return dibujar(); }
    if (e.target.closest('[data-anonima]')) { anonima = !anonima; return dibujar(); }
    if (e.target.closest('[data-crear]') && !ocupado) {
      ocupado = true; dibujar();
      try { const id = await datos.crear([...tonos], [...si], anonima); reemplazar(`#/juegos/sala/${id}`); } catch (x) { aviso(mensaje(x)); ocupado = false; dibujar(); }
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.totales().then((t) => { tot = t; dibujar(); }).catch(() => {});
  const baja = gente.alCambiar(dibujar);
  return () => { baja(); raiz.removeEventListener('click', pulsar); };
}

export function montarSala(raiz, id) {
  let vivo = true, C = null, s = null, mi = {}, fuera = [], ocupado = false, fallo = null, cambia = false, clave = '';
  const yo = miId();
  const soyCreador = () => s?.creador === yo;
  const nom = (u) => (u === yo ? 'Tú' : gente.nombreDe(u));
  function dibujar() {
    if (!vivo) return;
    if (!s && !fallo) return void pintar(raiz, html`<div class="pagina az jg">${cabecera('Sala')}${esperar('', 'Entrando en la sala')}</div>`);
    if (!s || !datos.viva(s)) {
      pintar(raiz, html`<div class="pagina az jg">${cabecera('Sala')}<div class="jg-vacio"><b class="az-dsp">${fallo ? 'No se puede entrar' : 'Se acabó'}</b>
        <p class="az-texto">${fallo ?? 'La sala se ha cerrado.'}</p></div>
        <div class="az-pie"><a class="az-btn linea" data-atras href="#/juegos"><span>Volver a Juegos</span></a></div></div>`);
      return;
    }
    if (!s.dentro.includes(yo)) {
      pintar(raiz, html`<div class="pagina az jg">${cabecera('Sala')}<div class="jg-vacio"><b class="az-dsp">Has salido de la sala</b><p class="az-texto">Puedes volver a entrar cuando quieras.</p></div>
        <div class="az-pie"><button class="az-btn oro" data-entrar ${ocupado ? 'disabled' : ''}><span>Volver a entrar</span></button></div></div>`);
      return;
    }
    const dentro = s.dentro, salir = html`<button class="az-cuadro" data-salir aria-label="Salir de la sala">${icono('cerrar', 16)}</button>`;
    const cab = cabecera(`Sala ${s.codigo}`, salir);
    if (s.estado === 'esperando') {
      const faltan = s.jugadores.filter((u) => !dentro.includes(u));
      pintar(raiz, html`<div class="pagina az jg">${cab}
        <div class="jg-codigo-grande"><span class="az-etq">Código para unirse</span><b class="az-dsp">${s.codigo}</b></div>
        <section class="az-sec"><h2 class="az-etq">Dentro · ${dentro.length}</h2><div class="az-gente">${dentro.map((u) => html`<button type="button" aria-pressed="${String(!fuera.includes(u))}" tabindex="-1"><i>${caraDe(u, 60)}</i><b>${nom(u)}</b></button>`)}</div></section>
        ${faltan.length > 0 && html`<section class="az-sec"><h2 class="az-etq">Invitados que aún no han entrado</h2><div class="az-gente">${faltan.map((u) => html`<button type="button" aria-pressed="false" tabindex="-1"><i>${caraDe(u, 60)}</i><b>${gente.nombreDe(u)}</b></button>`)}</div></section>`}
        <div class="az-pie">${soyCreador() ? html`<button class="az-btn oro" data-siguiente ${ocupado || dentro.length < 2 ? 'disabled' : ''}>${icono('pregunta', 22)}<span>Primera pregunta</span></button>
          ${dentro.length < 2 && html`<p class="az-texto" style="text-align:center">Hace falta al menos otra persona dentro.</p>`}`
          : html`<p class="jg-espera">Esperando a que ${gente.nombreDe(s.creador)} saque la primera pregunta…</p>`}</div></div>`);
      return ajustar(raiz);
    }
    const pregunta = html`<div class="jg-pregunta"><span class="az-etq">¿Quién es más probable que…</span><p>${s.pregunta}</p>${etiquetaTono(s.tono)}</div>`;
    if (s.estado === 'votando') {
      const votaron = s.votaron ?? [], yaVote = votaron.includes(yo) && !cambia;
      pintar(raiz, html`<div class="pagina az jg">${cab}${pregunta}
        <section class="az-sec"><h2 class="az-etq">${yaVote ? 'Has votado' : 'Vota a alguien'}</h2>
          ${yaVote ? html`${tapado('voto', 'tu voto')}<button type="button" class="az-btn linea" data-cambiar><span>Cambiar mi voto</span></button>`
            : html`<div class="az-gente jg-votar">${dentro.map((u) => html`<button type="button" data-votar="${u}" aria-pressed="true"><i>${caraDe(u, 64)}</i><b>${nom(u)}</b></button>`)}</div>`}</section>
        <section class="az-sec" style="gap:8px"><h2 class="az-etq">Han votado ${votaron.length} de ${dentro.length}</h2>
          <div class="jg-votaron">${dentro.map((u) => html`<span class="${votaron.includes(u) ? 'si' : ''}">${caraDe(u, 32)}</span>`)}</div></section>
        ${soyCreador() && html`<div class="az-pie"><button class="az-btn linea" data-revelar ${ocupado || !votaron.length ? 'disabled' : ''}><span>Revelar ya</span></button></div>`}</div>`);
      destapar(raiz, () => html`<b>${mi.voto ? `Has votado a ${mi.voto === yo ? 'ti' : gente.nombreDe(mi.voto)}` : '…'}</b>`);
      return ajustar(raiz);
    }
    // Revelada
    const cuentas = s.resultado?.cuentas ?? {}, votos = s.resultado?.votos ?? null;
    const orden = Object.entries(cuentas).sort((a, b) => b[1] - a[1]), max = orden[0]?.[1] ?? 0, total = orden.reduce((n, [, v]) => n + v, 0);
    const ganan = orden.filter(([, v]) => v === max).map(([u]) => u);
    const quienes = (u) => (votos ? Object.entries(votos).filter(([, a]) => a === u).map(([v]) => v) : []);
    pintar(raiz, html`<div class="pagina az jg">${cab}${pregunta}${noMola('preguntas', s.datos?.entrada)}
      <div class="jg-gana">${ganan.map((u) => caraDe(u, ganan.length > 1 ? 76 : 104, { p: 4 }))}
        <b class="az-dsp">${ganan.map((u) => (u === yo ? 'Tú' : gente.nombreDe(u))).join(' y ')}</b>
        <small>${max === 1 ? '1 voto' : `${max} votos`}${ganan.length > 1 ? ' cada uno · empate' : ''}</small></div>
      <div class="jg-recuento">${orden.map(([u, v], k) => html`<div style="--p:${total ? v / max : 0};animation-delay:${k * 0.12}s">${caraDe(u, 36)}<span class="crece"><b>${u === yo ? 'Tú' : gente.nombreDe(u)}</b>
        ${votos && html`<span class="jg-de">${quienes(u).map((x) => html`<span title="${gente.nombreDe(x)}">${caraDe(x, 22)}</span>`)}</span>`}<i></i></span><b class="az-dsp">${v}</b></div>`)}</div>
      ${!votos && html`<p class="az-texto" style="text-align:center">Votos anónimos: solo se ve el recuento.</p>`}
      <div class="az-pie">${soyCreador() ? html`<button class="az-btn oro" data-siguiente ${ocupado ? 'disabled' : ''}>${icono('otra', 20)}<span>Siguiente pregunta</span></button>`
        : html`<p class="jg-espera">Esperando a que ${gente.nombreDe(s.creador)} saque la siguiente…</p>`}</div></div>`);
    ajustar(raiz);
  }
  function novedad() {
    const antes = s;
    ({ s, mi, fuera, fallo, ocupado } = C);
    const k = s && `${s.ronda}/${s.estado}`;
    if (k !== clave) { clave = k; cambia = false; if (antes && s?.estado === 'revelada') vibrar(40); }
    if (!raiz.querySelector('.viendo') || antes?.estado !== s?.estado) dibujar();
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/juegos');
    const v = e.target.closest('[data-votar]');
    if (v) { cambia = false; vibrar(15); return C.jugar('voto', { u: v.dataset.votar }, s.ronda); }
    if (e.target.closest('[data-cambiar]')) { cambia = true; return dibujar(); }
    if (e.target.closest('[data-entrar]')) return C.entrar();
    if (e.target.closest('[data-siguiente]')) return C.jugar('siguiente', {}, s.ronda);
    if (e.target.closest('[data-revelar]')) return C.jugar('revelar', {}, s.ronda);
    if (e.target.closest('[data-salir]')) {
      if (!(await confirmar('Salir de la sala', 'La sala sigue con el resto. Puedes volver desde Juegos.', 'Salir', { oscura: true }))) return;
      try { await datos.salir(id); } catch (x) { aviso(mensaje(x)); }
      volver('#/juegos');
    }
  };
  raiz.addEventListener('click', pulsar); raiz.addEventListener('tapado', dibujar);
  dibujar();
  C = conectar(id, { cambia: () => C && novedad(), falla: aviso });
  const baja = gente.alCambiar(dibujar), soltar = mantener();
  return () => { vivo = false; C.fin(); baja(); soltar(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('tapado', dibujar); };
}
