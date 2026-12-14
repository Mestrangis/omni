// La franja: imagen o color, velado y contenido. La usan la lista y la vista previa.
import { html, escapar, crudo } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { diaCorto, hora, dias } from '../../core/ui.js';
import { miniatura } from '../../core/gente.js';
import { LETRAS, TIPOS, fuente, tiempoDe, ajustar } from './estilo.js';
import { procedencia, valorDe } from './datos.js';

// Fondo completo: color o imagen, tinte y velado. Las URL no llevan comillas ni parentesis (lo exige la base de datos).
export const fondo = (c, ancho) => html`<div class="cnt-fondo" style="${crudo(escapar(
  `background-color:${c.color_fondo};${c.imagen_url ? `background-image:url("${miniatura(c.imagen_url, ancho)}")` : ''}`))}"></div>
  ${c.imagen_url && html`<div class="cnt-tinte" style="background:${c.color_fondo}"></div>`}
  <div class="cnt-velo${c.imagen_url ? ' foto' : ''}"></div>`;

export function pieDe(c, personas) {
  const p = procedencia(c, personas);
  if (c.tipo === 'cuenta') return { texto: `${diaCorto(c.hasta)} · ${hora(c.hasta)} · ${p.texto}` };
  if (c.tipo === 'tiempo' && c.record_segundos) return { texto: `Récord ${dias(Math.floor(c.record_segundos / 86400))}`, icono: 'record' };
  if (c.tipo === 'contador' && c.desde && c.mostrar_desde) return { ...p, texto: `${p.texto} · desde ${diaCorto(c.desde)}` };
  return p;
}

// modo: '' (vista previa), 'ver' (se abre) o 'sumar' (se abre y el numero suma)
export function franja(c, { modo = '', gemela = false, personas } = {}) {
  const l = LETRAS[c.tipografia], f = fuente(c), pie = pieDe(c, personas);
  return html`<section class="cnt-franja${gemela ? ' gemela' : ''}" data-id="${c.id}">
    ${modo === 'sumar' && html`<div class="cnt-detras" aria-hidden="true">${icono('nota', 22)}<b>+1 y nota</b></div>`}
    <div class="cnt-capa">${fondo(c, 1000)}
      ${modo && html`<a class="cnt-abrir" draggable="false" href="#/contadores/${c.id}" aria-label="Abrir ${c.titulo}"></a>`}
      <div class="cnt-cont">
        <div class="cnt-izq">
          <div class="cnt-tipo">${icono(c.tipo, 13)}${TIPOS[c.tipo]}</div>
          <div class="cnt-tit" style="${f.titulo}font-size:${l.titulo}px">${c.titulo || 'Título del marcador'}</div>
          <div class="cnt-pie">${pie.icono && icono(pie.icono, 13)}<span>${pie.texto}</span></div>
        </div>
        <div class="cnt-der">${c.tipo === 'contador'
          ? html`<${modo === 'sumar' ? 'button' : 'div'} class="cnt-num" style="${f.numero}" ${modo === 'sumar' ? html`aria-label="Sumar uno a ${c.titulo}"` : ''}><span data-num></span></${modo === 'sumar' ? 'button' : 'div'}>`
          : html`<div class="cnt-num" style="${f.numero}"><span class="cnt-mide"><span data-num></span><small class="${c.tipo}">${c.tipo === 'tiempo' ? 'D' : 'días'}</small></span></div>
            <div class="cnt-reloj${c.tipo === 'tiempo' ? ' mono' : ''}" data-reloj></div>`}</div>
      </div>
    </div></section>`;
}

// Pone el numero (o el tiempo) sin repintar la franja. Devuelve si ha cambiado.
export function ponerNumero(sec, c, siempre = false, base = LETRAS[c.tipografia].num, ancho = sec.clientWidth * 0.58) {
  const n = sec.querySelector('[data-num]');
  const t = c.tipo === 'contador' ? null : tiempoDe(c);
  const texto = String(t ? t.d : valorDe(c));
  if (t) sec.querySelector('[data-reloj]').textContent = t.reloj;
  if (n.textContent === texto && !siempre) return false;
  n.textContent = texto;
  const unidad = sec.querySelector('small.cuenta');
  if (unidad) unidad.textContent = texto === '1' ? 'día' : 'días';
  ajustar(n.closest('.cnt-mide') ?? n, base, ancho);
  return true;
}
