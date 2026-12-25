// La caza: cuentas con coordenadas y la ubicacion de este movil. Lo que mide aqui y en el servidor (caza.metros) es lo mismo.
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';

export const GRADO = 111195, RAD = Math.PI / 180;
export const metros = (a, b) => Math.hypot((b.lat - a.lat) * GRADO, (b.lng - a.lng) * GRADO * Math.cos((a.lat + b.lat) / 2 * RAD));
// Un punto a tantos metros al este y al norte de otro.
export const mueve = (p, este, norte) => ({ lat: p.lat + norte / GRADO, lng: p.lng + este / (GRADO * Math.cos(p.lat * RAD)) });
// Hacia donde queda b desde a, en grados desde el norte.
export const rumbo = (a, b) => (Math.atan2((b.lng - a.lng) * Math.cos(a.lat * RAD), b.lat - a.lat) / RAD + 360) % 360;
export const haciaDonde = (g) => ['al norte', 'al noreste', 'al este', 'al sureste', 'al sur', 'al suroeste', 'al oeste', 'al noroeste'][Math.round(g / 45) % 8];
export const medida = (m) => (m < 995 ? `${m < 100 ? Math.max(1, Math.round(m)) : Math.round(m / 10) * 10}\u00a0m` : `${(m / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}\u00a0km`);

// PERMISO. Donde el navegador no sabe decirlo, vale con que ya haya funcionado una vez.
const hubo = () => { try { return localStorage.getItem('caza-ubicacion') === 'si'; } catch { return false; } };
const apunta = (si) => { try { if (si) localStorage.setItem('caza-ubicacion', 'si'); else localStorage.removeItem('caza-ubicacion'); } catch { /* sin espacio */ } };
export async function permitida() {
  if (!navigator.geolocation) return false;
  try { const e = (await navigator.permissions.query({ name: 'geolocation' })).state; if (e === 'granted') return true; if (e === 'denied') return false; } catch { /* no lo dice */ }
  return hubo();
}
const lectura = ({ coords: c, timestamp: t }) => ({ lat: c.latitude, lng: c.longitude, prec: Math.round(c.accuracy), en: Math.abs(Date.now() - t) < 60e3 ? Math.min(t, Date.now()) : Date.now() });
// Una sola lectura. Si falla, el motivo: 'permiso' o 'senal'.
export const una = (ms = 12e3, edad = 5e3) => new Promise((ok, mal) => {
  if (!navigator.geolocation) return mal(new Error('permiso'));
  navigator.geolocation.getCurrentPosition((p) => { apunta(true); ok(lectura(p)); }, (e) => { if (e.code === 1) apunta(false); mal(new Error(e.code === 1 ? 'permiso' : 'senal')); }, { enableHighAccuracy: true, timeout: ms, maximumAge: edad });
});
// Sigue la posicion mientras la app esta delante. nueva(lectura), falla('permiso' | 'senal'). Devuelve como pararlo.
// Hay moviles que, quietos, dejan de dar lecturas: si pasan 12 segundos sin ninguna, se pide una.
export function seguir({ nueva, falla }) {
  let id = null, vivo = true, ultima = 0, pidiendo = false, t = 0;
  const bien = (l) => { if (!vivo) return; ultima = Date.now(); nueva(l); };
  const parar = () => { if (id !== null) navigator.geolocation.clearWatch(id); id = null; clearInterval(t); };
  const arrancar = () => {
    parar();
    if (!vivo || !navigator.geolocation) return;
    ultima = Date.now();
    id = navigator.geolocation.watchPosition((p) => { apunta(true); bien(lectura(p)); }, (e) => { if (vivo && e.code === 1) { apunta(false); falla('permiso'); } }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20e3 });
    t = setInterval(async () => {
      if (pidiendo || Date.now() - ultima < 12e3) return;
      pidiendo = true;
      try { bien(await una(10e3, 0)); } catch (e) { if (vivo) falla(e.message); }
      pidiendo = false;
    }, 3000);
  };
  const baja = alCambiarPlano((si) => (si ? arrancar() : parar()));
  if (enPrimerPlano()) arrancar();
  return () => { vivo = false; parar(); baja(); };
}
