// Baldosas de cada herramienta (lanzador del inicio y tarjeta Te toca), segun el diseno. Se dibujan a 60 px y se escalan.
import { crudo } from '../core/html.js';
import { dibujo } from '../core/iconos.js';

const R = 'border-radius:16px;overflow:hidden;display:flex;align-items:center;justify-content:center;position:relative;width:60px;height:60px';
const DIBUJOS = {
  contadores: `<div style="${R};background:linear-gradient(160deg,#2A2B30,#111214)"><span style="position:absolute;left:0;right:0;bottom:18%;height:3px;background:#FF6B3D"></span><span style="position:relative;font:700 22px/1 Arimo,'Helvetica Neue',Arial,sans-serif;letter-spacing:-.02em;color:#FFF">+1</span></div>`,
  cartas: `<div style="${R};background:linear-gradient(135deg,#FFF 0%,#F1F1F4 30%,#EEF3F2 55%,#F6F2EE 80%,#FFF 100%);box-shadow:inset 0 0 0 1px #DEDEDB"><span style="position:absolute;width:23px;height:32px;border-radius:2px;background:linear-gradient(160deg,#DED1E8,#B9A5CF);transform:translate(-5px,0) rotate(-10deg)"></span><span style="position:relative;width:23px;height:32px;box-sizing:border-box;border-radius:2px;padding:2px;background:linear-gradient(160deg,#FBF4DE,#E9D190 35%,#C9A24F 60%,#F2E1AB);transform:translate(4px,0) rotate(8deg)"><span style="display:block;width:100%;height:100%;background:#FCFCFB"></span></span></div>`,
  azar: `<div style="${R};background:radial-gradient(120% 90% at 30% 15%,#23604F 0%,#0F2E27 65%,#0A211C 100%)"><svg width="37" height="37" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#C9A55C"/><path d="M50 50 50 4A46 46 0 0 1 96 50z" fill="#F2543D"/><path d="M50 50 96 50A46 46 0 0 1 50 96z" fill="#F5B21B"/><path d="M50 50 50 96A46 46 0 0 1 4 50z" fill="#19B7B0"/><path d="M50 50 4 50A46 46 0 0 1 50 4z" fill="#2E6BF0"/><circle cx="50" cy="50" r="12" fill="#0F2E27" stroke="#C9A55C" stroke-width="4"/></svg></div>`,
  porras: `<div style="${R};background:#E5D9C2"><span style="position:relative;width:40px;height:26px;border-radius:3px;background:#FBF6EA;box-shadow:0 2px 4px rgba(60,40,10,.25);display:flex;align-items:center"><span style="width:34%;height:100%;border-right:1.5px dashed rgba(31,42,68,.3)"></span><span style="position:absolute;right:10%;top:18%;width:16px;height:16px;box-sizing:border-box;border-radius:999px;border:2px solid #C2362B;opacity:.85;transform:rotate(-12deg)"></span></span></div>`,
  juegos: `<div style="${R};background:#EFE8DA;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)"><span style="position:absolute;box-sizing:border-box;width:25px;height:32px;border-radius:3px;background:#FFF;border:2px solid #17171A;transform:translate(-6px,1px) rotate(-12deg)"></span><span style="position:relative;box-sizing:border-box;width:25px;height:32px;border-radius:3px;background:#E9B824;border:2px solid #17171A;box-shadow:2px 2px 0 #17171A;transform:translate(5px,0) rotate(8deg);display:flex;align-items:center;justify-content:center;font:700 18px/1 Arimo,'Helvetica Neue',Arial,sans-serif;color:#17171A">?</span></div>`,
};

// h: entrada del manifiesto. Las herramientas sin dibujo propio llevan su icono sobre su color.
export function baldosa(h, lado = 60) {
  const d = DIBUJOS[h.id] ?? `<div style="${R};background:${h.color ?? '#1E1F22'};color:#FFF">${dibujo(h.icono, 28, true)}</div>`;
  const k = lado / 60;
  return crudo(`<span class="baldosa" style="width:${lado}px;height:${lado}px;border-radius:${Math.round(16 * k)}px" aria-hidden="true"><span style="transform:scale(${k});transform-origin:0 0;display:block;width:60px;height:60px">${d}</span></span>`);
}
