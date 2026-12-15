// Dados 3D sobre el tapete: three.js para verlos y cannon-es para que rueden, choquen entre ellos y con el marco.
// El resultado es la cara que queda arriba segun la fisica (en el d4, el numero de la esquina de arriba).
// Las condiciones iniciales salen del generador criptografico, asi que la tirada es justa.
import { cargar, crearEscena, bucle, liberar, golpe, golpeFinal, entre, azar } from './motor.js';
import { estilo as estiloDe, PUNTOS, SIMBOLOS, RUNAS, etiqueta } from './dados-estilos.js';

const PHI = (1 + Math.sqrt(5)) / 2;
// Radio (centro a vertice) de cada dado, en unidades del dado.
const RADIO = { d4: 0.98, d6: 0.8, d8: 0.82, d10: 0.8, d12: 0.84, d20: 0.86 };

function verticesDe(tipo) {
  switch (tipo) {
    case 'd4': return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    case 'd6': return [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    case 'd8': return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    case 'd10': {
      // Trapezoedro pentagonal: dos vertices polares y diez en zigzag; con esta altura las cometas son planas.
      const c = Math.cos(Math.PI / 5), h = (1 - c) / (1 + c), v = [[0, 1, 0], [0, -1, 0]];
      for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5; v.push([Math.cos(a), k % 2 ? -h : h, Math.sin(a)]); }
      return v;
    }
    case 'd12': {
      const v = [], a = 1 / PHI;
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x, y, z]);
      for (const s of [-1, 1]) for (const t of [-1, 1]) { v.push([0, s * a, t * PHI]); v.push([s * a, t * PHI, 0]); v.push([s * PHI, 0, t * a]); }
      return v;
    }
    default: {
      const v = [];
      for (const s of [-1, 1]) for (const t of [-1, 1]) { v.push([0, s, t * PHI]); v.push([s, t * PHI, 0]); v.push([t * PHI, 0, s]); }
      return v;
    }
  }
}

const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const largo = (a) => Math.hypot(...a);
const unidad = (a) => { const l = largo(a); return [a[0] / l, a[1] / l, a[2] / l]; };

// Caras de la envolvente convexa: indices en sentido antihorario vistos desde fuera.
function carasDe(V) {
  const planos = [];
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) for (let k = j + 1; k < V.length; k++) {
    let n = cruz(resta(V[j], V[i]), resta(V[k], V[i]));
    if (largo(n) < 1e-9) continue;
    n = unidad(n);
    let d = punto(n, V[i]), mas = 0, menos = 0;
    for (const p of V) { const s = punto(n, p) - d; if (s > 1e-6) mas++; else if (s < -1e-6) menos++; }
    if (mas && menos) continue;
    if (mas) { n = n.map((x) => -x); d = -d; }
    if (planos.some((p) => punto(p.n, n) > 1 - 1e-6 && Math.abs(p.d - d) < 1e-6)) continue;
    planos.push({ n, d });
  }
  return planos.map(({ n, d }) => {
    const idx = V.map((_, i) => i).filter((i) => Math.abs(punto(n, V[i]) - d) < 1e-6);
    const c = idx.reduce((a, i) => [a[0] + V[i][0] / idx.length, a[1] + V[i][1] / idx.length, a[2] + V[i][2] / idx.length], [0, 0, 0]);
    const e1 = unidad(resta(V[idx[0]], c)), e2 = cruz(n, e1);
    idx.sort((a, b) => Math.atan2(punto(resta(V[a], c), e2), punto(resta(V[a], c), e1)) - Math.atan2(punto(resta(V[b], c), e2), punto(resta(V[b], c), e1)));
    return { idx, n, c };
  });
}

