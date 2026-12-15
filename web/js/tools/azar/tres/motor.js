// Motor 3D de Dados y Moneda. three.js y la fisica (web/vendor/tres.js) se cargan solo al abrir esas pantallas.
import { nativa, Haptics } from '../../../core/ui.js';

let lib = null;
export const cargar = () => (lib ??= import('../../../../vendor/tres.js'));

let webgl = null;
export function hayWebGL() {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement('canvas');
    // three.js solo funciona con WebGL2; sin el se usa la animacion 2D.
    const g = c.getContext('webgl2');
    webgl = !!g;
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { webgl = false; }
  return webgl;
}

// En el movil se limita la densidad de pixeles: casi no se nota y ahorra mucho trabajo a la grafica.
const tactil = matchMedia('(pointer: coarse)').matches;
export const pixeles = () => Math.min(devicePixelRatio || 1, tactil ? 1.75 : 2);

// Numero al azar en [0, 1) del generador criptografico.
export function azar() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}
export const entre = (a, b) => a + (b - a) * azar();

// Golpe corto: Haptics en Android y vibrate en la web.
let ultimoGolpe = 0;
export function golpe(fuerte = false) {
  const t = performance.now();
  if (t - ultimoGolpe < 70) return;
  ultimoGolpe = t;
  if (nativa && Haptics) Haptics.impact({ style: fuerte ? 'MEDIUM' : 'LIGHT' }).catch(() => {});
  else navigator.vibrate?.(fuerte ? 14 : 7);
}
export function golpeFinal() {
  if (nativa && Haptics) Haptics.impact({ style: 'HEAVY' }).catch(() => {});
  else navigator.vibrate?.(30);
}

// Renderizador con fondo transparente (el tapete es CSS), tono filmico y un entorno para los reflejos.
export function crearEscena(T, lienzo, { sombras = true } = {}) {
  const r = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(pixeles());
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = T.SRGBColorSpace;
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  if (sombras) { r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; }
  const s = new T.Scene();
  const pm = new T.PMREMGenerator(r);
  const sala = new T.RoomEnvironment();
  s.environment = pm.fromScene(sala, 0.04).texture;
  s.environmentIntensity = 0.9;
  pm.dispose();
  sala.traverse?.((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  return { r, s };
}

// Bucle de dibujo que se para solo: paso(dt) devuelve true mientras haga falta seguir.
// Tambien se detiene al pasar la app a segundo plano y sigue al volver.
export function bucle(paso) {
  let raf = 0, t0 = 0, quiere = false;
  const fn = (t) => {
    raf = 0;
    const dt = t0 ? Math.min(0.05, (t - t0) / 1000) : 1 / 60;
    t0 = t;
    if (paso(dt) && quiere && !document.hidden) raf = requestAnimationFrame(fn);
    else if (!document.hidden) quiere = false;
  };
  const visible = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (quiere && !raf) { t0 = 0; raf = requestAnimationFrame(fn); }
  };
  document.addEventListener('visibilitychange', visible);
  return {
    iniciar() { quiere = true; if (!raf && !document.hidden) { t0 = 0; raf = requestAnimationFrame(fn); } },
    parar() { quiere = false; cancelAnimationFrame(raf); raf = 0; },
    get activo() { return quiere; },
    fin() { this.parar(); document.removeEventListener('visibilitychange', visible); },
  };
}

// Libera texturas, geometrias y materiales de una escena y el contexto WebGL.
export function liberar(r, s) {
  s?.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const k of ['map', 'bumpMap', 'alphaMap', 'metalnessMap', 'roughnessMap']) m[k]?.dispose();
      m.dispose();
    }
  });
  s?.environment?.dispose();
  r?.dispose();
  r?.forceContextLoss();
}
