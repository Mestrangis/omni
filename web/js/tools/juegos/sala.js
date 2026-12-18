// ¿Quien es mas probable que…?: una sala, todos votan desde su movil a la vez y se revela al votar todos.
// En directo solo esta pantalla y solo en primer plano (Realtime de la fila de la sala).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';
import { volver } from '../../app.js';
import * as azar from '../azar/datos.js';
import * as datos from './datos.js';
import { icono, cabecera, caraDe, tono as etiquetaTono, ajustar } from './piezas.js';
import { reemplazar } from '../../core/rutas.js';

const interruptor = (dato, si, texto) => html`<button type="button" class="az-agitar jg-interr" role="switch" aria-checked="${String(si)}" ${dato}><span class="az-interr"></span>${texto}</button>`;

export function montarNueva(raiz) {
  let tonos = new Set(['suave', 'picante']), anonima = false, ocupado = false, tot = null;
  const yo = miId(), activos = () => gente.gente().filter((p) => p.activo);
  let si = new Set([yo, ...azar.presentes()]);
  function dibujar() {
    pintar(raiz, html`<div class="pagina az jg">${cabecera('Nueva sala')}
      <p class="az-texto">¿Quién es más probable que…? Sale una pregunta, cada uno vota desde su móvil y al votar todos se ve quién se lleva los votos.</p>
      <section class="az-sec"><h2 class="az-etq">Tonos que entran</h2>
        <div class="jg-chips">${Object.entries(datos.TONOS).map(([k, v]) => html`<button type="button" data-t="${k}" aria-pressed="${String(tonos.has(k))}">${v}${tot && html`<small>${tot.tonos?.[k] ?? 0}</small>`}</button>`)}</div></section>
      <section class="az-sec"><div class="az-tit"><h2 class="az-etq">¿Quién juega?</h2><span class="az-texto">${si.size} ${si.size === 1 ? 'persona' : 'personas'}</span></div>
        <div class="az-gente">${activos().map((p) => html`<button type="button" data-quien="${p.id}" aria-pressed="${String(si.has(p.id))}" ${p.id === yo ? 'disabled' : ''}><i>${caraDe(p.id, 60)}</i><b>${p.id === yo ? 'Tú' : p.nombre}</b></button>`)}</div>
        <p class="az-texto">Les sale un aviso en la app para entrar. Cualquiera puede unirse también con el código.</p></section>
      ${interruptor('data-anonima', anonima, 'Votos anónimos: solo se ve el recuento')}
      <div class="az-pie"><button class="az-btn oro" data-crear ${ocupado || !tonos.size ? 'disabled' : ''}>${icono('sala', 20)}<span>Crear sala</span></button></div></div>`);
    ajustar(raiz);
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/juegos');
    const t = e.target.closest('[data-t]'), q = e.target.closest('[data-quien]');
    if (t) { if (!tonos.delete(t.dataset.t)) tonos.add(t.dataset.t); return dibujar(); }
    if (q) { if (!si.delete(q.dataset.quien)) si.add(q.dataset.quien); si.add(yo); return dibujar(); }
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
  let vivo = true, s = null, miVoto = null, rondaVoto = -1, ocupado = false, fallo = null, entrando = false;
  const yo = miId();
  const soyCreador = () => s?.creador === yo;
  function dibujar() {
    if (!vivo) return;
    if (!s || !datos.viva(s)) {
      pintar(raiz, html`<div class="pagina az jg">${cabecera('Sala')}<div class="jg-vacio"><b class="az-dsp">${fallo ? 'No se puede entrar' : s ? 'Se acabó' : 'Entrando…'}</b>
        <p class="az-texto">${fallo ?? (s ? 'La sala se ha cerrado.' : '')}</p></div>
        ${(fallo || s) && html`<div class="az-pie"><a class="az-btn linea" data-atras href="#/juegos"><span>Volver a Juegos</span></a></div>`}</div>`);
      return;
    }
    if (s.ronda !== rondaVoto) { miVoto = null; rondaVoto = s.ronda; }
    const dentro = s.dentro, salir = html`<button class="az-cuadro" data-salir aria-label="${soyCreador() ? 'Cerrar la sala' : 'Salir de la sala'}">${icono('cerrar', 16)}</button>`;
    const cab = cabecera(`Sala ${s.codigo}`, salir);
    if (s.estado === 'esperando') {
      const fuera = s.jugadores.filter((u) => !dentro.includes(u));
      pintar(raiz, html`<div class="pagina az jg">${cab}
        <div class="jg-codigo-grande"><span class="az-etq">Código para unirse</span><b class="az-dsp">${s.codigo}</b></div>
        <section class="az-sec"><h2 class="az-etq">Dentro · ${dentro.length}</h2><div class="az-gente">${dentro.map((u) => html`<button type="button" aria-pressed="true" tabindex="-1"><i>${caraDe(u, 60)}</i><b>${u === yo ? 'Tú' : gente.nombreDe(u)}</b></button>`)}</div></section>
        ${fuera.length > 0 && html`<section class="az-sec"><h2 class="az-etq">Invitados que aún no han entrado</h2><div class="az-gente">${fuera.map((u) => html`<button type="button" aria-pressed="false" tabindex="-1"><i>${caraDe(u, 60)}</i><b>${gente.nombreDe(u)}</b></button>`)}</div></section>`}
        <div class="az-pie">${soyCreador() ? html`<button class="az-btn oro" data-siguiente ${ocupado || dentro.length < 2 ? 'disabled' : ''}>${icono('pregunta', 22)}<span>Primera pregunta</span></button>
          ${dentro.length < 2 && html`<p class="az-texto" style="text-align:center">Hace falta al menos otra persona dentro.</p>`}`
          : html`<p class="jg-espera">Esperando a que ${gente.nombreDe(s.creador)} saque la primera pregunta…</p>`}</div></div>`);
      return ajustar(raiz);
    }
    const pregunta = html`<div class="jg-pregunta"><span class="az-etq">¿Quién es más probable que…</span><p>${s.pregunta}</p>${etiquetaTono(s.tono)}</div>`;
    if (s.estado === 'votando') {
      const voto = miVoto, votaron = s.votaron ?? [], yaVote = votaron.includes(yo);
      pintar(raiz, html`<div class="pagina az jg">${cab}${pregunta}
        <section class="az-sec"><h2 class="az-etq">${yaVote ? 'Tu voto' : 'Vota a alguien'}</h2>
          <div class="az-gente jg-votar">${dentro.map((u) => html`<button type="button" data-votar="${u}" aria-pressed="${String(voto ? voto === u : !yaVote)}" ${ocupado ? 'disabled' : ''}><i>${caraDe(u, 64)}</i><b>${u === yo ? 'Tú' : gente.nombreDe(u)}</b></button>`)}</div>
          ${yaVote && html`<p class="az-texto">Puedes cambiar tu voto hasta que voten todos.</p>`}</section>
        <section class="az-sec" style="gap:8px"><h2 class="az-etq">Han votado ${votaron.length} de ${dentro.length}</h2>
          <div class="jg-votaron">${dentro.map((u) => html`<span class="${votaron.includes(u) ? 'si' : ''}">${caraDe(u, 32)}</span>`)}</div></section>
        ${soyCreador() && html`<div class="az-pie"><button class="az-btn linea" data-revelar ${ocupado || !votaron.length ? 'disabled' : ''}><span>Revelar ya</span></button></div>`}</div>`);
      return ajustar(raiz);
    }
    // Revelada
    const cuentas = s.resultado?.cuentas ?? {}, votos = s.resultado?.votos ?? null;
    const orden = Object.entries(cuentas).sort((a, b) => b[1] - a[1]), max = orden[0]?.[1] ?? 0, total = orden.reduce((n, [, v]) => n + v, 0);
    const ganan = orden.filter(([, v]) => v === max).map(([u]) => u);
    const quienes = (u) => (votos ? Object.entries(votos).filter(([, a]) => a === u).map(([v]) => v) : []);
    pintar(raiz, html`<div class="pagina az jg">${cab}${pregunta}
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
  function poner(n) {
    if (!vivo) return;
    const antes = s;
    s = n ?? (s ? { ...s, estado: 'cerrada' } : null);
    if (antes && s && antes.estado !== 'revelada' && s.estado === 'revelada') vibrar(40);
    if (s && !s.dentro.includes(yo) && datos.viva(s) && !entrando) { entrar(); return; }
    dibujar();
  }
  async function entrar() {
    entrando = true;
    try { await datos.entrar({ id }); s = await datos.sala(id); fallo = null; } catch (e) { fallo = mensaje(e); } finally { entrando = false; dibujar(); }
  }
  const hacer = async (f) => {
    if (ocupado) return;
    ocupado = true; dibujar();
    try { await f(); } catch (e) { aviso(mensaje(e)); } finally { ocupado = false; dibujar(); }
  };
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/juegos');
    const v = e.target.closest('[data-votar]');
    if (v) { const a = v.dataset.votar; miVoto = a; vibrar(15); return hacer(() => datos.votar(id, a)); }
    if (e.target.closest('[data-siguiente]')) return hacer(() => datos.siguiente(id));
    if (e.target.closest('[data-revelar]')) return hacer(() => datos.revelar(id));
    if (e.target.closest('[data-salir]')) {
      const c = soyCreador();
      if (!(await confirmar(c ? 'Cerrar la sala' : 'Salir de la sala', c ? 'Se acaba para todos.' : 'Dejas de votar en esta sala.', c ? 'Cerrar' : 'Salir', { oscura: true }))) return;
      try { await datos.salir(id); } catch (x) { aviso(mensaje(x)); }
      volver('#/juegos');
    }
  };
  // Realtime solo con la pantalla delante.
  let cortar = null;
  const abrir = () => { if (!cortar) cortar = datos.enSala(id, poner); };
  const cerrar = () => { cortar?.(); cortar = null; };
  const plano = (si) => (si ? abrir() : cerrar());
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.sala(id).then((n) => { if (!n) { fallo = 'Esa sala no existe o no te han invitado. Pide el código.'; dibujar(); } else poner(n); }).catch((e) => { fallo = mensaje(e); dibujar(); });
  if (enPrimerPlano()) abrir();
  const bajas = [alCambiarPlano(plano), gente.alCambiar(dibujar)];
  return () => { vivo = false; cerrar(); bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); };
}
