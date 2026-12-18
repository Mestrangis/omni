// Laboratorio de dados (solo admin): los valores de la fisica, en directo sobre un tapete de prueba.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { yo } from '../../core/gente.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';
import { alCambiarPlano, enPrimerPlano } from '../../core/vida.js';
import { cabecera } from './piezas.js';
import { icono as comun } from '../../core/iconos.js';
import { hayWebGL } from './tres/motor.js';
import { FISICA } from './tres/fisica.js';
import { escuchar, permitir, pidePermiso } from './tres/agitar.js';
import * as app from './fisica-app.js';

const MANDOS = [['fuerza', 'Fuerza lineal', 'Cuánto los empuja una tirada o un meneo.', 0, 3, 0.05],
  ['giro', 'Giro', 'Cuántas vueltas dan con cada empujón.', 0, 3, 0.05],
  ['restitucion', 'Restitución', 'Cuánto rebotan en los bordes y la mesa.', 0, 0.98, 0.01],
  ['rozamiento', 'Rozamiento', 'Bajo, resbalan; alto, agarran y ruedan.', 0, 1.5, 0.01],
  ['gravedad', 'Gravedad', 'Alta, caen rápido; baja, flotan.', 10, 100, 1],
  ['amortiguacion', 'Amortiguación', 'Lo que se frenan solos.', 0, 0.8, 0.01],
  ['sensibilidad', 'Sensibilidad del sensor', 'Cuánto cuenta cada movimiento del móvil.', 0.2, 3, 0.05]];
const num = (v) => v.toLocaleString('es-ES', { maximumFractionDigits: 2 });
const DADOS = ['d6', 'd6', 'd20'];
const pref = () => { try { return JSON.parse(localStorage.getItem('azar-dados')) ?? {}; } catch { return {}; } };