// Forma de cada tipo (una sola vez): vertices escalados, caras, valores y marco 2D de cada cara.
const formas = new Map();
function forma(tipo) {
  if (formas.has(tipo)) return formas.get(tipo);
  let V = verticesDe(tipo);
  const rmax = Math.max(...V.map(largo));
  V = V.map((p) => p.map((x) => (x / rmax) * RADIO[tipo]));
  const C = carasDe(V);
  // Valores: caras opuestas suman N + 1 (en el d10, del 0 al 9, suman 9). En el d4 cada vertice tiene su numero.
  const N = C.length;
  if (tipo !== 'd4') {
    const orden = C.map((_, i) => i).sort((a, b) => C[b].n[1] - C[a].n[1] || Math.atan2(C[a].n[2], C[a].n[0]) - Math.atan2(C[b].n[2], C[b].n[0]));
    let bajo = 1;
    for (const i of orden) {
      if (C[i].valor) continue;
      C[i].valor = bajo;
      const o = C.findIndex((f) => !f.valor && punto(f.n, C[i].n) < -0.999);
      if (o >= 0) C[o].valor = N + 1 - bajo;
      bajo++;
    }
    if (tipo === 'd10') C.forEach((f) => { f.valor -= 1; });
  }
  // Marco de cada cara: "arriba" hacia el vertice mas lejano (en el d6, hacia el centro de una arista).
  for (const f of C) {
    let u;
    if (tipo === 'd6') { const a = V[f.idx[0]], b = V[f.idx[1]]; u = unidad(resta([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], f.c)); }
    else { const lejos = f.idx.reduce((m, i) => (largo(resta(V[i], f.c)) > largo(resta(V[m], f.c)) + 1e-6 ? i : m), f.idx[0]); u = unidad(resta(V[lejos], f.c)); }
    const r = cruz(u, f.n);
    f.u = u; f.r = r;
    f.p2 = f.idx.map((i) => { const d = resta(V[i], f.c); return [punto(d, r), punto(d, u)]; });
    // Radio inscrito (distancia minima del centro a un lado).
    f.rin = Math.min(...f.p2.map((p, i) => { const q = f.p2[(i + 1) % f.p2.length]; return Math.abs(p[0] * q[1] - p[1] * q[0]) / Math.hypot(q[0] - p[0], q[1] - p[1]); }));
  }
  const maxR = Math.max(...C.flatMap((f) => f.p2.map((p) => Math.hypot(p[0], p[1]))));
  const v = { tipo, V, C, maxR };
  formas.set(tipo, v);
  return v;
}

// Que se lee en un dado con este giro (quaternion de cannon). Devuelve el valor y lo plana que esta la cara.
function leer(tipo, q, C) {
  const f = forma(tipo);
  const g = (p) => q.vmult(new C.Vec3(p[0], p[1], p[2]));
  if (tipo === 'd4') {
    let mejor = 0, alto = -Infinity;
    f.V.forEach((p, i) => { const y = g(p).y; if (y > alto) { alto = y; mejor = i; } });
    const abajo = Math.min(...f.C.map((c) => g(c.n).y));
    return { valor: mejor + 1, plano: -abajo };
  }
  let mejor = 0, alto = -Infinity;
  f.C.forEach((c, i) => { const y = g(c.n).y; if (y > alto) { alto = y; mejor = i; } });
  const valor = f.C[mejor].valor;
  return { valor: tipo === 'd10' && valor === 0 ? 10 : valor, cara: valor, plano: alto };
}

