// Fisica de la moneda (sin three.js ni navegador): un disco rigido que vuela, choca con la mesa por el canto, bota,
// a veces rueda de canto y se tambalea hasta quedarse plano. La usan la moneda 3D y scripts/equidad.mjs.
// Se simula entera antes de ensenarla. El resultado ya esta sorteado: si el disco acaba por el otro lado, se repite
// el mismo lanzamiento con la moneda dada la vuelta (es simetrica, asi que el movimiento es identico).
import { entre, azar } from './sorteo.js';

export const GROSOR = 0.127; // con radio 1 (6 % del diametro)
export const PASO = 1 / 240;
// CENTRO: la mesa es apenas concava y la moneda no se va lejos. GOLPE: lo que frena cada bote.
const G = 14, MU = 0.15, REBOTE = 0.42, CENTRO = 7, FRENO = 0.8, ASIENTO = 4, GOLPE = 0.6, H = GROSOR / 2;
const IT = 0.25 + (GROSOR * GROSOR) / 12, IA = 0.5; // momentos de inercia con masa 1: de canto y sobre su eje
const MAX = 5.2; // segundos

// Cuaterniones [x, y, z, w].
export const por = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const deEje = ([x, y, z], a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const normal = ([x, y, z, w]) => [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]; // hacia donde mira la cara
const girar = (q, [vx, vy, vz]) => {
  const [x, y, z, w] = q, tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx];
};
const unidad = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
export const caraDe = (q) => (normal(q)[1] > 0 ? 'cara' : 'cruz');

// Un lanzamiento desde donde esta (x, z) y como esta (q). Devuelve los fotogramas, los golpes y como ha ido.
export function simular(x0, z0, q0) {
  const p = [x0, H, z0], v = [-x0 * 0.8 + entre(-0.25, 0.25), entre(7.4, 8.4), -z0 * 0.8 + entre(-0.25, 0.25)];
  // Giro sobre un eje casi horizontal, con algo de molinete.
  const a = entre(0, 2 * Math.PI), vuelta = entre(12, 18) * (azar() < 0.5 ? -1 : 1), w0 = [Math.cos(a) * vuelta, entre(-5, 5), Math.sin(a) * vuelta];
  let q = [...q0], n = normal(q), w = [...w0];
  // L: momento angular (en el aire no cambia, y con el la moneda cabecea como una de verdad).
  const L = [0, 0, 0];
  const aL = () => { const s = (IA - IT) * (w[0] * n[0] + w[1] * n[1] + w[2] * n[2]); for (let i = 0; i < 3; i++) L[i] = IT * w[i] + s * n[i]; };
  const aW = () => { const s = (1 / IA - 1 / IT) * (L[0] * n[0] + L[1] * n[1] + L[2] * n[2]); w = [L[0] / IT + s * n[0], L[1] / IT + s * n[1], L[2] / IT + s * n[2]]; };
  aL();
  const puntos = [], cuadros = [], golpes = [];
  let primero = 0, canto = 0, quieto = 0, lejos = 0, aire = 0, t = 0;
  for (; t < MAX; t += PASO) {
    cuadros.push(p[0], p[1], p[2], q[0], q[1], q[2], q[3]);
    v[1] -= G * PASO;
    if (primero) { v[0] -= p[0] * CENTRO * PASO; v[2] -= p[2] * CENTRO * PASO; }
    let golpe = 0, toca = false;
    // Contacto solo cuando ya baja (al salir, la moneda se despega de la mesa girando).
    if (p[1] < 1.1 && (primero || v[1] < 0)) {
      // Puntos de los dos cantos: el mas bajo de cada uno y otros cinco repartidos, para que se asiente plana.
      let d = [n[1] * n[0], n[1] * n[1] - 1, n[1] * n[2]];
      d = Math.hypot(...d) < 1e-4 ? girar(q, [1, 0, 0]) : unidad(d);
      const e = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
      puntos.length = 0;
      for (let k = 0; k < 6; k++) {
        const c = Math.cos((k * Math.PI) / 3), s = Math.sin((k * Math.PI) / 3);
        for (const l of [H, -H]) {
          const r = [d[0] * c + e[0] * s + n[0] * l, d[1] * c + e[1] * s + n[1] * l, d[2] * c + e[2] * s + n[2] * l], y = p[1] + r[1];
          if (y > 0) continue;
          const vy = v[1] + w[2] * r[0] - w[0] * r[2];
          if (-vy > golpe) golpe = -vy;
          puntos.push({ r, jn: 0, jx: 0, jz: 0, meta: Math.max(vy < -0.7 ? -REBOTE * vy : 0, Math.min(1, (-y - 0.002) * 20)) });
        }
      }
      toca = puntos.length > 0;
      const impulso = (r, x, y, z) => {
        v[0] += x; v[1] += y; v[2] += z;
        L[0] += r[1] * z - r[2] * y; L[1] += r[2] * x - r[0] * z; L[2] += r[0] * y - r[1] * x;
        aW();
      };
      // Masa efectiva en una direccion: 1 / (1 + (r x u) · I^-1 (r x u)).
      const masa = (r, u) => {
        const c = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]], s = c[0] * n[0] + c[1] * n[1] + c[2] * n[2];
        return 1 / (1 + (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]) / IT + (1 / IA - 1 / IT) * s * s);
      };
      for (let it = 0; it < (toca ? 5 : 0); it++) for (const c of puntos) {
        const { r } = c;
        c.my ??= masa(r, [0, 1, 0]); c.mx ??= masa(r, [1, 0, 0]); c.mz ??= masa(r, [0, 0, 1]);
        const jn = Math.max(0, c.jn + (c.meta - (v[1] + w[2] * r[0] - w[0] * r[2])) * c.my);
        impulso(r, 0, jn - c.jn, 0); c.jn = jn;
        let jx = c.jx - (v[0] + w[1] * r[2] - w[2] * r[1]) * c.mx, jz = c.jz - (v[2] + w[0] * r[1] - w[1] * r[0]) * c.mz;
        const f = Math.hypot(jx, jz), tope = MU * jn;
        if (f > tope) { jx *= tope / f; jz *= tope / f; }
        impulso(r, jx - c.jx, 0, jz - c.jz); c.jx = jx; c.jz = jz;
      }
      if (toca) {
        // La mesa frena: mas cuanto mas plana esta (el tamborileo final se apaga en vez de durar segundos).
        const b = Math.exp(-(FRENO + ASIENTO * n[1] * n[1]) * PASO);
        for (let i = 0; i < 3; i++) L[i] *= b;
        v[0] *= b; v[2] *= b;
        aW();
      }
    }
    if (toca && aire > 0.04) { const g = 1 - GOLPE * Math.min(1, golpe / 5); for (let i = 0; i < 3; i += 2) v[i] *= g; }
    if (toca && golpe > 0.9 && aire > 0.04) golpes.push({ t, v: golpe });
    if (toca) { if (!primero) primero = t; aire = 0; } else aire += PASO;
    if (primero) {
      // De canto: apoyada o casi, con la moneda mas de pie que tumbada.
      if (Math.abs(n[1]) < 0.5 && p[1] < 1.12) canto += PASO;
      lejos = Math.max(lejos, Math.hypot(p[0], p[2]));
    }
    for (let i = 0; i < 3; i++) p[i] += v[i] * PASO;
    const giro = Math.hypot(...w);
    if (giro > 1e-9) { q = por(deEje([w[0] / giro, w[1] / giro, w[2] / giro], giro * PASO), q); const l = Math.hypot(...q); q = q.map((x) => x / l); }
    n = normal(q);
    aW();
    quieto = Math.abs(n[1]) > 0.9985 && giro < 0.6 && Math.hypot(...v) < 0.25 && p[1] < H + 0.03 ? quieto + PASO : 0;
    if (quieto > 0.06) break;
  }
  return { cuadros, golpes, primero, canto, lejos, dura: t, plana: quieto > 0.06, x: p[0], z: p[2], q, cara: n[1] > 0 ? 'cara' : 'cruz',
    eje: unidad((() => { const [ex, , ez] = girar([-q0[0], -q0[1], -q0[2], q0[3]], w0); return [ex, 0, ez]; })()) };
}

