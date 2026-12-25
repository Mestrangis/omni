// La imagen para compartir una comparacion: 1080 x 1350, siempre oscura (design/putedex-afinidad.html, 4). Se dibuja a la mitad y se escala.
import * as gentes from '../../core/gente.js';
import { miId } from '../../core/nube.js';
import * as datos from './datos.js';
import { mirar } from './coincidir.js';

const AN = 540, AL = 675, M = 34, TINTA = '#F4F2EC', SUAVE = '#A3A19B', LETRA = '"Bricolage Grotesque", Arimo, sans-serif';

const traer = (url, ancho) => (!url ? Promise.resolve(null) : new Promise((ok) => {
  const i = new Image(), fin = (r) => { clearTimeout(reloj); ok(r); }, reloj = setTimeout(() => fin(null), 12e3);
  i.crossOrigin = 'anonymous'; // si no, el lienzo no se puede guardar
  i.onload = () => fin(i); i.onerror = () => fin(null);
  i.src = gentes.miniatura(url, ancho);
}));

export async function dibujar(d, x) {
  const m = mirar(d, x.u), hay = (e) => m.el.has(e) && m.yo.has(e) && m.suyo.has(e);
  const raras = x.raras.filter((r) => hay(r.e)), pegan = raras.length ? x.pegan.filter(hay).slice(0, 1) : m.distintos.concat(m.porUno).slice(0, 4).map((e) => e.id);
  const [cara1, cara2, ...fotos] = await Promise.all([traer(gentes.persona(miId())?.foto_url, 320), traer(gentes.persona(x.u)?.foto_url, 320),
    ...raras.map((r, i) => traer(datos.fotoEl(m.el.get(r.e)), i ? 480 : 1000)), ...pegan.map((e) => traer(datos.fotoEl(m.el.get(e)), 240)),
    document.fonts.load(`800 40px ${LETRA}`, 'Aa').catch(() => {}), document.fonts.load(`600 16px ${LETRA}`, 'Aa').catch(() => {})]);
  const lienzo = document.createElement('canvas'), c = lienzo.getContext('2d');
  lienzo.width = AN * 2; lienzo.height = AL * 2;
  c.scale(2, 2);
  c.imageSmoothingQuality = 'high';
  c.fillStyle = '#121214'; c.fillRect(0, 0, AN, AL);

  const fuente = (peso, t) => { c.font = `${peso} ${t}px ${LETRA}`; };
  function texto(s, px, py, { peso = 700, t = 16, tinta = TINTA, lado = 'left', max = AN - 2 * M } = {}) {
    fuente(peso, t); c.fillStyle = tinta; c.textAlign = lado; c.textBaseline = 'alphabetic';
    let l = [...s];
    if (c.measureText(s).width > max) { while (l.length && c.measureText(`${l.join('').trimEnd()}\u2026`).width > max) l.pop(); s = `${l.join('').trimEnd()}\u2026`; }
    c.fillText(s, px, py);
    return c.measureText(s).width;
  }
  function camino(px, py, w, h, r) {
    const [a, b, e, f] = Array.isArray(r) ? r : [r, r, r, r];
    c.beginPath(); c.moveTo(px + a, py); c.arcTo(px + w, py, px + w, py + h, b); c.arcTo(px + w, py + h, px, py + h, e); c.arcTo(px, py + h, px, py, f); c.arcTo(px, py, px + w, py, a); c.closePath();
  }
  const caja = (px, py, w, h, r, tinta) => { camino(px, py, w, h, r); c.fillStyle = tinta; c.fill(); };
  // Llena el hueco sin deformarla. En las altas se recorta mas por abajo, para no cortar caras.
  function foto(i, px, py, w, h, r) {
    const k = Math.max(w / i.naturalWidth, h / i.naturalHeight), iw = i.naturalWidth * k, ih = i.naturalHeight * k;
    c.save(); camino(px, py, w, h, r); c.clip(); c.drawImage(i, px + (w - iw) / 2, py + (h - ih) * 0.25, iw, ih); c.restore();
  }
  // Parte un nombre en lineas y lo pone todo lo grande que quepa.
  function nombreGrande(s, px, py, w, h, tope) {
    let t = tope, lineas;
    for (; ; t -= 2) {
      fuente(800, t); lineas = [''];
      for (const p of s.split(/\s+/)) { const con = lineas.at(-1) ? `${lineas.at(-1)} ${p}` : p; if (lineas.at(-1) && c.measureText(con).width > w) lineas.push(p); else lineas[lineas.length - 1] = con; }
      if (t <= 6 || lineas.length * t * 1.05 <= h && lineas.every((l) => c.measureText(l).width <= w)) break;
    }
    lineas.forEach((l, i) => texto(l, px + w / 2, py + h / 2 + (i - (lineas.length - 1) / 2) * t * 1.05 + t * 0.35, { peso: 800, t, tinta: '#141414', lado: 'center', max: w }));
  }
  function cosa(i, e, px, py, w, h, r, tope) {
    if (i) return foto(i, px, py, w, h, r);
    caja(px, py, w, h, r, m.yo.get(e).color);
    if (w < 60) return nombreGrande([...datos.nombreEl(m.el.get(e))][0]?.toLocaleUpperCase('es') ?? '?', px, py, w, h, tope);
    nombreGrande(datos.nombreEl(m.el.get(e)) || '?', px + 6, py + 4, w - 12, h - 8, tope);
  }
  function nivel(n, px, py, t, fondo = n.color) {
    caja(px, py, t, t, t * 0.22, fondo);
    fuente(800, t * 0.56);
    if (c.measureText(n.nombre).width <= t * 0.8) texto(n.nombre, px + t / 2, py + t * 0.5 + t * 0.56 * 0.35, { peso: 800, t: t * 0.56, tinta: '#141414', lado: 'center' });
    else nombreGrande(n.nombre, px + 2, py + 2, t - 4, t - 4, t * 0.4);
  }
  function cara(i, u, centro) {
    if (i) foto(i, centro - 60, 53, 120, 120, 60);
    else { caja(centro - 60, 53, 120, 120, 60, gentes.colorDe(u)); texto(gentes.iniciales(gentes.nombreDe(u)), centro, 128, { peso: 800, t: 42, tinta: gentes.tintaSobre(gentes.colorDe(u)), lado: 'center' }); }
    texto(gentes.nombreDe(u), centro, 194, { t: 15, lado: 'center', max: 150 });
  }

  texto(d.titulo, AN / 2, 39, { t: 17, tinta: '#B9B7B0', lado: 'center' });
  cara(cara1, miId(), 108); cara(cara2, x.u, AN - 108);
  if (x.pct != null) {
    let t = 96, a, b;
    for (; ; t -= 2) { fuente(800, t); a = c.measureText(String(x.pct)).width; fuente(800, t / 2); b = c.measureText('%').width; if (a + b + 3 <= 184) break; }
    const px = (AN - a - b - 3) / 2, py = 113 + t * 0.35;
    texto(String(x.pct), px, py, { peso: 800, t }); texto('%', px + a + 3, py, { peso: 800, t: t / 2 });
  }
  texto(!raras.length ? 'No coinciden en nada' : x.contra ? 'Los dos contra todo el grupo' : 'Sus coincidencias más raras', AN / 2, 228, { peso: 800, t: 23, lado: 'center' });

  const w = AN - 2 * M, grupo = (r) => r.g && m.niveles.get(r.g), dice = (r, corto) => { const g = grupo(r); return !g ? '' : g.id === m.yo.get(r.e).id ? (corto ? 'El grupo, igual' : 'El grupo también lo pone ahí') : corto ? `El grupo: ${g.nombre}` : `El grupo lo pone en ${g.nombre}`; };
  let y = 243;
  if (raras.length) {
    const [una, ...otras] = raras, alto = AL - M - y - (otras.length ? 135 : 0) - (pegan.length ? 42 : 0), i = fotos[0], de = datos.nombreEl(m.el.get(una.e)), solo = una.g && una.solo;
    cosa(i, una.e, M, y, w, alto, 16, 58);
    if (i) { c.save(); camino(M, y, w, alto, 16); c.clip(); const g = c.createLinearGradient(0, y + alto - 120, 0, y + alto); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,.72)'); g.addColorStop(1, 'rgba(0,0,0,.8)'); c.fillStyle = g; c.fillRect(M, y + alto - 120, w, 120); c.restore(); }
    const base = y + alto - 14 - 54, tx = M + 14 + 54 + 12, frase = `${solo ? 'Nadie más lo pone ahí. ' : ''}${dice(una)}`;
    nivel(m.yo.get(una.e), M + 14, base, 54, i ? undefined : 'rgba(255,255,255,.55)'); // sin foto, el fondo ya es de su color
    if (i && de) texto(de, tx, base + (frase ? 25 : 36), { peso: 800, t: 25, tinta: '#FFFFFF', max: w - 108 });
    if (frase) texto(frase, tx, base + (i && de ? 46 : 32), { peso: 500, t: 14, tinta: i ? '#E6E3DC' : '#141414', max: w - 108 });
    y += alto + 10;
    const cada = otras.length === 1 ? w : (w - 10) / 2;
    otras.forEach((r, k) => {
      const px = M + k * (cada + 10), n = datos.nombreEl(m.el.get(r.e)), j = fotos[k + 1], abajo = `${r.g && r.solo ? 'Nadie más · ' : ''}${dice(r, true)}`;
      caja(px, y, cada, 125, 14, '#1D1D20');
      cosa(j, r.e, px, y, cada, 74, [14, 14, 0, 0], 30);
      nivel(m.yo.get(r.e), px + 10, y + 85, 28);
      if (j && n) texto(n, px + 47, y + (abajo ? 97 : 104), { t: 14, max: cada - 57 });
      if (abajo) texto(abajo, px + 47, y + (j && n ? 113 : 104), { peso: 500, t: 12, tinta: SUAVE, max: cada - 57 });
    });
    if (otras.length) y += 135;
    if (pegan.length) {
      const e = pegan[0], a = M + texto('Se pegan por', M, y + 20, { peso: 600, t: 16, tinta: SUAVE }) + 10;
      cosa(fotos[raras.length], e, a, y, 42, 30, 6, 18);
      if (datos.nombreEl(m.el.get(e))) texto(datos.nombreEl(m.el.get(e)), a + 52, y + 20, { peso: 800, t: 16, max: AN - M - 80 - a - 52 });
      nivel(m.yo.get(e), AN - M - 70, y, 30); nivel(m.suyo.get(e), AN - M - 30, y, 30);
    }
  } else {
    const alto = Math.min(120, (AL - M - y - (pegan.length - 1) * 10) / pegan.length);
    pegan.forEach((e, k) => {
      caja(M, y, w, alto, 14, '#1D1D20'); cosa(fotos[k], e, M + 10, y + 10, 130, alto - 20, 8, 24);
      if (fotos[k]) texto(datos.nombreEl(m.el.get(e)), M + 154, y + alto / 2 + 6, { peso: 800, t: 18, max: w - 154 - 116 });
      nivel(m.yo.get(e), AN - M - 104, y + alto / 2 - 22, 44); nivel(m.suyo.get(e), AN - M - 54, y + alto / 2 - 22, 44); y += alto + 10;
    });
  }
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido crear la imagen.'))), 'image/jpeg', 0.93));
}
