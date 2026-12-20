// Apariencia. El modo (Sistema, Claro u Oscuro) es de este dispositivo; el tema de la base (inicio, perfil, ajustes, admin,
// menus y avisos), el acento y el fondo propio son de cada persona: se guardan en la base de datos y aqui, para que se
// apliquen al abrir sin destello (lo hace el script de index.html, window.putedexTema).
// Las herramientas mantienen su estilo con cualquier tema. El modo oscuro general (html.noche) no se aplica en las que
// tienen estilo propio (las de "oscura" o "propio").
import { Barra } from './ui.js';

export const MODOS = [['sistema', 'Como el sistema'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
export const TEMAS = [
  ['clasico', 'Clásico', 'Claro y oscuro'], ['grafito', 'Grafito', 'Solo oscuro'], ['tapete', 'Tapete', 'Solo oscuro'],
  ['cartel', 'Cartel', 'Solo oscuro'], ['nacar', 'Nácar', 'Solo claro'], ['atardecer', 'Atardecer', 'Claro y oscuro'],
  ['neon', 'Noche de neón', 'Solo oscuro'], ['papel', 'Papel', 'Solo claro'], ['foto', 'Tu foto', 'Según la foto'],
];
const T = window.putedexTema;
const sistema = matchMedia('(prefers-color-scheme: dark)');
let herramienta = null;
export const modo = () => { try { return localStorage.getItem('tema') ?? 'sistema'; } catch { return 'sistema'; } };
export const nocheGeneral = () => (modo() === 'sistema' ? sistema.matches : modo() === 'oscuro');
export const apariencia = () => T.guardada();
export const temaActual = () => T.temaDe(apariencia());
export const nombreTema = () => TEMAS.find(([t]) => t === temaActual())?.[1] ?? 'Clásico';
export const unModo = (t) => T.unModo(t) || t === 'foto';
export const oscuroCon = (a) => T.oscuro(a);

// Lo llama app.js al cambiar de pantalla, con la herramienta abierta (o null).
export function aplicar(h = herramienta) {
  herramienta = h;
  const raiz = document.documentElement, oscura = !!h?.oscura, base = !h;
  const enBase = T.poner(base);
  const noche = base ? enBase : !oscura && !h?.propio && nocheGeneral();
  const tono = typeof h?.oscura === 'string' ? h.oscura : '#0A0A0B';
  raiz.classList.toggle('oscuro', oscura);
  raiz.classList.toggle('noche', noche);
  raiz.classList.toggle('propio', !!h?.propio);
  raiz.style.setProperty('--fondo-oscuro', h?.propio || tono);
  document.querySelector('meta[name=theme-color]').content = h?.propio || (oscura ? tono : base ? T.color(apariencia()) : noche ? '#17181B' : '#FFFFFF');
  Barra?.setStyle({ style: oscura || noche ? 'DARK' : 'LIGHT' }).catch(() => {});
}
export function poner(m) {
  try { localStorage.setItem('tema', m); } catch { /* sin almacenamiento */ }
  aplicar();
}
// La apariencia de la persona: en este dispositivo al momento. Guardarla en la nube lo hace quien la cambia.
export function cambiar(a) {
  try { localStorage.setItem('apariencia', JSON.stringify(a ?? {})); } catch { /* sin almacenamiento */ }
  aplicar();
}
// Lo que llega de la base de datos manda (otro dispositivo pudo cambiarla).
export function sincronizar(a) {
  if (!a || typeof a !== 'object') return;
  if (JSON.stringify(a) !== JSON.stringify(apariencia())) cambiar(a);
}
sistema.addEventListener('change', () => aplicar());
// Los fondos animados solo se mueven con la app delante.
const plano = () => document.documentElement.classList.toggle('quieto', document.hidden);
document.addEventListener('visibilitychange', plano);
plano();