// Elige un lanzamiento que se vea bien (no se sale de la mesa y acaba plana). Una de cada tres veces, de los que
// ruedan o se tambalean de canto. No mira de que lado cae: eso lo pone el sorteo.
export function preparar(x, z, q, limite = 160, ahora = () => performance.now()) {
  const t0 = ahora(), deCanto = azar() < 0.33;
  let mejor = null, nota = -Infinity;
  for (let i = 0; i < 400; i++) {
    const s = simular(x, z, q);
    if (s.plana) {
      const dentro = s.lejos < 0.85 && Math.hypot(s.x, s.z) < 0.5;
      if (dentro && s.canto > 0.45 === deCanto) return s;
      const k = (dentro ? 10 : 0) - s.lejos;
      if (k > nota) { nota = k; mejor = s; }
    }
    if (mejor && ahora() - t0 > limite) break;
  }
  return mejor;
}

// Pose en el instante t. Si "vuelta", la moneda va dada la vuelta: el cambio se reparte por el vuelo, antes de tocar
// la mesa (media vuelta mas sobre su mismo eje de giro), y desde el primer bote es la simulacion tal cual.
export function pose(s, t, vuelta) {
  const n = s.cuadros.length / 7, i = Math.min(n - 1, t / PASO), a = Math.floor(i), b = Math.min(n - 1, a + 1), f = i - a;
  const c = (k, j) => s.cuadros[k * 7 + j];
  const p = [0, 1, 2].map((j) => c(a, j) + (c(b, j) - c(a, j)) * f);
  const signo = [3, 4, 5, 6].reduce((x, j) => x + c(a, j) * c(b, j), 0) < 0 ? -1 : 1;
  let q = [3, 4, 5, 6].map((j) => c(a, j) + (c(b, j) * signo - c(a, j)) * f);
  const l = Math.hypot(...q);
  q = q.map((x) => x / l);
  if (vuelta) { const u = Math.min(1, t / s.primero); q = por(q, deEje(s.eje, Math.PI * u * u * (3 - 2 * u))); }
  return { p, q };
}
