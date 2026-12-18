// Fisica de los dados (cannon-es, sin three.js ni navegador): mundo con tapete y marco, lanzamiento, reposo,
// empujones a los que quedan de canto y lectura de la cara de arriba. La usan los dados 3D y la simulacion de
// equidad (scripts/equidad.mjs), asi que lo que se comprueba alli es exactamente lo que pasa en la app.
import { forma, RADIO } from './formas.js';
import { azar, entre } from './sorteo.js';

export const PASO = 1 / 120;
// Valores de la fisica que se ajustan en el laboratorio de dados (panel de admin). Estos son los de la app si no hay
// otros guardados. Con cualquiera de ellos la tirada es justa: el giro inicial es uniforme y los dados, simetricos.
export const FISICA = { fuerza: 1, giro: 1, restitucion: 0.85, rozamiento: 0.32, gravedad: 42, amortiguacion: 0.1, sensibilidad: 1 };
export const tamPara = (n) => (n <= 3 ? 1 : n <= 6 ? 0.86 : n <= 9 ? 0.74 : 0.64);

const giroDistinto = (a, b) => Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w) < 0.99995;

// Cuaternion al azar uniforme (Shoemake).
export function giroAlAzar(C) {
  const u1 = azar(), u2 = azar() * 2 * Math.PI, u3 = azar() * 2 * Math.PI;
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return new C.Quaternion(a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3));
}

// Que se lee en un dado con este giro. Devuelve el valor, la cara pintada y lo plana que esta.
export function leer(C, tipo, q) {
  const f = forma(tipo);
  const g = (p) => q.vmult(new C.Vec3(p[0], p[1], p[2]));
  if (tipo === 'd4') {
    // El d4 se lee por la esquina de arriba (el mismo numero se repite en las tres caras que la tocan).
    let mejor = 0, alto = -Infinity;
    f.V.forEach((p, i) => { const y = g(p).y; if (y > alto) { alto = y; mejor = i; } });
    const abajo = Math.min(...f.C.map((c) => g(c.n).y));
    return { valor: mejor + 1, cara: mejor + 1, plano: -abajo };
  }
  let mejor = 0, alto = -Infinity;
  f.C.forEach((c, i) => { const y = g(c.n).y; if (y > alto) { alto = y; mejor = i; } });
  const valor = f.C[mejor].valor;
  return { valor: tipo === 'd10' && valor === 0 ? 10 : valor, cara: valor, plano: alto };
}

