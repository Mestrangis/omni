// Moneda 3D: laton con cara, cruz y canto estriado. Sube, gira de canto sobre un eje casi horizontal
// y cae mostrando el resultado, que se decide antes (al azar y sin sesgo) para que la animacion acabe en esa cara.
import { cargar, crearEscena, bucle, liberar, golpe, golpeFinal, entre, azar } from './motor.js';
import { pintar, pintarCanto } from './moneda-caras.js';

const GROSOR = 0.127; // 14 px a 220 px de diametro (6 %)
const VUELO = 1.6, ASIENTO = 0.55;

const ENCIMA = 170;
export async function crearMoneda(caja, inicial = 'cara') {
  const T = await cargar();
  await document.fonts?.load("800 13px 'Big Shoulders Display'").catch(() => {});
  await document.fonts?.load("900 66px 'Big Shoulders Display'").catch(() => {});
  const lienzo = document.createElement('canvas');
  lienzo.className = 'az-3d az-3d-alto';
  caja.append(lienzo);
  const { r, s } = crearEscena(T, lienzo, { sombras: false });

  const cam = new T.PerspectiveCamera(30, 1, 0.1, 60);
  s.add(new T.HemisphereLight(0xfff6e0, 0x2a3a30, 0.55));
  const sol = new T.DirectionalLight(0xfff1d6, 1.7);
  sol.position.set(-3, 8, 4);
  s.add(sol);

  // Texturas pintadas con las caras del diseno.
  const tex = (cara) => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    pintar(c, cara);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = r.capabilities.getMaxAnisotropy();
    t.center.set(0.5, 0.5);
    return t;
  };
  const cCanto = document.createElement('canvas');
  cCanto.width = 1024; cCanto.height = 16;
  pintarCanto(cCanto);
  const tCanto = new T.CanvasTexture(cCanto);
  tCanto.colorSpace = T.SRGBColorSpace;
  tCanto.wrapS = T.RepeatWrapping;
  const tCara = tex('cara'), tCruz = tex('cruz');
  // En las tapas del cilindro la imagen sale girada: se endereza para que el monograma quede de pie.
  tCara.rotation = Math.PI / 2;
  tCruz.rotation = -Math.PI / 2;
  const metal = (map, extra = {}) => new T.MeshStandardMaterial({ map, metalness: 0.78, roughness: 0.36, bumpMap: map, bumpScale: 0.6, ...extra });
  const moneda = new T.Mesh(new T.CylinderGeometry(1, 1, GROSOR, 96, 1), [
    new T.MeshStandardMaterial({ map: tCanto, metalness: 0.85, roughness: 0.42 }), metal(tCara), metal(tCruz)]);
  s.add(moneda);

  // Sombra difusa en el tapete: mas pequena y clara cuanto mas alta esta la moneda.
  const cs = document.createElement('canvas');
  cs.width = cs.height = 128;
  const g = cs.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const sombra = new T.Mesh(new T.PlaneGeometry(2.7, 2.7), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cs), transparent: true, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2;
  sombra.position.y = 0.001;
  s.add(sombra);

  // Estado: giro sobre el eje de vuelo (0 = cara arriba), rumbo sobre la vertical y posicion.
  const eje = new T.Vector3(1, 0, 0), arriba = new T.Vector3(0, 1, 0), bamboleo = new T.Vector3(0, 0, 1);
  let giro = inicial === 'cruz' ? Math.PI : 0, rumbo = 0.14, alto = 0, avance = 0, tilt = 0;
  const base = 0.12; // la moneda reposa algo por debajo del centro de la pantalla
  const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion();
  function colocar() {
    eje.set(Math.cos(rumbo), 0, -Math.sin(rumbo));
    bamboleo.set(Math.sin(rumbo), 0, Math.cos(rumbo));
    qa.setFromAxisAngle(eje, giro);
    qb.setFromAxisAngle(bamboleo, tilt);
    qc.setFromAxisAngle(arriba, 0);
    moneda.quaternion.copy(qb).multiply(qa);
    moneda.position.set(0, GROSOR / 2 + alto, base - avance);
    const k = 1 - Math.min(0.45, alto * 0.32);
    sombra.scale.setScalar(k);
    sombra.position.z = base - avance * 0.25;
    sombra.material.opacity = Math.max(0.35, 1 - alto * 0.45);
  }

  function medir() {
    // El lienzo sube ENCIMA px por encima de la caja para que la moneda no se corte en lo alto del vuelo;
    // la camara sigue centrada en la caja.
    const w = caja.clientWidth || 300, h = caja.clientHeight || 360;
    r.setSize(w, h + ENCIMA, false);
    cam.aspect = w / (h + 2 * ENCIMA);
    cam.setViewOffset(w, h + 2 * ENCIMA, 0, 0, w, h + ENCIMA);
    // Diametro de unos 220 px (o el 62 % del ancho si no cabe) con la camara 14 grados inclinada.
    const diam = Math.min(220, w * 0.62, h * 0.68), visible = (2 * (h + 2 * ENCIMA)) / diam, d = visible / (2 * Math.tan((cam.fov * Math.PI) / 360));
    cam.position.set(0, d * Math.cos(0.244), d * Math.sin(0.244));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    dibujar();
  }
  const dibujar = () => { colocar(); r.render(s, cam); };

  // Animacion de un lanzamiento.
  let anim = null;
  const b = bucle((dt) => {
    if (!anim) return false;
    anim.t += dt;
    const a = anim, t = Math.min(1, a.t / VUELO);
    if (a.t <= VUELO) {
      alto = 4 * a.altura * t * (1 - t);
      avance = 4 * a.lejos * t * (1 - t);
      giro = a.desde + (a.hasta - a.desde) * (1 - Math.pow(1 - t, 1.6));
      rumbo = a.rumbo0 + a.deriva * t;
      tilt = 0;
    } else {
      // Aterriza: dos botes pequenos y un bamboleo que se apaga, sin cambiar de cara.
      const u = a.t - VUELO;
      if (!a.toco) { a.toco = true; golpeFinal(); }
      alto = Math.max(0, 0.13 * Math.exp(-7 * u) * Math.abs(Math.sin(u * 17)));
      if (!a.bote && u > 0.17) { a.bote = true; golpe(false); }
      avance = 0;
      giro = a.hasta;
      tilt = a.lado * 0.16 * Math.exp(-6.5 * u) * Math.sin(u * 30);
    }
    dibujar();
    if (a.t >= VUELO + ASIENTO) {
      alto = 0; tilt = 0; giro = a.hasta % (Math.PI * 2);
      dibujar();
      anim = null;
      a.listo();
      return false;
    }
    return true;
  });

  const ro = new ResizeObserver(() => { if (!anim) medir(); });
  ro.observe(caja);
  medir();

  return {
    // resultado: 'cara' o 'cruz' (decidido fuera, al azar).
    lanzar(resultado) {
      if (anim) return anim.promesa;
      const ahora = ((giro % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const esCara = ahora < Math.PI / 2 || ahora > Math.PI * 1.5;
      const vueltas = 5 + (azar() < 0.5 ? 0 : 1);
      const desde = esCara ? 0 : Math.PI;
      const hasta = desde + vueltas * 2 * Math.PI + ((resultado === 'cara') === esCara ? 0 : Math.PI);
      let listo;
      const promesa = new Promise((ok) => { listo = ok; });
      anim = { t: 0, desde, hasta, altura: entre(0.95, 1.2), lejos: entre(1.1, 1.4), rumbo0: rumbo, deriva: entre(-0.45, 0.45), lado: azar() < 0.5 ? -1 : 1, listo, promesa };
      golpe(true);
      b.iniciar();
      return promesa;
    },
    destruir() {
      b.fin(); ro.disconnect();
      liberar(r, s);
      lienzo.remove();
    },
  };
}
