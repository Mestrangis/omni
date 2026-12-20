// Moneda 3D: laton con cara, cruz y canto estriado. Vuela, bota y a veces rueda de canto (moneda-fisica.js).
// El resultado se sortea antes; la simulacion se prepara entera antes de ensenarla y acaba en esa cara.
import { cargar, crearEscena, bucle, liberar, golpe, golpeFinal } from './motor.js';
import { pintar, pintarCanto } from './moneda-caras.js';
import { GROSOR, PASO, preparar, pose, deEje, por, normal } from './moneda-fisica.js';

const ENCIMA = 170, INCLINA = 0.5;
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

  // Estado: donde esta y como (cuaternion). En reposo, plana.
  let p = [0, GROSOR / 2, 0], q = por(deEje([0, 1, 0], 0.14), deEje([1, 0, 0], inicial === 'cruz' ? Math.PI : 0));
  const BASE = 0.12; // la moneda reposa algo por debajo del centro de la pantalla
  function colocar() {
    moneda.quaternion.set(...q);
    moneda.position.set(p[0], p[1], BASE + p[2]);
    // La sombra se estrecha con la moneda de canto, mirando hacia donde se inclina.
    const alto = Math.max(0, p[1] - GROSOR / 2), n = normal(q), k = 1 - Math.min(0.45, alto * 0.2);
    sombra.scale.set(k * Math.max(0.3, Math.abs(n[1])), k, 1);
    sombra.rotation.z = Math.atan2(-n[2], n[0]);
    sombra.position.set(p[0] + alto * 0.1, 0.001, BASE + p[2] - alto * 0.12);
    sombra.material.opacity = Math.max(0.3, 1 - alto * 0.3);
  }

  function medir() {
    // El lienzo sube ENCIMA px por encima de la caja para que la moneda no se corte en lo alto del vuelo;
    // la camara sigue centrada en la caja.
    const w = caja.clientWidth || 300, h = caja.clientHeight || 360;
    r.setSize(w, h + ENCIMA, false);
    cam.aspect = w / (h + 2 * ENCIMA);
    cam.setViewOffset(w, h + 2 * ENCIMA, 0, 0, w, h + ENCIMA);
    // Diametro de unos 200 px (o el 56 % del ancho si no cabe; en una mesa grande, la mitad de su alto) con la camara inclinada para que se vea botar.
    const diam = Math.min(Math.max(200, h * 0.5), w * 0.56, h * 0.62), visible = (2 * (h + 2 * ENCIMA)) / diam, d = visible / (2 * Math.tan((cam.fov * Math.PI) / 360));
    cam.position.set(0, d * Math.cos(INCLINA), d * Math.sin(INCLINA));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    dibujar();
  }
  const dibujar = () => { colocar(); r.render(s, cam); };

  // Animacion de un lanzamiento ya simulado.
  let anim = null, plan = null, tPlan = 0;
  // El siguiente se deja preparado mientras no se hace nada, para que salga al tocar.
  const prever = () => { clearTimeout(tPlan); tPlan = setTimeout(() => { if (!anim) plan ??= preparar(p[0], p[2], q); }, 250); };
  const b = bucle((dt) => {
    if (!anim) return false;
    const a = anim;
    a.t += dt;
    ({ p, q } = pose(a.s, a.t, a.vuelta));
    while (a.s.golpes[a.i]?.t <= a.t) { const { v } = a.s.golpes[a.i]; if (!a.i) golpeFinal(); else golpe(v > 3); a.i++; }
    const fin = a.t >= a.s.dura + PASO;
    if (fin) {
      // Del todo plana: lo que le falta es menos de 3 grados.
      const n = normal(q), s = Math.sign(n[1]), eje = [-n[2] * s, 0, n[0] * s], l = Math.hypot(...eje);
      if (l > 1e-6) q = por(deEje(eje.map((x) => x / l), Math.asin(Math.min(1, l))), q);
      p[1] = GROSOR / 2;
    }
    dibujar();
    if (!fin) return true;
    anim = null;
    prever();
    a.listo();
    return false;
  });

  const ro = new ResizeObserver(() => { if (!anim) medir(); });
  ro.observe(caja);
  medir();
  prever();

  return {
    // resultado: 'cara' o 'cruz' (decidido fuera, al azar).
    lanzar(resultado) {
      if (anim) return anim.promesa;
      clearTimeout(tPlan);
      const s = plan ?? preparar(p[0], p[2], q, 60);
      plan = null;
      let listo;
      const promesa = new Promise((ok) => { listo = ok; });
      anim = { t: 0, i: 0, s, vuelta: s.cara !== resultado, listo, promesa };
      golpe(true);
      b.iniciar();
      return promesa;
    },
    destruir() {
      clearTimeout(tPlan); b.fin(); ro.disconnect();
      liberar(r, s);
      lienzo.remove();
    },
  };
}
