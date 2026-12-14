// Tablon de pistas: palabras de cartas que nadie encuentra.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as cache from '../../core/cache.js';
import * as datos from './datos.js';
import { icono } from './carta.js';
import { cabecera, hojaPalabra } from './piezas.js';

export function montar(raiz) {
  let t = null, vivo = true, fallo = null;
  function dibujar() {
    if (!vivo) return;
    const admin = gente.yo()?.es_admin, dias = datos.todo()?.reglas.antiguedad ?? 30;
    const palabra = (p) => (p.descubierta ? html`<s>${p.palabra}</s>` : p.palabra);
    const ahora = t?.pistas.filter((p) => p.semana === t.semana) ?? [], otras = t?.pistas.filter((p) => p.semana !== t.semana) ?? [];
    pintar(raiz, html`<div class="pagina crt-pag">${cabecera('pistas')}
      <div><h2>Pistas de la semana</h2><p class="suave" style="margin-top:6px">Palabras sueltas de cartas que nadie ha descubierto en ${dias === 1 ? 'un día' : `${dias} días`}. No se dice de qué carta son. Cambian el lunes.</p></div>
      ${!t && html`<p class="vacio">${fallo ?? 'Cargando…'}</p>`}
      ${t && !ahora.length && html`<p class="panel vacio">Esta semana no hay pistas: no quedan cartas sin descubrir tan antiguas.</p>`}
      ${ahora.map((p) => html`<div class="panel crt-pista">${admin ? html`<button data-p="${p.id}">${palabra(p)}</button>` : html`<span>${palabra(p)}</span>`}
        ${admin && p.avisos > 0 && html`<button class="crt-rojo" style="border:0;min-height:44px" data-p="${p.id}">${icono('aviso', 14)}${p.avisos} ${p.avisos === 1 ? 'aviso' : 'avisos'}</button>`}
        ${p.descubierta ? html`<span class="crt-aviso">${gente.avatar(p.por, 24)}</span>`
          : html`<button class="crt-aviso" data-aviso="${p.id}" aria-pressed="${String(p.avisada)}">${icono('aviso', 14)}${p.avisada ? 'Avisado' : '¿Sin sentido?'}</button>`}</div>`)}
      ${otras.length > 0 && html`<h2 class="etiqueta">Semanas anteriores</h2><div class="crt-palabras">${otras.map((p) => {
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
