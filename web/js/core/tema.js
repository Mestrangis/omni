// Apariencia: Sistema (por defecto), Claro u Oscuro. Se guarda en este dispositivo.
// El modo oscuro general (html.noche) no se aplica en las herramientas con estilo propio (las de "oscura" o "propio").
import { Barra } from './ui.js';

export const MODOS = [['sistema', 'Como el sistema'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
const sistema = matchMedia('(prefers-color-scheme: dark)');
let herramienta = null;
export const modo = () => { try { return localStorage.getItem('tema') ?? 'sistema'; } catch { return 'sistema'; } };
export const nocheGeneral = () => (modo() === 'sistema' ? sistema.matches : modo() === 'oscuro');

// Lo llama app.js al cambiar de pantalla, con la herramienta abierta (o null).
export function aplicar(h = herramienta) {
  herramienta = h;
  const raiz = document.documentElement, oscura = !!h?.oscura;
  const noche = !oscura && !h?.propio && nocheGeneral();
  const tono = typeof h?.oscura === 'string' ? h.oscura : '#0A0A0B';
  raiz.classList.toggle('oscuro', oscura);
  raiz.classList.toggle('noche', noche);
  raiz.classList.toggle('propio', !!h?.propio);
  raiz.style.setProperty('--fondo-oscuro', h?.propio || tono);
  document.querySelector('meta[name=theme-color]').content = h?.propio || (oscura ? tono : noche ? '#17181B' : '#FFFFFF');
  Barra?.setStyle({ style: oscura || noche ? 'DARK' : 'LIGHT' }).catch(() => {});
}
export function poner(m) {
  try { localStorage.setItem('tema', m); } catch { /* sin almacenamiento */ }
  aplicar();
}
sistema.addEventListener('change', () => aplicar());
