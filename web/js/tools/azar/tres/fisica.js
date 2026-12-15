// Fisica de los dados (cannon-es, sin three.js ni navegador): mundo con tapete y marco, lanzamiento, reposo,
// empujones a los que quedan de canto y lectura de la cara de arriba. La usan los dados 3D y la simulacion de
// equidad (scripts/equidad.mjs), asi que lo que se comprueba alli es exactamente lo que pasa en la app.
import { forma, RADIO } from './formas.js';
import { azar, entre } from './sorteo.js';

export const PASO = 1 / 120;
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
  const mundo = new C.World({ gravity: new C.Vec3(0, -42, 0), allowSleep: true });
  mundo.defaultContactMaterial.friction = 0.3;
  const mDado = new C.Material('dado'), mMesa = new C.Material('mesa'), mPared = new C.Material('pared');
  mundo.addContactMaterial(new C.ContactMaterial(mDado, mMesa, { friction: 0.32, restitution: 0.34 }));
  mundo.addContactMaterial(new C.ContactMaterial(mDado, mDado, { friction: 0.18, restitution: 0.42 }));
  mundo.addContactMaterial(new C.ContactMaterial(mDado, mPared, { friction: 0.1, restitution: 0.55 }));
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
  const m = { mundo, techo, ancho: 2.5, fondo: 1.6 };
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
    const cuerpo = new C.Body({ mass: 1, material: mDado, shape: figura, linearDamping: 0.12, angularDamping: 0.12, allowSleep: true, sleepSpeedLimit: 0.18, sleepTimeLimit: 0.3 });
    if (alChocar) cuerpo.addEventListener('collide', (ev) => alChocar(Math.abs(ev.contact.getImpactVelocityAlongNormal())));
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
    c.velocity.set(entre(-3.5, 3.5), entre(1, 4), -entre(11, 16));
    c.angularVelocity.set(entre(-18, 18), entre(-18, 18), entre(-18, 18));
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
export { RADIO };