// Textura de un tipo en un estilo: cada cara en su celda, con su numero (o puntos, o simbolo) y una mascara
// (numeros en blanco sobre negro) para el grabado, las incrustaciones de metal y la transparencia del cristal.
function pintarCaras(f, e, cel) {
  const cols = Math.ceil(Math.sqrt(f.C.length)), filas = Math.ceil(f.C.length / cols);
  const hacer = () => { const c = document.createElement('canvas'); c.width = cols * cel; c.height = filas * cel; return c; };
  const color = hacer(), mascara = hacer();
  const k = (cel / 2) * 0.94 / f.maxR;
  const capas = [[color.getContext('2d'), false], [mascara.getContext('2d'), true]];
  for (const [c, esMascara] of capas) {
    c.fillStyle = esMascara ? (e.id === 'cristal' ? '#4A4A4A' : '#000') : (e.id === 'cristal' ? '#D8F2F4' : e.cara);
    c.fillRect(0, 0, color.width, color.height);
  }
  f.C.forEach((cara, i) => {
    const x0 = (i % cols) * cel + cel / 2, y0 = Math.floor(i / cols) * cel + cel / 2;
    cara.uv = cara.p2.map(([px, py]) => [(x0 + px * k) / color.width, 1 - (y0 - py * k) / color.height]);
    const rin = cara.rin * k;
    for (const [c, esMascara] of capas) {
      c.save();
      c.translate(x0, y0);
      const tinta = esMascara ? '#FFF' : e.tinta;
      if (!esMascara) {
        // Vetas del marmol y filo de cada cara (como en los dibujos).
        if (e.vetas) {
          c.strokeStyle = e.vetas; c.globalAlpha = 0.45; c.lineWidth = cel * 0.008;
          for (let v = 0; v < 3; v++) {
            c.beginPath();
            const a = entre(0, Math.PI), r = cel * 0.5;
            c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            c.bezierCurveTo(entre(-r, r) * 0.6, entre(-r, r) * 0.6, entre(-r, r) * 0.6, entre(-r, r) * 0.6, -Math.cos(a) * r, -Math.sin(a) * r);
            c.stroke();
          }
          c.globalAlpha = 1;
        }
        c.beginPath();
        cara.p2.forEach(([px, py], j) => (j ? c.lineTo(px * k, -py * k) : c.moveTo(px * k, -py * k)));
        c.closePath();
        c.strokeStyle = e.id === 'cristal' ? 'rgba(255,255,255,.9)' : e.filo;
        c.lineWidth = cel * 0.02;
        c.globalAlpha = 0.7; c.stroke(); c.globalAlpha = 1;
      }
      if (e.runas) {
        // Una runa junto a cada lado, grabada.
        c.strokeStyle = esMascara ? '#FFF' : e.tinta; c.lineWidth = cel * 0.012; c.globalAlpha = esMascara ? 1 : 0.7;
        cara.p2.forEach((p, j) => {
          const q = cara.p2[(j + 1) % cara.p2.length], mx = ((p[0] + q[0]) / 2) * k * 0.78, my = -((p[1] + q[1]) / 2) * k * 0.78;
          c.save(); c.translate(mx, my); c.rotate(Math.atan2(my, mx) + Math.PI / 2); c.scale(cel / 180, cel / 180); c.translate(-3, -4);
          c.stroke(new Path2D(RUNAS[(i + j) % RUNAS.length])); c.restore();
        });
        c.globalAlpha = 1;
      }
      c.fillStyle = tinta;
      if (f.tipo === 'd6' && e.d6 !== 'numeros') {
        const l = rin * 2 * 0.86;
        if (e.d6 === 'simbolos') {
          c.save(); c.translate(-l / 2, -l / 2); c.scale(l / 100, l / 100); c.fill(new Path2D(SIMBOLOS[cara.valor])); c.restore();
        } else {
          for (const [a, b] of PUNTOS[cara.valor]) { c.beginPath(); c.arc((a - 0.5) * l, (b - 0.5) * l, l * 0.095, 0, Math.PI * 2); c.fill(); }
        }
      } else if (f.tipo === 'd4') {
        // Tres numeros por cara, cada uno mirando a su esquina: se lee el de la esquina de arriba.
        c.font = e.letra.replace(/ /, ` ${Math.round(rin * 0.95)}px `);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        cara.idx.forEach((vi, j) => {
          const [px, py] = cara.p2[j];
          c.save(); c.translate(px * k * 0.5, -py * k * 0.5); c.rotate(Math.atan2(px, py));
          if (e.perfil && !esMascara) { c.lineWidth = rin * 0.06; c.strokeStyle = e.perfil; c.strokeText(String(vi + 1), 0, 0); }
          c.fillText(String(vi + 1), 0, 0); c.restore();
        });
      } else {
        const t = etiqueta(f.tipo, f.tipo === 'd10' ? cara.valor : cara.valor), tam = rin * ({ d6: 1.3, d8: 1.05, d10: 1.15, d12: 1.05, d20: 1.0 }[f.tipo] ?? 1);
        c.font = e.letra.replace(/ /, ` ${Math.round(tam)}px `);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        const dy = f.tipo === 'd8' || f.tipo === 'd20' ? rin * 0.12 : f.tipo === 'd10' ? -rin * 0.15 : 0;
        if (e.perfil && !esMascara) { c.lineWidth = tam * 0.05; c.strokeStyle = e.perfil; c.strokeText(t, 0, dy); }
        c.fillText(t, 0, dy);
      }
      c.restore();
    }
  });
  return { color, mascara };
}

