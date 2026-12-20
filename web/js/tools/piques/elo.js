// ELO de un juego. Hace exactamente lo mismo que piques_recalcular en la base de datos, que es quien manda: aqui sirve para
// ensenar el cambio antes de guardar (tambien en un duelo con fecha de hace tiempo o al editar).
export const INICIO = 1500;
const media = (l, f) => l.reduce((s, u) => s + f(u), 0) / l.length;
const redondo = (v) => Math.sign(v) * Math.floor(Math.abs(v) + 0.5) + 0; // + 0: sin el cero negativo

export const porFecha = (x, y) => new Date(x.fecha) - new Date(y.fecha) || new Date(x.creado_en) - new Date(y.creado_en) || (x.id < y.id ? -1 : 1);

// Devuelve el cambio de cada duelo (id -> [A, B]) y los puntos de cada jugador al acabar.
export function calcular(duelos) {
  const puntos = new Map(), jugados = new Map(), cambios = new Map();
  const p = (u) => puntos.get(u) ?? INICIO, k = (u) => ((jugados.get(u) ?? 0) < 10 ? 40 : 32);
  for (const d of [...duelos].sort(porFecha)) {
    const ra = media(d.a, p), rb = media(d.b, p), ka = media(d.a, k), kb = media(d.b, k);
    const e = 1 / (1 + 10 ** ((rb - ra) / 400)), s = d.pa > d.pb ? 1 : d.pa < d.pb ? 0 : 0.5;
    const da = redondo(ka * (s - e)), db = redondo(kb * ((1 - s) - (1 - e)));
    cambios.set(d.id, [da, db]);
    for (const [l, c] of [[d.a, da], [d.b, db]]) for (const u of l) { puntos.set(u, p(u) + c); jugados.set(u, (jugados.get(u) ?? 0) + 1); }
  }
  return { cambios, puntos, jugados };
}