export function crearMundo(C) {
  const mundo = new C.World({ gravity: new C.Vec3(0, -FISICA.gravedad, 0), allowSleep: true });
  mundo.defaultContactMaterial.friction = 0.3;
  const mDado = new C.Material('dado'), mMesa = new C.Material('mesa'), mPared = new C.Material('pared');
  const cMesa = new C.ContactMaterial(mDado, mMesa), cDados = new C.ContactMaterial(mDado, mDado), cPared = new C.ContactMaterial(mDado, mPared);
  for (const c of [cMesa, cDados, cPared]) mundo.addContactMaterial(c);
  mundo.solver.iterations = 12;
  const plano = (mat, pos, eje, angulo) => {
    const b = new C.Body({ mass: 0, material: mat, shape: new C.Plane() });
    b.position.set(...pos);
    if (eje) b.quaternion.setFromAxisAngle(new C.Vec3(...eje), angulo);
    mundo.addBody(b);
    return b;
  };
  plano(mMesa, [0, 0, 0], [1, 0, 0], -Math.PI / 2);
  const techo = plano(mPared, [0, 9, 0], [1, 0, 0], Math.PI / 2);
  const paredes = [plano(mPared, [0, 0, 0], [0, 1, 0], Math.PI / 2), plano(mPared, [0, 0, 0], [0, 1, 0], -Math.PI / 2), plano(mPared, [0, 0, 0]), plano(mPared, [0, 0, 0], [0, 1, 0], Math.PI)];
  const m = { mundo, techo, paredes, ancho: 2.5, fondo: 1.6, v: { ...FISICA } };
  // Cambia los valores de la fisica en marcha. El rebote es el de las paredes; mesa y dados, en proporcion.
  m.aplicar = (v) => {
    m.v = { ...FISICA, ...v };
    cPared.restitution = m.v.restitucion; cPared.friction = m.v.rozamiento * 0.6;
    cMesa.restitution = m.v.restitucion * 0.42; cMesa.friction = m.v.rozamiento;
    cDados.restitution = m.v.restitucion * 0.5; cDados.friction = m.v.rozamiento * 0.55;
    for (const b of mundo.bodies) if (b.mass) b.linearDamping = b.angularDamping = m.v.amortiguacion;
    m.plana();
  };
  // Mesa quieta: gravedad hacia abajo y friccion normal (la de las tiradas).
  m.plana = () => { mundo.gravity.set(0, -m.v.gravedad, 0); mundo.frictionGravity = null; techo.position.y = 9; };
  m.aplicar({});
  // Marco interior del tapete (medio ancho y medio fondo, en unidades del mundo).
  m.marco = (ancho, fondo) => {
    m.ancho = ancho; m.fondo = fondo;
    paredes[0].position.set(-ancho, 0, 0);
    paredes[1].position.set(ancho, 0, 0);
    paredes[2].position.set(0, 0, -fondo);
    paredes[3].position.set(0, 0, fondo);
  };
  m.cuerpo = (tipo, tam, alChocar) => {
    const f = forma(tipo);
    const figura = tipo === 'd6'
      ? new C.Box(new C.Vec3(f.V[6][0] * tam, f.V[6][1] * tam, f.V[6][2] * tam))
      : new C.ConvexPolyhedron({ vertices: f.V.map((p) => new C.Vec3(p[0] * tam, p[1] * tam, p[2] * tam)), faces: f.C.map((c) => c.idx) });
    const cuerpo = new C.Body({ mass: 1, material: mDado, shape: figura, linearDamping: m.v.amortiguacion, angularDamping: m.v.amortiguacion, allowSleep: true, sleepSpeedLimit: 0.18, sleepTimeLimit: 0.3 });
    if (alChocar) cuerpo.addEventListener('collide', (ev) => alChocar(Math.abs(ev.contact.getImpactVelocityAlongNormal()), ev.body));
    mundo.addBody(cuerpo);
    return cuerpo;
  };
  m.reposar = (dados) => {
    for (let i = 0; i < 600 && dados.some((d) => d.cuerpo.sleepState !== C.Body.SLEEPING); i++) mundo.step(PASO);
  };
  return m;
}

