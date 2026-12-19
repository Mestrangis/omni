// Tablon de pistas: palabras de cartas que nadie encuentra.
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
    const admin = gente.yo()?.es_admin;
    const palabra = (p) => (p.descubierta ? html`<s>${p.palabra}</s>` : p.palabra);
    const ahora = t?.pistas.filter((p) => p.turno === t.turno) ?? [], otras = t?.pistas.filter((p) => p.turno !== t.turno) ?? [];
    pintar(raiz, html`<div class="pagina crt-pag crt-tablon">${cabecera('pistas')}
      <div><h2>Pistas de ahora</h2><p class="suave" style="margin-top:6px">Palabras sueltas de cartas que nadie ha descubierto y que tú no tienes. No se dice de qué carta son. ${t ? `Cambian ${cuando(t.proxima)}.` : ''}</p></div>
      ${!t && html`<p class="vacio">${fallo ?? 'Cargando…'}</p>`}
      ${t?.todas && html`<div class="panel crt-todas"><b>Todas las cartas han sido descubiertas</b><span>Toca crear más.</span><a class="boton principal" href="#/cartas/nueva">${icono('mas', 18)}Crear carta</a></div>`}
      ${t && !t.todas && !ahora.length && html`<p class="panel vacio">${t.ya_tienes ? 'Ya tienes todas las cartas de las pistas de hoy' : 'Ahora no hay pistas.'}</p>`}
      ${ahora.map((p) => html`<div class="panel crt-pista">${admin ? html`<button data-p="${p.id}">${palabra(p)}</button>` : html`<span>${palabra(p)}</span>`}
        ${admin && p.avisos > 0 && html`<button class="crt-rojo" style="border:0;min-height:44px" data-p="${p.id}">${icono('aviso', 14)}${p.avisos} ${p.avisos === 1 ? 'aviso' : 'avisos'}</button>`}
        ${p.descubierta ? html`<span class="crt-aviso">${gente.avatar(p.por, 24)}</span>`
          : html`<button class="crt-aviso" data-aviso="${p.id}" aria-pressed="${String(p.avisada)}">${icono('aviso', 14)}${p.avisada ? 'Avisado' : '¿Sin sentido?'}</button>`}</div>`)}
      ${otras.length > 0 && html`<h2 class="etiqueta">Pistas anteriores</h2><div class="crt-palabras">${otras.map((p) => {
        const dentro = html`${palabra(p)}${p.descubierta && gente.avatar(p.por, 20)}${admin && p.avisos > 0 && html`<span style="color:var(--c-peligro)">${p.avisos}</span>`}`;
        return admin ? html`<button data-p="${p.id}">${dentro}</button>` : html`<span>${dentro}</span>`;
      })}</div>`}</div>`);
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
    if (b) hojaPalabra(t.pistas.find((x) => x.id === b.dataset.p), cargar);
  };
  raiz.addEventListener('click', pulsar);
  const bajas = [gente.alCambiar(dibujar), datos.alCambiar(dibujar), datos.enDirecto(cargar)];
  dibujar();
  cache.leer('cartas-pistas').then((g) => { if (g && !t) { t = g; dibujar(); } });
  datos.cargarCache();
  cargar();
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}
