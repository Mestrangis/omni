// Lo comun de Porras: iconos, etiquetas de estado y plazos.
import { html } from '../../core/html.js';
import { dibujo, icono as comun } from '../../core/iconos.js';
import { diaCorto, hora } from '../../core/ui.js';

export const ACENTO = '#8A5A1F';
export const TRAZOS = {
  boleto: 'M3 5h18v4.2a2.8 2.8 0 0 0 0 5.6V19H3v-4.2a2.8 2.8 0 0 0 0-5.6zm6.5 2.6v1.8h1.8V7.6zm0 3.5v1.8h1.8v-1.8zm0 3.5v1.8h1.8v-1.8z',
  copa: 'M7 3h10v2h3v2.5A4.5 4.5 0 0 1 16.3 12 5 5 0 0 1 13 14.8V17h3v4H8v-4h3v-2.2A5 5 0 0 1 7.7 12 4.5 4.5 0 0 1 4 7.5V5h3zM5.8 6.8v.7c0 1.2.6 2.2 1.5 2.7-.2-.6-.3-1.3-.3-2V6.8zm11.2 0v1.4c0 .7-.1 1.4-.3 2 .9-.5 1.5-1.5 1.5-2.7v-.7z',
  candado: 'M7 10V8a5 5 0 0 1 10 0v2h2v11H5V10zm2.5 0h5V8a2.5 2.5 0 0 0-5 0z',
};
export const icono = (n, t = 20) => (TRAZOS[n] ? dibujo(TRAZOS[n], t) : comun(n, t));
export const cabecera = (titulo, extra = '') => html`<header class="cabecera"><button class="cuadrado" data-volver aria-label="Volver">${comun('atras', 20)}</button><h1 style="font-size:22px">${titulo}</h1>${extra}</header>`;
export const enumerar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);

export const ESTADOS = {
  abierta: { nombre: 'Abierta', clase: 'abierta' },
  cerrada: { nombre: 'Esperando resultado', clase: 'cerrada' },
  resuelta: { nombre: 'Resuelta', clase: 'resuelta' },
  cancelada: { nombre: 'Cancelada', clase: 'cancelada' },
};
export const sello = (e) => html`<span class="po-sello ${ESTADOS[e].clase}">${ESTADOS[e].nombre}</span>`;

// "Cierra en 3 días", "Cierra hoy a las 22:00"...
export function plazo(cierre) {
  const ms = new Date(cierre) - Date.now();
  if (ms <= 0) return `Cerró el ${diaCorto(cierre)} a las ${hora(cierre)}`;
  const h = ms / 36e5;
  if (h < 1) return `Cierra en ${Math.max(1, Math.round(ms / 6e4))} min`;
  const hoy = new Date().toDateString() === new Date(cierre).toDateString();
  if (hoy) return `Cierra hoy a las ${hora(cierre)}`;
  const d = Math.ceil(h / 24);
  return d <= 7 ? `Cierra en ${d === 1 ? '1 día' : `${d} días`} (${diaCorto(cierre)}, ${hora(cierre)})` : `Cierra el ${diaCorto(cierre)} a las ${hora(cierre)}`;
}
export const TIPOS = { numero: 'Un número', fecha: 'Una fecha', opcion: 'Una de varias opciones' };
