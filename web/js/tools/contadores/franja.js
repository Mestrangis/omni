// La franja: imagen o color, velado y contenido. La usan la lista y la vista previa.
import { html, escapar, crudo } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { diaCorto, hora, dias } from '../../core/ui.js';
import { miniatura, avatar, nombreDe, anchoPara } from '../../core/gente.js';
import { miId } from '../../core/nube.js';
import * as novedades from '../../core/novedades.js';
import { LETRAS, TIPOS, fuente, medidas, tiempoDe, ajustar, enClaro } from './estilo.js';
import { temaDe } from './temas.js';
import { escena, medir } from './escenas.js';
import { procedencia, valorDe, lider, vistaDe, nombrePeriodo, participa, fotoSiempre } from './datos.js';
import { hayCamara } from '../../core/imagenes.js';
import { pendientes } from './cola.js';

// Fondo completo: color o imagen, tinte, capa del tema y velado. Las URL no llevan comillas ni parentesis (lo exige la base de datos).
// capa: 'lista' o 'detalle' (con las frases de los bocadillos de Gilipolleces); sin capa, el tema solo pone su color.
export function fondo(c, ancho, capa = null, frases = null) {
  const t = temaDe(c), color = t?.fondo ?? c.color_fondo;
  return html`<div class="cnt-fondo" style="${crudo(escapar(
    `background-color:${color};${c.imagen_url ? `background-image:url("${miniatura(c.imagen_url, ancho)}")` : ''}`))}"></div>
  ${c.imagen_url && !t && html`<div class="cnt-tinte" style="background:${color}"></div>`}${t && capa && escena(c, capa, { frases })}
  <div class="cnt-velo${t ? ' tema' : ''}${c.imagen_url ? ' foto' : ''}"></div>`;
}
// Clase y colores de acento para la franja o la cabecera de un contador con tema.
// "clara": color automatico sobre un fondo claro, con todo el texto en oscuro.
export const acentos = (c) => { const t = temaDe(c); return { clase: t ? ` cnt-tema cnt-t-${c.tema}` : enClaro(c) ? ' clara' : '', estilo: t ? `--acento:${t.acento};--sobre:${t.sobre}` : '' }; };

export function pieDe(c, personas) {
  const p = procedencia(c, personas);
  if (c.tipo === 'competicion') return { texto: vistaDe(c) === 'actual' ? nombrePeriodo(c, true) : 'Histórico' };
  if (c.tipo === 'cuenta') return { texto: `${diaCorto(c.hasta)} · ${hora(c.hasta)} · ${p.texto}` };
  if (c.tipo === 'tiempo' && c.record_segundos) return { texto: `Récord ${dias(Math.floor(c.record_segundos / 86400))}`, icono: 'record' };
  if (c.tipo === 'contador' && c.desde && c.mostrar_desde) return { ...p, texto: `${p.texto} · desde ${diaCorto(c.desde)}` };
  return p;
}

// Los +1 que esperan a que haya conexion.
export const textoPendientes = (n) => (n === 1 ? '1 pendiente' : `${n} pendientes`);
export function barraPendientes(c) {
  const n = pendientes(c.id).length;
  return n > 0 && html`<div class="cnt-avisonota cnt-espera" role="status">${icono('tiempo', 16)}<span>${textoPendientes(n)} de enviar. ${n === 1 ? 'Se manda solo' : 'Se mandan solos'} al volver la conexión</span><button type="button" data-a="despendiente">Deshacer</button></div>`;
}