// Material de cada estilo, segun el diseno.
function material(T, e, color, mascara, aniso) {
  const tc = new T.CanvasTexture(color), tm = new T.CanvasTexture(mascara);
  tc.colorSpace = T.SRGBColorSpace;
  tc.anisotropy = tm.anisotropy = aniso;
  const comun = { map: tc, flatShading: true };
  switch (e.id) {
    case 'cristal': return new T.MeshPhysicalMaterial({ ...comun, color: 0xBEE8EC, transparent: true, alphaMap: tm, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, ior: 1.5, side: T.DoubleSide, depthWrite: false });
    case 'rojo': return new T.MeshPhysicalMaterial({ ...comun, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, bumpMap: tm, bumpScale: -2 });
    case 'marmol': return new T.MeshPhysicalMaterial({ ...comun, roughness: 0.35, metalness: 1, metalnessMap: tm, clearcoat: 0.3, bumpMap: tm, bumpScale: -1.5 });
    case 'fantasia': return new T.MeshStandardMaterial({ ...comun, roughness: 0.35, metalness: 1, bumpMap: tm, bumpScale: -2.5 });
    case 'simbolos': return new T.MeshPhysicalMaterial({ ...comun, roughness: 0.4, metalness: 1, metalnessMap: tm, clearcoat: 0.2, bumpMap: tm, bumpScale: 1.2 });
    default: return new T.MeshPhysicalMaterial({ ...comun, roughness: 0.55, metalness: 0, clearcoat: 0.2, clearcoatRoughness: 0.4, bumpMap: tm, bumpScale: -1.5 });
  }
}

