// Perfil (#/perfil): quien eres y lo que cuelga de ahi. Se abre desde el avatar del inicio.
import { html, pintar, crudo } from '../core/html.js';
import { icono, dibujo } from '../core/iconos.js';
import { Icono } from '../core/ui.js';
import * as gente from '../core/gente.js';
import { volver } from '../app.js';
import { botonVolver } from '../core/volver.js';
import { Widgets } from '../core/widgets.js';
import { ICONOS_APP, iconoApp } from '../core/iconos-app.js';

const RUEDA = 'M10.200 2h3.600l.5 2.800 1.700.7 2.300-1.600 2.500 2.500-1.600 2.300.7 1.700 2.800.5v3.600l-2.800.5-.7 1.700 1.600 2.300-2.500 2.500-2.300-1.600-1.700.7-.5 2.800h-3.600l-.5-2.800-1.700-.7-2.300 1.600-2.500-2.500 1.600-2.300-.7-1.700-2.800-.5v-3.600l2.800-.5.7-1.700-1.600-2.300 2.500-2.500 2.300 1.600 1.700-.7zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z';
const DENTRO = { ajustes: () => import('./ajustes.js'), icono: () => import('./icono.js'), notificaciones: () => import('./notificaciones.js'),
  widgets: () => import('./widgets.js'), tema: () => import('./temas.js'), fondo: () => import('./temas.js').then((m) => ({ montar: m.montarFondo })) };

export function montar(raiz, [sub] = []) {
  if (DENTRO[sub]) {
    let fin = null, vivo = true;
    DENTRO[sub]().then((m) => { if (vivo) fin = m.montar(raiz); });
    return () => { vivo = false; fin?.(); };
  }
  let actual = Icono ? null : window.putedexIcono.leer(); // que icono esta puesto (en la web, el del navegador)
  function dibujar() {
    const yo = gente.yo(), n = gente.gente().length;
    pintar(raiz, html`<div class="pagina">
      <header class="cabecera">${botonVolver()}<h1>Perfil</h1><a class="cuadrado" href="#/perfil/ajustes" aria-label="Ajustes">${dibujo(RUEDA, 18)}</a></header>
      <div class="perfil-yo">${gente.avatar(yo?.id, 84)}<h2>${yo?.nombre ?? ''}</h2>${yo?.es_admin && html`<span>Admin</span>`}</div>
      <div class="panel">
        ${actual !== null && html`<a class="fila" href="#/perfil/icono">${crudo(iconoApp(actual, 20))}<span class="crece">Icono de la app<small>${ICONOS_APP.find((v) => v.id === actual)?.nombre ?? 'Oscuro'}</small></span>${icono('adelante', 14)}</a>`}
        <a class="fila" href="#/perfil/ajustes">${dibujo(RUEDA, 18)}<span class="crece">Ajustes<small>Foto, nombre, código, color y tema</small></span>${icono('adelante', 14)}</a>
        <a class="fila" href="#/perfil/notificaciones">${icono('campana', 18)}<span class="crece">Notificaciones<small>Cuáles quieres y a qué horas no</small></span>${icono('adelante', 14)}</a>
        ${Widgets && html`<a class="fila" href="#/perfil/widgets">${icono('widgets', 18)}<span class="crece">Widgets<small>Para la pantalla de inicio del móvil</small></span>${icono('adelante', 14)}</a>`}
        ${yo?.es_admin && html`<a class="fila" href="#/admin">${icono('escudo', 18)}<span class="crece">Panel de admin<small>${n === 1 ? '1 persona' : `${n} personas`}</small></span>${icono('adelante', 14)}</a>`}
      </div></div>`);
  }
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/'); };
  raiz.addEventListener('click', pulsar);
  dibujar();
  Icono?.leer().then((r) => { actual = r.nombre ?? (r.claro ? 'claro' : 'oscuro'); dibujar(); }, () => {});
  const baja = gente.alCambiar(dibujar);
  return () => { baja(); raiz.removeEventListener('click', pulsar); };
}