// Lanza los dados desde abajo del tapete hacia arriba con posicion, giro, velocidad y rotacion al azar.
// Devuelve el paso de la tirada: paso(dt) da null mientras ruedan y la lista de resultados al pararse.
export function lanzar(C, m, dados, tam) {
  const n = dados.length, cols = Math.max(1, Math.min(n, Math.floor((2 * m.ancho) / (1.5 * tam))));
  dados.forEach((d, i) => {
    const fila = Math.floor(i / cols), enFila = Math.min(cols, n - fila * cols), c = d.cuerpo;
    c.wakeUp();
    c.position.set(((i % cols) - (enFila - 1) / 2) * 1.5 * tam + entre(-0.2, 0.2), 1.6 + fila * 1.3 * tam, m.fondo - 0.4 + entre(-0.1, 0.1));
    c.quaternion.copy(giroAlAzar(C));
    const f = m.v.fuerza, g = 18 * m.v.giro;
    c.velocity.set(entre(-3.5, 3.5) * f, entre(1, 4), -entre(11, 16) * f);
    c.angularVelocity.set(entre(-g, g), entre(-g, g), entre(-g, g));
  });
  // Quieto = ningun dado se ha movido apreciablemente en 0,3 s (los poliedros tiemblan un poco al reposar y
  // la velocidad sola no basta para saber que se han parado).
  let tiempo = 0, quietos = 0, empujones = 0, limite = 9;
  const marcar = () => dados.forEach((d) => { d.ref = { p: d.cuerpo.position.clone(), q: d.cuerpo.quaternion.clone() }; });
  const movido = (d) => d.cuerpo.position.distanceTo(d.ref.p) > 0.015 || giroDistinto(d.cuerpo.quaternion, d.ref.q);
  marcar();
  return (dt, maxPasos = 6) => {
    m.mundo.step(PASO, dt, maxPasos);
    tiempo += dt;
    if (dados.some(movido)) { quietos = 0; marcar(); } else quietos += dt;
    if (quietos < 0.3 && tiempo < limite) return null;
    // Si alguno ha quedado apoyado de canto (contra otro o contra el marco), se le da un toque y se espera otra vez.
    const torcidos = dados.filter((d) => leer(C, d.tipo, d.cuerpo.quaternion).plano < 0.985);
    if (torcidos.length && empujones < 4) {
      empujones++;
      quietos = 0;
      limite = tiempo + 4;
      for (const d of torcidos) {
        d.cuerpo.wakeUp();
        d.cuerpo.applyImpulse(new C.Vec3(entre(-1.5, 1.5), entre(3, 5), entre(-1.5, 1.5)));
        d.cuerpo.angularVelocity.set(entre(-6, 6), entre(-6, 6), entre(-6, 6));
      }
      marcar();
      return null;
    }
    return dados.map((d) => ({ tipo: d.tipo, ...leer(C, d.tipo, d.cuerpo.quaternion), empujones, tiempo }));
  };
}
// Agitar para mover: la gravedad la pone el movil (agitar.js) y cada meneo empuja los dados y los hace girar.
// No es una tirada. Sensibilidad de cada persona: suave, normal o bestia.
const FUERZAS = { suave: 1, normal: 1.8, bestia: 3 };
export function agitador(C, m, tam, dados) {
  const { mundo } = m, friccion = new C.Vec3(), imp = new C.Vec3(), choques = [];
  let ref = [0, -m.v.gravedad, 0], alfa = 0, k = FUERZAS.bestia, ultimo = 0, ahora = 0;
  const lim = (x, t) => Math.max(-t, Math.min(t, x));
  const alea = (t) => (Math.random() * 2 - 1) * t;
  return {
    // Choque de un dado (desde su evento): si es contra una pared, tras el paso salta y rueda.
    choque(c, v, otro) { if (v > 3 && m.paredes.includes(otro)) choques.push([c, v, otro]); },
    // Una lectura del sensor. Devuelve si hay que poner el mundo en marcha.
    mover({ g, alfa: a, meneo = 0, empuje = [0, 0, 0], fuerza }, t) {
      const { v } = m, se = v.sensibilidad, gr = v.gravedad / 42;
      if (fuerza) k = FUERZAS[fuerza] ?? k;
      ahora = t; meneo *= se; a *= se;
      // Inclinar: la parte horizontal de la gravedad, multiplicada.
      const incl = 0.6 + 0.6 * k;
      g = [lim(g[0] * incl * se, 260) * gr, g[1] * gr, lim(g[2] * incl * se, 260) * gr];
      mundo.gravity.set(g[0], g[1], g[2]);
      // Friccion segun lo que aprieta contra la mesa (en cannon-es la normal sujeta un dado incluso a 45 grados).
      // Inclinando poco, aguanta; al menear agarra mucho mas, que es lo que convierte el empujon en giro.
      friccion.set(0, (Math.max(0, -g[1]) * incl * (1 + Math.min(meneo, 30) / 6)) / 300, 0);
      mundo.frictionGravity = friccion;
      m.techo.position.y = (2.6 + 0.9 * k) * tam() + 0.6;
      alfa = a * (0.7 + 0.5 * k);
      const ex = empuje[0] * se, ey = empuje[1] * se, ez = empuje[2] * se, fuerte = Math.hypot(ex, ey, ez);
      let tiron = false;
      if (fuerte > 6 && t - ultimo > 45) {
        ultimo = t; tiron = true;
        const f = 0.05 * k * v.fuerza, plano = Math.hypot(ex, ez) || 1;
        // Giro proporcional al meneo: sobre todo rodando hacia donde va el empujon, y algo al azar.
        const giro = Math.min(meneo, 45) * 0.42 * Math.sqrt(k) * v.giro;
        for (const d of dados()) {
          const c = d.cuerpo, h = 0.75 + Math.random() * 0.5;
          c.wakeUp();
          imp.set(ex * f * h, Math.max(0, ey) * f * 0.6, ez * f * h);
          if (meneo > 6) imp.y += Math.min(meneo, 45) * 0.14 * k * h * v.fuerza;
          c.applyImpulse(imp.scale(c.mass, imp));
          const w = c.angularVelocity;
          w.x += (ez / plano) * giro * h + alea(giro * 0.6);
          w.y += alea(giro * 0.45);
          w.z += (-ex / plano) * giro * h + alea(giro * 0.6);
        }
      }
      // Solo se despiertan si la gravedad cambia de verdad (unos 3 grados) o se gira de golpe: con el movil quieto
      // se paran y no se gasta bateria. Tambien los que se durmieron pegados al techo con el movil boca abajo.
      const colgado = g[1] < -10 && dados().some((d) => d.cuerpo.sleepState === C.Body.SLEEPING && d.cuerpo.position.y > m.techo.position.y - d.r * 1.3);
      if (!tiron && !colgado && Math.hypot(g[0] - ref[0], g[1] - ref[1], g[2] - ref[2]) <= 2.5 && Math.abs(a) <= 3) return false;
      ref = g;
      for (const d of dados()) d.cuerpo.wakeUp();
      return true;
    },
    // Avanza dt. Devuelve true mientras alguno se mueva.
    paso(dt) {
      const vmax = 30 + 22 * k, wmax = 45;
      for (const { cuerpo: c } of dados()) {
        const p = c.position, v = c.velocity, w = c.angularVelocity;
        // Girar el movil de golpe empuja los dados al lado contrario (fuerza de Euler de una bandeja que gira).
        if (Math.abs(alfa) > 1.5) { imp.set(-alfa * p.z * c.mass, 0, alfa * p.x * c.mass); c.applyForce(imp); }
        if (v.length() > vmax) v.scale(vmax / v.length(), v);
        if (w.length() > wmax) w.scale(wmax / w.length(), w);
      }
      choques.length = 0;
      mundo.step(PASO, dt, 6);
      // Contra la pared: un pequeno impulso hacia arriba y giro, para que salten y rueden de vuelta.
      const vistos = new Set();
      for (const [c, v, pared] of choques) {
        if (vistos.has(c)) continue;
        vistos.add(c);
        const i = m.paredes.indexOf(pared), n = [[1, 0], [-1, 0], [0, 1], [0, -1]][i], f = Math.min(v, 40) * m.v.restitucion;
        if (c.velocity.y < 9) c.velocity.y += Math.min(9, f * 0.28);
        const giro = f * 0.4 * m.v.giro;
        c.angularVelocity.x += n[1] * giro + alea(giro * 0.5);
        c.angularVelocity.y += alea(giro * 0.4);
        c.angularVelocity.z += -n[0] * giro + alea(giro * 0.5);
      }
      return dados().some((d) => d.cuerpo.sleepState !== C.Body.SLEEPING);
    },
    soltar() { alfa = 0; ref = [0, -m.v.gravedad, 0]; },
  };
}
export { RADIO };