export function montar(raiz) {
  if (yo() && !yo().es_admin) { reemplazar('#/azar'); return () => {}; }
  let vivo = true, motor = null, parar = null, ocupado = false, meneo = 0;
  let puesto = { ...FISICA }, v = { ...FISICA };
  const { fuerza = 'bestia', estilo = 'marfil' } = pref();
  const iguales = (a, b) => MANDOS.every(([k]) => Math.abs(a[k] - b[k]) < 1e-6);

  pintar(raiz, html`<div class="pagina az az-dym az-lab">${cabecera('Laboratorio de dados', '', 'Panel de admin')}
    <div class="az-lab-mesa"><div class="az-tapete" data-tirar role="button" aria-label="Tirar los dados">${!hayWebGL() && html`<span class="az-rodando">Este navegador no puede mostrar los dados en 3D</span>`}</div>
      <div class="az-lab-probar"><button type="button" class="az-btn linea" data-tirar><span>Tirar</span></button><button type="button" class="az-btn linea" data-menear><span>Menear</span></button>
        ${pidePermiso && html`<button type="button" class="az-btn linea" data-sensor><span>Usar sensor</span></button>`}</div></div>
    <div class="az-lab-mandos">${MANDOS.map(([k, n, t, min, max, paso]) => html`<label class="az-lab-mando"><span><b>${n}</b><output data-valor="${k}"></output></span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${paso}"><small>${t}</small></label>`)}</div>
    <div class="az-pie"><button type="button" class="az-btn oro" data-guardar><span>Guardar como valores de la app</span></button>
      <button type="button" class="az-btn linea" data-restaurar><span>Restaurar los valores por defecto</span></button></div></div>`);

  function pintarValores() {
    for (const [k] of MANDOS) {
      raiz.querySelector(`[data-k="${k}"]`).value = v[k];
      raiz.querySelector(`[data-valor="${k}"]`).textContent = num(v[k]);
    }
    botones();
  }
  function botones() {
    raiz.querySelector('[data-guardar]').disabled = ocupado || iguales(v, puesto);
    raiz.querySelector('[data-restaurar]').disabled = ocupado || (iguales(v, FISICA) && iguales(puesto, FISICA));
  }
  // Los guardados se ponen mientras no se haya tocado nada.
  function llegan(g) {
    const n = { ...FISICA, ...g }, limpio = iguales(v, puesto);
    puesto = n;
    if (limpio) { v = { ...n }; motor?.fisica(v); }
    if (vivo) pintarValores();
  }
  const oir = () => { if (!parar && vivo && motor && enPrimerPlano()) parar = escuchar((x) => { if (!meneo) motor?.mover({ ...x, fuerza }); }); };
  const callar = () => { parar?.(); parar = null; cancelAnimationFrame(meneo); meneo = 0; motor?.soltar(); };
  // Un meneo de mentira, para probar sin sensor: dos sacudidas por segundo durante un segundo y pico.
  function menear() {
    if (!motor || motor.tirando || meneo) return;
    const t0 = performance.now(), giro = Math.random() * Math.PI;
    const paso = (t) => {
      const s = (t - t0) / 1000;
      if (!vivo || s > 1.3) { meneo = 0; motor?.mover({ g: [0, -42, 0], alfa: 0, meneo: 0, fuerza }); motor?.soltar(); return; }
      const a = 14 * Math.sin(s * Math.PI * 2 * 3) * 4.28, e = [a * Math.cos(giro), 0, a * Math.sin(giro)];
      motor.mover({ g: [e[0] * 0.6, -42, e[2] * 0.6], alfa: 0, meneo: Math.abs(a) / 4.28, empuje: e, fuerza });
      meneo = requestAnimationFrame(paso);
    };
    meneo = requestAnimationFrame(paso);
  }
  async function guardar(nuevo) {
    ocupado = true; botones();
    try {
      await app.guardar(nuevo);
      puesto = { ...FISICA, ...nuevo }; v = { ...puesto };
      motor?.fisica(v);
      aviso(nuevo ? 'Guardado para todo el grupo.' : 'Valores por defecto recuperados.');
    } catch (x) { aviso(mensaje(x)); }
    ocupado = false;
    if (vivo) pintarValores();
  }
  const mover = (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    v[k] = Number(e.target.value);
    raiz.querySelector(`[data-valor="${k}"]`).textContent = num(v[k]);
    motor?.fisica(v);
    botones();
  };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/admin');
    if (t('[data-tirar]')) return void motor?.tirar();
    if (t('[data-menear]')) return menear();
    if (t('[data-sensor]')) return void permitir().then((ok) => { if (ok) { callar(); oir(); t('[data-sensor]').hidden = true; } else aviso('Sin permiso para usar el sensor.'); });
    if (ocupado) return;
    if (t('[data-guardar]')) return guardar({ ...v });
    if (t('[data-restaurar]') && (await confirmar('¿Restaurar los valores por defecto?', 'Los dados vuelven a moverse como de serie para todo el grupo.', 'Restaurar', { peligro: false }))) guardar(null);
  };
  raiz.addEventListener('input', mover);
  raiz.addEventListener('click', pulsar);
  pintarValores();
  (async () => {
    llegan(await app.guardados());
    app.pedirlos().then(llegan).catch((x) => aviso(mensaje(x)));
    if (!hayWebGL()) return;
    const m = await (await import('./tres/dados3d.js')).crearMesa(raiz.querySelector('.az-tapete'), v);
    if (!vivo) return m.destruir();
    motor = m;
    motor.fisica(v);
    motor.poner(DADOS, estilo);
    oir();
  })().catch((x) => { console.warn(x); if (vivo) aviso('No se ha podido abrir el tapete.'); });
  const baja = alCambiarPlano((p) => (p ? oir() : callar()));
  return () => { vivo = false; baja(); callar(); raiz.removeEventListener('input', mover); raiz.removeEventListener('click', pulsar); motor?.destruir(); motor = null; };
}

export function montarAdmin(el) {
  pintar(el, html`<section class="bloque"><h2 class="etiqueta">Azar</h2><div class="panel"><a class="fila" href="#/azar/laboratorio">${comun('opciones', 20)}<span class="crece">Laboratorio de dados<small>Fuerza, giro, rebote y demás, en directo</small></span>${comun('adelante', 16)}</a></div></section>`);
  return () => {};
}
