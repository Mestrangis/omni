// Dados 3D sobre el tapete: three.js para verlos y cannon-es para que rueden, choquen entre ellos y con el marco.
// El resultado es la cara que queda arriba segun la fisica (en el d4, el numero de la esquina de arriba).
// Las condiciones iniciales salen del generador criptografico, asi que la tirada es justa.
import { cargar, crearEscena, bucle, liberar, golpe, golpeFinal, entre } from './motor.js';
import { forma } from './formas.js';
import { crearMundo, lanzar, tamPara, giroAlAzar, PASO, RADIO } from './fisica.js';
import { estilo as estiloDe, PUNTOS, SIMBOLOS, RUNAS, etiqueta } from './dados-estilos.js';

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

  // Mundo fisico: suelo, cuatro paredes (el marco) y techo (comun con la simulacion de equidad).
  const m = crearMundo(C), mundo = m.mundo;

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
    m.marco((vx - marco) / crece - 0.05, (vz - marco) / crece - 0.05);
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
    const { g, m: mat } = piezas(tipo, estiloActual);
    const malla = new T.Mesh(g, mat);
    malla.scale.setScalar(tam);
    const sombra = new T.Mesh(gMancha, new T.MeshBasicMaterial({ map: tMancha, transparent: true, depthWrite: false }));
    sombra.renderOrder = -1;
    s.add(sombra, malla);
    const cuerpo = m.cuerpo(tipo, tam, (v) => { if ((tirando && v > 4) || (libre.activo && v > 7)) golpe(v > 13); });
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
    libre.parar();
    mesaPlana();
    quitar();
    estiloActual = idEstilo;
    tam = tamPara(tipos.length);
    const cols = Math.max(1, Math.min(tipos.length, Math.floor((2 * m.ancho) / (1.9 * tam))));
    dados = tipos.map((t, i) => {
      const d = crearDado(t), fila = Math.floor(i / cols), enFila = Math.min(cols, tipos.length - fila * cols);
      d.cuerpo.position.set(((i % cols) - (enFila - 1) / 2) * 1.9 * tam, 0.9 + fila * 1.6, (fila - (Math.ceil(tipos.length / cols) - 1) / 2) * 1.8 * tam);
      d.cuerpo.quaternion.copy(giroAlAzar(C));
      return d;
    });
    m.reposar(dados);
    copiar();
    r.render(s, cam);
  }

  // Tirada: la misma fisica que la simulacion de equidad (fisica.js); aqui solo se pinta y se vibra.
  let tirando = false, paso = null, alAcabar = null;
  const b = bucle((dt) => {
    const res = paso(dt);
    copiar();
    r.render(s, cam);
    if (!res) return true;
    tirando = false;
    golpeFinal();
    const fin = alAcabar;
    alAcabar = null;
    fin?.(res);
    return false;
  });

  function tirar() {
    if (tirando) return null;
    tirando = true;
    // La tirada siempre con la gravedad de la mesa quieta (la misma que la simulacion de equidad).
    libre.parar();
    mesaPlana();
    paso = lanzar(C, m, dados, tam);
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
      d.cuerpo.position.set((i % 4 - 1.5) * 0.9, 1.5 + Math.floor(i / 4), m.fondo - 0.5);
      d.cuerpo.velocity.set(i % 2 ? 2 : -2, 2, -14);
      d.cuerpo.angularVelocity.set(9, -7, 11);
    });
    for (let i = 0; i < 360; i++) mundo.step(PASO);
    copiar();
    r.render(s, cam);
    quitar();
  }

  // Gravedad y friccion de siempre (las de la simulacion de equidad).
  function mesaPlana() { mundo.gravity.set(0, -42, 0); mundo.frictionGravity = null; m.techo.position.y = 9; }
  // Agitar para mover: la gravedad la pone el movil (agitar.js). No es una tirada: no hay resultado ni se apunta;
  // los dados se mueven mientras haga falta y el bucle se para en cuanto se quedan quietos.
  // Sensibilidad (Ajustes de Dados): suave, normal o bestia. Multiplica la inclinacion, los tirones y los saltos.
  const FUERZAS = { suave: 1, normal: 1.8, bestia: 3 };
  let ref = [0, -42, 0], alfa = 0, k = FUERZAS.bestia, ultimoTiron = 0;
  const friccion = new C.Vec3();
  const eje = new C.Vec3(), imp = new C.Vec3();
  const vmax = () => 30 + 22 * k;
  const libre = bucle((dt) => {
    if (tirando || !dados.length) return false;
    for (const d of dados) {
      const c = d.cuerpo, p = c.position, v = c.velocity;
      // Girar el movil de golpe empuja los dados hacia el lado contrario (fuerza de Euler de una bandeja que gira).
      if (Math.abs(alfa) > 1.5) { eje.set(-alfa * p.z, 0, alfa * p.x); c.applyForce(eje.scale(c.mass, eje)); }
      const rapidez = v.length();
      if (rapidez > vmax()) v.scale(vmax() / rapidez, v);
    }
    mundo.step(PASO, dt, 6);
    copiar();
    r.render(s, cam);
    return !dados.every((d) => d.cuerpo.sleepState === C.Body.SLEEPING);
  });
  function mover({ g, alfa: a, meneo = 0, empuje = [0, 0, 0], fuerza }) {
    if (tirando || !dados.length) return;
    if (fuerza) k = FUERZAS[fuerza] ?? k;
    // Inclinar: la parte horizontal de la gravedad, multiplicada (resbalan mas rapido).
    const lim = (v) => Math.max(-260, Math.min(260, v));
    g = [lim(g[0] * (0.6 + 0.6 * k)), g[1], lim(g[2] * (0.6 + 0.6 * k))];
    mundo.gravity.set(g[0], g[1], g[2]);
    // Con la friccion de las tiradas, en cannon-es un dado apoyado no resbala ni con el movil a 45 grados.
    // Medido con fisica.js: con esta, el d6 aguanta a 10 grados y resbala hacia los 20-30, el d20 y el d4 algo
    // antes (como en un tapete). Depende del peso que aprieta contra la mesa: si se levanta el movil, menos.
    friccion.set(0, Math.max(0, -g[1]) / (250 * k), 0);
    mundo.frictionGravity = friccion;
    // Techo: con mas fuerza, mas sitio para volar (sin llegar a la camara).
    m.techo.position.y = (2.6 + 0.9 * k) * tam + 0.6;
    alfa = a * (0.7 + 0.5 * k);
    // Tiron: el movil acelera y los dados, por inercia, salen hacia el otro lado (empuje ya va en ese sentido).
    // Un meneo fuerte ademas los hace saltar y dar vueltas, y chocan contra los bordes del tapete.
    const fuerte = Math.hypot(...empuje), ahora = performance.now();
    let tiron = false;
    if (fuerte > 6 && ahora - ultimoTiron > 45) {
      ultimoTiron = ahora;
      tiron = true;
      const f = 0.05 * k;
      for (const d of dados) {
        const c = d.cuerpo, h = 0.75 + Math.random() * 0.5;
        imp.set(empuje[0] * f * h, Math.max(0, empuje[1]) * f * 0.6, empuje[2] * f * h);
        if (meneo > 10) imp.y += Math.min(meneo, 45) * 0.16 * k * h;
        c.wakeUp();
        c.applyImpulse(imp.scale(c.mass, imp));
        if (meneo > 8) {
          const giro = Math.min(meneo, 45) * 0.55 * k;
          c.angularVelocity.set(c.angularVelocity.x + (Math.random() - 0.5) * giro, c.angularVelocity.y + (Math.random() - 0.5) * giro, c.angularVelocity.z + (Math.random() - 0.5) * giro);
        }
      }
    }
    // Solo se despiertan si la gravedad cambia de verdad (unos 3 grados) o se gira de golpe: asi, con el movil
    // quieto, el bucle se para y no gasta bateria.
    // Tambien si alguno se quedo dormido pegado al techo (con el movil boca abajo) y ahora la gravedad tira hacia abajo.
    const enElAire = g[1] < -10 && dados.some((d) => d.cuerpo.sleepState === C.Body.SLEEPING && d.cuerpo.position.y > m.techo.position.y - d.r * 1.3);
    if (tiron || enElAire || Math.hypot(g[0] - ref[0], g[1] - ref[1], g[2] - ref[2]) > 2.5 || Math.abs(a) > 3) {
      ref = [...g];
      for (const d of dados) d.cuerpo.wakeUp();
      if (!libre.activo) libre.iniciar();
    }
  }
  // Al dejar de escuchar, la mesa vuelve a estar plana (sin mover los dados).
  function soltar() { alfa = 0; ref = [0, -42, 0]; if (!tirando) mesaPlana(); }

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
    mover,
    soltar,
    get tirando() { return tirando; },
    destruir() {
      b.fin(); libre.fin(); precalentar.fin(); ro.disconnect();
      quitar();
      for (const g of cacheG.values()) g.dispose();
      gMancha.dispose(); tMancha.dispose();
      for (const m of cacheM.values()) { m.map?.dispose(); m.bumpMap?.dispose(); m.alphaMap?.dispose(); m.dispose(); }
      liberar(r, s);
      lienzo.remove();
    },
  };
}