// modo: '' (vista previa), 'ver' (se abre) o 'sumar' (se abre y, deslizando, suma)
export function franja(c, { modo = '', gemela = false, personas } = {}) {
  const l = LETRAS[c.tipografia], f = fuente(c), pie = pieDe(c, personas), a = acentos(c);
  return html`<section class="cnt-franja${gemela ? ' gemela' : ''}${a.clase}" data-id="${c.id}" ${a.estilo && html`style="${a.estilo}"`}>
    ${modo === 'sumar' && html`<div class="cnt-detras" aria-hidden="true"><span class="uno">${icono(fotoSiempre(c) && hayCamara ? 'camara' : 'mas', 22)}<b>+1</b></span><span class="dos">${icono('camara', 30)}<b>+1 y foto</b></span></div>`}
    <div class="cnt-capa">${fondo(c, anchoPara(Math.min(innerWidth, 620)), 'lista')}
      ${modo && html`<span class="cnt-asa" aria-hidden="true">${icono('asa', 18)}</span><a class="cnt-abrir" draggable="false" href="#/contadores/${c.id}" aria-label="Abrir ${c.titulo}"></a>`}${modo === 'sumar' && html`<button type="button" class="cnt-mas-raton" data-mas="${c.id}" aria-label="Sumar 1 a ${c.titulo}">+1</button>`}
      <div class="cnt-cont">
        <div class="cnt-izq">
          <div class="cnt-tipo">${icono(c.tipo, 13)}${TIPOS[c.tipo]}${modo && novedades.marca(c.id)}${modo && pendientes(c.id).length > 0 && html`<span class="cnt-pend">${icono('tiempo', 11)}${textoPendientes(pendientes(c.id).length)}</span>`}</div>
          <div class="cnt-tit" style="${f.titulo}font-size:${l.titulo}px">${c.titulo || 'Título del marcador'}</div>
          ${c.tipo === 'competicion' ? cabeza(c, pie) : html`<div class="cnt-pie">${pie.icono && icono(pie.icono, 13)}<span>${pie.texto}</span></div>`}
        </div>
        <div class="cnt-der">${c.tipo === 'competicion' ? miCuenta(c, modo) : c.tipo === 'contador'
          ? html`<div class="cnt-num" style="${f.numero}"><span data-num></span></div>`
          : html`<div class="cnt-num" style="${f.numero}"><span class="cnt-mide"><span data-num></span><small class="${c.tipo}">${c.tipo === 'tiempo' ? 'D' : 'días'}</small></span></div>
            <div class="cnt-reloj${c.tipo === 'tiempo' ? ' mono' : ''}" data-reloj></div>`}</div>
      </div>
    </div></section>`;
}

// Competicion: quien va primero (con su foto y su numero) y, a la derecha, mi cuenta (o "Unirme").
function cabeza(c, pie) {
  const l = lider(c);
  return html`<div class="cnt-pie cnt-lider">${l ? html`${avatar(l.usuario, 22, true)}<span>${l.usuario === miId() ? 'Vas primero' : nombreDe(l.usuario)} <b>${l.n}</b></span>`
    : html`<span>Nadie ha sumado aún</span>`}<span class="cnt-periodo">· ${pie.texto}</span></div>`;
}
function miCuenta(c, modo) {
  if (!participa(c) && modo) {
    return c.abierta && !c.archivado ? html`<button class="cnt-unirme" data-unirme="${c.id}">${icono('mas', 16)}Unirme</button>`
      : html`<div class="cnt-num cnt-fuera"><small>No participas</small></div>`;
  }
  return html`<div class="cnt-num cnt-mia" style="${fuente(c).numero}"><span class="cnt-yo">Tú</span><span data-num></span></div>`;
}

// Pone el numero (o el tiempo) sin repintar la franja. Devuelve si ha cambiado.
export function ponerNumero(sec, c, siempre = false, base = medidas(c).num, ancho = sec.clientWidth * 0.58) {
  const n = sec.querySelector('[data-num]');
  if (!n) return false;
  const t = c.tipo === 'contador' || c.tipo === 'competicion' ? null : tiempoDe(c);
  const texto = String(t ? t.d : valorDe(c));
  if (siempre || n.textContent !== texto) medir(sec.closest('.cnt-escenario') ?? sec, c, valorDe(c));
  if (t) sec.querySelector('[data-reloj]').textContent = t.reloj;
  if (n.textContent === texto && !siempre) return false;
  n.textContent = texto;
  const unidad = sec.querySelector('small.cuenta');
  if (unidad) unidad.textContent = texto === '1' ? 'día' : 'días';
  ajustar(n.closest('.cnt-mide') ?? n, base, ancho);
  return true;
}
