// Primer y segundo plano: la pestana oculta y, en el APK, pause/resume de Capacitor.
// En segundo plano no debe quedar nada vivo: ni Realtime, ni temporizadores, ni sensores.
import { AppNativa } from './ui.js';

let visible = !document.hidden;
const oyentes = new Set();
function poner(v) {
  if (v === visible) return;
  visible = v;
  for (const f of [...oyentes]) { try { f(v); } catch (e) { console.warn(e); } }
}
document.addEventListener('visibilitychange', () => poner(!document.hidden));
AppNativa?.addListener('pause', () => poner(false));
AppNativa?.addListener('resume', () => poner(true));

export const enPrimerPlano = () => visible;
// f(true) al volver, f(false) al irse. Devuelve la baja.
export const alCambiarPlano = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

// Como setInterval, pero parado en segundo plano. Al volver llama una vez enseguida.
// Si se da un elemento, solo corre mientras se ve en pantalla.
export function cada(ms, f, el = null) {
  let t = 0, enVista = !el;
  const seguir = () => visible && enVista;
  const arrancar = () => { if (!t && seguir()) { t = setInterval(f, ms); } };
  const parar = () => { clearInterval(t); t = 0; };
  const io = el && new IntersectionObserver(([e]) => { enVista = e.isIntersecting; if (enVista) { f(); arrancar(); } else parar(); });
  io?.observe(el);
  const baja = alCambiarPlano((v) => { if (v && seguir()) { f(); arrancar(); } else parar(); });
  arrancar();
  return () => { parar(); baja(); io?.disconnect(); };
}
