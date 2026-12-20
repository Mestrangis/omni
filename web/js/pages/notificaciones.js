// Perfil > Notificaciones (#/perfil/notificaciones): si llegan a este dispositivo, cuales quiero y a que horas no.
import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { aviso } from '../core/ui.js';
import { mensaje } from '../core/nube.js';
import * as avisos from '../core/avisos.js';
import * as push from '../core/push.js';
import { alCambiarPlano } from '../core/vida.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';

const DICE = {
  si: 'Activadas en este dispositivo', no: 'Desactivadas en este dispositivo', bloqueadas: push.plataforma === 'web' ? 'Bloqueadas en el navegador' : 'Bloqueadas en el sistema',
  instalar: 'Primero hay que instalar la app', sin: 'No disponibles en este navegador', cerrado: 'Aún no están disponibles',
};
const PASOS = {
  android: ['Toca «Abrir los ajustes de Android».', 'Enciende «Permitir notificaciones».', 'Vuelve aquí y activa el interruptor.'],
  iphone: ['Abre los Ajustes del iPhone.', 'Entra en Notificaciones y busca Putedex.', 'Enciende «Permitir notificaciones» y vuelve aquí.'],
  web: ['Pulsa el icono que hay a la izquierda de la dirección, arriba en el navegador.', 'En Notificaciones, elige «Permitir».', 'Recarga esta página y activa el interruptor.'],
};
const interruptor = (nombre, si, datos, parado) => html`<button type="button" class="interruptor" role="switch" aria-label="${nombre}" aria-checked="${String(si)}" ${datos} ${parado ? 'disabled' : ''}></button>`;

export function montar(raiz) {
  let vivo = true, apagados = null, estado = null, silencio, franja = { desde: '02:00', hasta: '10:00' }, ocupado = false;
  function dibujar() {
    if (!vivo) return;
    const pasos = estado === 'bloqueadas' && PASOS[push.plataforma];
    pintar(raiz, html`<div class="pagina">${cabeceraDentro('Perfil', 'Notificaciones')}
      <section class="bloque"><div class="panel"><div class="fila">${icono('campana', 20)}<span class="crece">Notificaciones<small>${ocupado ? 'Un momento…' : DICE[estado] ?? 'Mirando…'}</small></span>
          ${interruptor('Notificaciones en este dispositivo', estado === 'si', html`data-general`, ocupado || !['si', 'no'].includes(estado))}</div>
        ${pasos && html`<ol class="pasos push-pasos">${pasos.map((p) => html`<li><span>${p}</span></li>`)}</ol>`}
        ${pasos && push.plataforma === 'android' && html`<button type="button" class="fila" data-movil>${icono('movil', 20)}<span class="crece">Abrir los ajustes de Android</span>${icono('adelante', 16)}</button>`}
        ${estado === 'instalar' && html`<a class="fila" href="#/instalar">${icono('movil', 20)}<span class="crece">Cómo instalarla<small>En el iPhone solo llegan con la app en la pantalla de inicio</small></span>${icono('adelante', 16)}</a>`}
        <a class="fila" href="#/avisos">${icono('nota', 20)}<span class="crece">Últimos avisos</span>${icono('adelante', 16)}</a></div></section>
      <section class="bloque"><div class="panel"><div class="fila"><span class="crece">No molestar<small>Lo que llegue en esas horas se guarda y te llega junto al acabar</small></span>${interruptor('No molestar', !!silencio, html`data-silencio`, silencio === undefined)}</div>
        ${silencio && html`<div class="fila push-horas"><label>De <input type="time" name="desde" value="${silencio.desde}" required></label><label>a <input type="time" name="hasta" value="${silencio.hasta}" required></label></div>`}</div></section>
      ${HERRAMIENTAS.map((h) => [h, avisos.TIPOS.filter(([t]) => t.startsWith(`${h.id}-`))]).filter(([, l]) => l.length).map(([h, l]) => html`<section class="bloque"><h2 class="etiqueta">${h.nombre}</h2><div class="panel">${l.map(([t, n, d]) => html`<div class="fila"><span class="crece">${n}<small>${d}</small></span>
        ${interruptor(n, !!apagados && !apagados.includes(t), html`data-tipo="${t}"`, !apagados)}</div>`)}</div></section>`)}
      <p class="suave">Lo que apagues aquí no te llegará en ningún dispositivo. Los avisos del admin llegan siempre que las notificaciones estén activadas.</p></div>`);
  }
  const mirar = async () => { try { estado = await push.estado(); } catch (x) { aviso(mensaje(x)); } dibujar(); };
  const guardarSilencio = async (s) => {
    const antes = silencio;
    silencio = s;
    if (s) franja = s;
    if (!!antes !== !!s) dibujar();
    try { await avisos.callar(s); } catch (x) { silencio = antes; aviso(mensaje(x)); dibujar(); }
  };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/perfil');
    if (t('[data-movil]')) return push.ajustesDelMovil();
    if (t('[data-general]')) {
      if (ocupado) return;
      ocupado = true;
      const va = estado === 'si' ? push.desactivar() : push.activar(); // antes de repintar: el permiso se pide con el toque
      dibujar();
      try { estado = await va; } catch (x) { aviso(mensaje(x)); await mirar(); }
      ocupado = false;
      return dibujar();
    }
    if (t('[data-silencio]')) return guardarSilencio(silencio ? null : franja);
    const b = t('[data-tipo]');
    if (!b || !apagados) return;
    const k = b.dataset.tipo, antes = apagados, encender = apagados.includes(k);
    apagados = encender ? apagados.filter((x) => x !== k) : [...apagados, k];
    dibujar();
    raiz.querySelector(`[data-tipo="${k}"]`)?.focus({ preventScroll: true });
    try { await avisos.ajustar(k, encender); } catch (x) { apagados = antes; aviso(mensaje(x)); dibujar(); }
  };
  const cambiar = (e) => {
    if (!e.target.matches('.push-horas input')) return;
    const [desde, hasta] = [...raiz.querySelectorAll('.push-horas input')].map((i) => i.value);
    if (!desde || !hasta) return;
    if (desde === hasta) return aviso('Las dos horas no pueden ser la misma.');
    guardarSilencio({ desde, hasta });
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('change', cambiar);
  dibujar();
  mirar();
  avisos.apagados().then((l) => { apagados = l; dibujar(); }, (x) => aviso(mensaje(x)));
  avisos.silencio().then((s) => { silencio = s; if (s) franja = s; dibujar(); }, console.warn);
  const baja = alCambiarPlano((v) => { if (v && !ocupado) mirar(); }); // al volver de los ajustes del sistema
  return () => { vivo = false; baja(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('change', cambiar); };
}