function geometria(T, f) {
  const pos = [], uv = [];
  for (const cara of f.C) {
    for (let j = 1; j < cara.idx.length - 1; j++) for (const t of [0, j, j + 1]) {
      pos.push(...f.V[cara.idx[t]]);
      uv.push(...cara.uv[t]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Cuaternion al azar uniforme (Shoemake).
function giroAlAzar(C) {
  const u1 = azar(), u2 = azar() * 2 * Math.PI, u3 = azar() * 2 * Math.PI;
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return new C.Quaternion(a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3));
}

export async function crearMesa(caja) {
  const T = await cargar();
  const C = T.CANNON;
  await Promise.all(["800 40px 'Big Shoulders Display'", '700 40px Cinzel'].map((f) => document.fonts?.load(f).catch(() => {})));
  const lienzo = document.createElement('canvas');
  lienzo.className = 'az-3d';
  caja.append(lienzo);
  const { r, s } = crearEscena(T, lienzo, { sombras: false });
  const movil = matchMedia('(pointer: coarse)').matches;
  const cel = movil ? 192 : 256;

  s.environmentIntensity = 0.45;
  const cam = new T.PerspectiveCamera(32, 1, 0.5, 60);
  cam.up.set(0, 0, -1);
  s.add(new T.HemisphereLight(0xffffff, 0x1f3a32, 0.25));
  const sol = new T.DirectionalLight(0xfff4e2, 1.25);
  sol.position.set(-2.5, 10, 3.5);
  s.add(sol);
  // Sombras dibujadas (una mancha suave bajo cada dado, desplazada lejos de la luz): mucho mas baratas que un mapa
  // de sombras, que en moviles modestos traba el primer fotograma de cada tirada.
  const mancha = document.createElement('canvas');
  mancha.width = mancha.height = 128;
  const mc = mancha.getContext('2d'), rg = mc.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(0,0,0,.62)'); rg.addColorStop(0.45, 'rgba(0,0,0,.38)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  mc.fillStyle = rg; mc.fillRect(0, 0, 128, 128);
  const tMancha = new T.CanvasTexture(mancha), gMancha = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  // Mundo fisico: suelo, cuatro paredes (el marco) y techo.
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
  plano(mPared, [0, 9, 0], [1, 0, 0], Math.PI / 2);
  const paredes = [plano(mPared, [0, 0, 0], [0, 1, 0], Math.PI / 2), plano(mPared, [0, 0, 0], [0, 1, 0], -Math.PI / 2), plano(mPared, [0, 0, 0]), plano(mPared, [0, 0, 0], [0, 1, 0], Math.PI)];
  let ancho = 2.5, fondo = 1.6;

  function medir() {
    const w = caja.clientWidth || 340, h = caja.clientHeight || 250;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    const tan = Math.tan((cam.fov * Math.PI) / 360), mitad = 2.7;
    const H = (w >= h ? mitad : mitad / cam.aspect) / tan;
    cam.position.set(0, H, 0);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    // Paredes justo dentro del marco (12 px), contando con que lo alto de los dados se ve algo mas grande.
    const vz = H * tan, vx = vz * cam.aspect, marco = (12 / h) * 2 * vz, crece = H / (H - 0.9);
    ancho = (vx - marco) / crece - 0.05;
    fondo = (vz - marco) / crece - 0.05;
    paredes[0].position.set(-ancho, 0, 0);
    paredes[1].position.set(ancho, 0, 0);
    paredes[2].position.set(0, 0, -fondo);
    paredes[3].position.set(0, 0, fondo);
    r.render(s, cam);
  }

  // Geometria y material compartidos por tipo y estilo.
  const cacheG = new Map(), cacheM = new Map();
  const aniso = Math.min(4, r.capabilities.getMaxAnisotropy());
  function piezas(tipo, idEstilo) {
    const clave = `${tipo}|${idEstilo}`;
    if (!cacheM.has(clave)) {
      const f = forma(tipo), e = estiloDe(idEstilo);
      const { color, mascara } = pintarCaras(f, e, cel);
      cacheM.set(clave, material(T, e, color, mascara, aniso));
      cacheG.set(clave, geometria(T, f));
    }
    return { g: cacheG.get(clave), m: cacheM.get(clave) };
  }

  let dados = [], estiloActual = 'marfil', tam = 1;
  function quitar() {
    for (const d of dados) { s.remove(d.malla, d.sombra); d.sombra.material.dispose(); mundo.removeBody(d.cuerpo); }
    dados = [];
  }
  function crearDado(tipo) {
    const f = forma(tipo), { g, m } = piezas(tipo, estiloActual);
    const malla = new T.Mesh(g, m);
    malla.scale.setScalar(tam);
    const sombra = new T.Mesh(gMancha, new T.MeshBasicMaterial({ map: tMancha, transparent: true, depthWrite: false }));
    sombra.renderOrder = -1;
    s.add(sombra, malla);
    const forma3 = tipo === 'd6'
      ? new C.Box(new C.Vec3(f.V[6][0] * tam, f.V[6][1] * tam, f.V[6][2] * tam))
      : new C.ConvexPolyhedron({ vertices: f.V.map((p) => new C.Vec3(p[0] * tam, p[1] * tam, p[2] * tam)), faces: f.C.map((c) => c.idx) });
    const cuerpo = new C.Body({ mass: 1, material: mDado, shape: forma3, linearDamping: 0.12, angularDamping: 0.12, allowSleep: true, sleepSpeedLimit: 0.18, sleepTimeLimit: 0.3 });
    cuerpo.addEventListener('collide', (ev) => {
      if (!tirando) return;
      const v = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (v > 4) golpe(v > 11);
    });
    mundo.addBody(cuerpo);
    return { tipo, malla, cuerpo, sombra, r: RADIO[tipo] * tam };
  }
  const copiar = () => {
    for (const d of dados) {
      const p = d.cuerpo.position, alto = Math.max(0, p.y - d.r * 0.6);
      d.malla.position.copy(p); d.malla.quaternion.copy(d.cuerpo.quaternion);
      d.sombra.position.set(p.x + 0.12 + alto * 0.25, 0.002, p.z - 0.16 - alto * 0.35);
      d.sombra.scale.setScalar(d.r * 2.5 * (1 + alto * 0.18));
      d.sombra.material.opacity = Math.max(0.3, 1 - alto * 0.22);
    }
  };

  // Pone los dados elegidos quietos sobre el tapete (simulado de golpe, sin animar).
  function poner(tipos, idEstilo) {
    quitar();
    estiloActual = idEstilo;
    tam = tipos.length <= 3 ? 1 : tipos.length <= 6 ? 0.86 : tipos.length <= 9 ? 0.74 : 0.64;
    const cols = Math.max(1, Math.min(tipos.length, Math.floor((2 * ancho) / (1.9 * tam))));
    dados = tipos.map((t, i) => {
      const d = crearDado(t), fila = Math.floor(i / cols), enFila = Math.min(cols, tipos.length - fila * cols);
      d.cuerpo.position.set(((i % cols) - (enFila - 1) / 2) * 1.9 * tam, 0.9 + fila * 1.6, (fila - (Math.ceil(tipos.length / cols) - 1) / 2) * 1.8 * tam);
      d.cuerpo.quaternion.copy(giroAlAzar(C));
      return d;
    });
    for (let i = 0; i < 600 && dados.some((d) => d.cuerpo.sleepState !== C.Body.SLEEPING); i++) mundo.step(1 / 120);
    copiar();
    r.render(s, cam);
  }

  // Tirada: salen desde abajo del tapete hacia arriba con velocidad y giro al azar.
  let tirando = false, tiempo = 0, quietos = 0, empujones = 0, alAcabar = null;
  const b = bucle((dt) => {
    mundo.step(1 / 120, dt, 6);
    copiar();
    r.render(s, cam);
    tiempo += dt;
    const parados = dados.every((d) => d.cuerpo.sleepState === C.Body.SLEEPING || (d.cuerpo.velocity.length() < 0.06 && d.cuerpo.angularVelocity.length() < 0.12));
    quietos = parados ? quietos + dt : 0;
    if (quietos < 0.3 && tiempo < 9) return true;
    // Si alguno ha quedado apoyado de canto (contra otro o contra el marco), se le da un toque.
    const torcidos = dados.filter((d) => leer(d.tipo, d.cuerpo.quaternion, C).plano < 0.985);
    if (torcidos.length && empujones < 4) {
      empujones++;
      quietos = 0;
      for (const d of torcidos) {
        d.cuerpo.wakeUp();
        d.cuerpo.applyImpulse(new C.Vec3(entre(-1.5, 1.5), entre(3, 5), entre(-1.5, 1.5)));
        d.cuerpo.angularVelocity.set(entre(-6, 6), entre(-6, 6), entre(-6, 6));
      }
      return true;
    }
    tirando = false;
    golpeFinal();
    const fin = alAcabar;
    alAcabar = null;
    fin?.(dados.map((d) => ({ tipo: d.tipo, ...leer(d.tipo, d.cuerpo.quaternion, C) })));
    return false;
  });

  function tirar() {
    if (tirando) return null;
    tirando = true; tiempo = 0; quietos = 0; empujones = 0;
    const n = dados.length, cols = Math.max(1, Math.min(n, Math.floor((2 * ancho) / (1.5 * tam))));
    dados.forEach((d, i) => {
      const fila = Math.floor(i / cols), enFila = Math.min(cols, n - fila * cols);
      const c = d.cuerpo;
      c.wakeUp();
      c.position.set(((i % cols) - (enFila - 1) / 2) * 1.5 * tam + entre(-0.2, 0.2), 1.6 + fila * 1.3 * tam, fondo - 0.4 + entre(-0.1, 0.1));
      c.quaternion.copy(giroAlAzar(C));
      c.velocity.set(entre(-3.5, 3.5), entre(1, 4), -entre(11, 16));
      c.angularVelocity.set(entre(-18, 18), entre(-18, 18), entre(-18, 18));
    });
    golpe(true);
    const p = new Promise((ok) => { alAcabar = ok; });
    b.iniciar();
    return p;
  }

  // Calentamiento: una tirada invisible de todos los tipos (sin pintar), para que la primera de verdad no se trabe
  // mientras el navegador compila el codigo de los choques entre dados.
  function calentar() {
    poner(['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd6', 'd20'], estiloActual);
    dados.forEach((d, i) => {
      d.cuerpo.wakeUp();
      d.cuerpo.position.set((i % 4 - 1.5) * 0.9, 1.5 + Math.floor(i / 4), fondo - 0.5);
      d.cuerpo.velocity.set(i % 2 ? 2 : -2, 2, -14);
      d.cuerpo.angularVelocity.set(9, -7, 11);
    });
    for (let i = 0; i < 360; i++) mundo.step(1 / 120);
    copiar();
    r.render(s, cam);
    quitar();
  }

  const ro = new ResizeObserver(() => { medir(); if (!tirando) { copiar(); r.render(s, cam); } });
  ro.observe(caja);
  medir();
  calentar();
  // Unos fotogramas seguidos al abrir: el navegador prepara el lienzo animado ahora y no en el primer lanzamiento.
  let calor = 0;
  const precalentar = bucle(() => { if (tirando) return false; r.render(s, cam); return ++calor < 20; });
  precalentar.iniciar();

  return {
    poner,
    tirar,
    get tirando() { return tirando; },
    destruir() {
      b.fin(); precalentar.fin(); ro.disconnect();
      quitar();
      for (const g of cacheG.values()) g.dispose();
      gMancha.dispose(); tMancha.dispose();
      for (const m of cacheM.values()) { m.map?.dispose(); m.bumpMap?.dispose(); m.alphaMap?.dispose(); m.dispose(); }
      liberar(r, s);
      lienzo.remove();
    },
  };
}
