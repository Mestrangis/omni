// Tablon de pistas: palabras de cartas que no tiene quien mira; cada persona, las suyas. El admin ve tambien las de todos.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as cache from '../../core/cache.js';
import * as datos from './datos.js';
import { icono } from './carta.js';
import { cabecera, hojaPalabra } from './piezas.js';

// "hoy a las 12:00", "mañana a las 12:00" o "el 3 de enero a las 12:00".
function cuando(f) {
  const d = new Date(f), hoy = new Date(), dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }), n = Math.round((dia(d) - dia(hoy)) / 864e5);
  return `${n === 0 ? 'hoy' : n === 1 ? 'mañana' : `el ${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`} a las ${hora}`;
}

export function montar(raiz) {
  let t = null, vivo = true, fallo = null;
  function dibujar() {
    if (!vivo) return;
    const abierto = !!raiz.querySelector('.crt-detodos')?.open;
    const admin = gente.yo()?.es_admin, todas = datos.todo() ? datos.todas() : t?.todas;
    const palabra = (p) => (p.descubierta ? html`<s>${p.palabra}</s>` : p.palabra);
    const ahora = t?.pistas.filter((p) => p.turno === t.turno) ?? [], otras = t?.pistas.filter((p) => p.turno !== t.turno) ?? [];
    pintar(raiz, html`<div class="pagina crt-pag crt-tablon">${cabecera('pistas')}
      <div><h2>Pistas de ahora</h2><p class="suave" style="margin-top:6px">Tus pistas: palabras sueltas de cartas que no tienes, primero las que nadie ha descubierto. No se dice de qué carta son. ${t ? `Cambian ${cuando(t.proxima)}.` : ''}</p></div>
      ${!t && html`<p class="vacio">${fallo ?? 'Cargando…'}</p>`}
      ${t && todas && html`<div class="panel crt-todas"><b>Ya tienes todas las cartas</b><span>Toca crear más.</span><a class="boton principal" href="#/cartas/nueva">${icono('mas', 18)}Crear carta</a></div>`}
      ${t && !todas && !ahora.length && html`<p class="panel vacio">Ahora no hay pistas.</p>`}
      ${ahora.map((p) => html`<div class="panel crt-pista">${admin ? html`<button data-p="${p.id}">${palabra(p)}</button>` : html`<span>${palabra(p)}</span>`}
        ${admin && p.avisos > 0 && html`<button class="crt-rojo" style="border:0;min-height:44px" data-p="${p.id}">${icono('aviso', 14)}${p.avisos} ${p.avisos === 1 ? 'aviso' : 'avisos'}</button>`}
        ${p.descubierta ? html`<span class="crt-aviso">${p.por && gente.avatar(p.por, 24)}</span>`
          : html`<button class="crt-aviso" data-aviso="${p.id}" aria-pressed="${String(p.avisada)}">${icono('aviso', 14)}${p.avisada ? 'Avisado' : '¿Sin sentido?'}</button>`}</div>`)}
      ${otras.length > 0 && html`<h2 class="etiqueta">Pistas anteriores</h2><div class="crt-palabras">${otras.map((p) => {
        const dentro = html`${palabra(p)}${p.descubierta && p.por && gente.avatar(p.por, 20)}${admin && p.avisos > 0 && html`<span style="color:var(--c-peligro)">${p.avisos}</span>`}`;
        return admin ? html`<button data-p="${p.id}">${dentro}</button>` : html`<span>${dentro}</span>`;
      })}</div>`}
      ${admin && t?.de_todos?.length > 0 && html`<details class="crt-detodos" ${abierto ? 'open' : ''}><summary class="etiqueta">Pistas de todos (admin)</summary><div class="panel">${t.de_todos.map((p) => html`<button class="fila" data-p="${p.id}">
        <span class="crece"><b>${p.palabra}</b><small>${p.personas.map((u) => gente.nombreDe(u)).join(', ')}</small></span>${p.avisos > 0 && html`<span style="color:var(--c-peligro);font-size:13px">${p.avisos} ${p.avisos === 1 ? 'aviso' : 'avisos'}</span>`}</button>`)}</div></details>`}</div>`);
  }
  const cargar = async () => {
    try { t = await datos.tablon(); fallo = null; cache.guardar('cartas-pistas', t); } catch (x) { fallo = mensaje(x); }
    dibujar();
  };
  const pulsar = async (e) => {
    const a = e.target.closest('[data-aviso]'), b = e.target.closest('[data-p]');
    if (a) {
      const p = t.pistas.find((x) => x.id === a.dataset.aviso);
      p.avisada = !p.avisada;
      dibujar();
      raiz.querySelector(`[data-aviso="${p.id}"]`)?.focus({ preventScroll: true });
      try { await datos.avisar(p.id, p.avisada); if (gente.yo()?.es_admin) cargar(); }
      catch (x) { p.avisada = !p.avisada; dibujar(); aviso(mensaje(x)); }
    }
    if (b) hojaPalabra((b.closest('.crt-detodos') ? t.de_todos : t.pistas).find((x) => x.id === b.dataset.p), cargar);
  };
  raiz.addEventListener('click', pulsar);
  const bajas = [gente.alCambiar(dibujar), datos.alCambiar(dibujar), datos.enDirecto(cargar)];
  dibujar();
  cache.leer('cartas-pistas').then((g) => { if (g && !t) { t = g; dibujar(); } });
  datos.refrescar().catch(console.warn);
  cargar();
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}
