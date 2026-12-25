// Apariencia. El modo (Automatico, Claro u Oscuro) es de este dispositivo; los temas de la base (uno para claro y otro
// para oscuro) (inicio, perfil, ajustes, admin,
// menus y avisos), el acento y el fondo propio son de cada persona: se guardan en la base de datos y aqui, para que se
// apliquen al abrir sin destello (lo hace el script de index.html, window.putedexTema).
// Las herramientas mantienen su estilo con cualquier tema. El modo oscuro general (html.noche) no se aplica en las que
// tienen estilo propio (las de "oscura" o "propio").
import { Barra } from './ui.js';

export const MODOS = [['sistema', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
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
export const temaDe = (noche) => T.temaDe(apariencia(), noche);
const nombre = (t) => TEMAS.find(([x]) => x === t)[1];
// Lo que se ensena en Ajustes: el del modo puesto o, en Automatico, los dos.
export const resumen = () => (modo() !== 'sistema' ? `${nombre(temaActual())} · ${modo()}` : temaDe(false) === temaDe(true) ? `${nombre(temaDe(false))} · automático` : `${nombre(temaDe(false))} de día, ${nombre(temaDe(true))} de noche`);
// La apariencia con un tema nuevo en esos modos (false: claro, true: oscuro). "tema" es el que leen las versiones anteriores.
export function conTema(a, t, modos) {
  const n = { ...a, tema_claro: T.temaDe(a, false), tema_oscuro: T.temaDe(a, true) };
  for (const m of modos) n[m ? 'tema_oscuro' : 'tema_claro'] = t;
  return { ...n, tema: nocheGeneral() ? n.tema_oscuro : n.tema_claro };
}
export const fotoOscura = (a) => T.oscuro({ tema: 'foto', foto: 'x', textos: a.textos, clara: a.clara });

// Lo llama app.js al cambiar de pantalla, con la herramienta abierta (o null).
export function aplicar(h = herramienta) {
  herramienta = h;
  const raiz = document.documentElement, oscura = !!h?.oscura, base = !h;
  const enBase = T.poner(base);
  const noche = base ? enBase : !oscura && !h?.propio && nocheGeneral();
  const tono = typeof h?.oscura === 'string' ? h.oscura : '#0A0A0B';
  const c = h?.rueda && [h.rueda].flat(); // el color de la rueda (core/rueda.js): uno, o el de claro y el de noche
  if (c) raiz.style.setProperty('--gira', c[noche ? 1 : 0] ?? c[0]); else raiz.style.removeProperty('--gira');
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
