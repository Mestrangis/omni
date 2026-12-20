// Ruleta: una lista, el grupo de hoy u opciones rapidas. Gira con desaceleracion y vibra al pasar y al parar.
import { html, pintar, crudo } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { elegir, vibrar } from '../../core/ui.js';
import * as gentes from '../../core/gente.js';
import { miniatura, gente, iniciales, persona } from '../../core/gente.js';
import { volver } from '../../app.js';
import { selector } from '../../core/selector.js';
import { pc } from '../../core/pc.js';
import * as datos from './datos.js';
import { caraDe, cabecera, colores, tinta, alAzar, dePersona, sinRepetir, cara, icono, ajustar, ajustarSiempre } from './piezas.js';

const DSP = "'Big Shoulders Display', 'Arial Narrow', sans-serif";
const AGUJA = crudo('<svg class="az-aguja" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 44 3 10a14 14 0 1 1 28 0z" fill="#F3EBDD"/><circle cx="17" cy="10" r="4" fill="#C9A55C"/></svg>');

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
const imagenes = new Map(); // url -> Image cargada (o null si falla)
function imagen(url, listo) {
  if (imagenes.has(url)) return imagenes.get(url);
  imagenes.set(url, null);
  const i = new Image();
  i.crossOrigin = 'anonymous';
  i.onload = () => { imagenes.set(url, i); listo(); };
  i.src = url;
  return null;
}

let rapidas = ''; // se recuerdan mientras la app este abierta
// Aspecto de la rueda (Colores o Fotos), recordado en este movil.
const leerAspecto = () => { try { return localStorage.getItem('azar-ruleta-aspecto') === 'fotos' ? 'fotos' : 'colores'; } catch { return 'colores'; } };

export function montar(raiz, fuenteInicial) {
  let fuente = fuenteInicial ?? 'grupo', fuera = new Set(), giro = 0, girando = false, ganador = null, vivo = true, raf = 0, tiradas = 0, hoja = false;
  const medida = new ResizeObserver(() => vivo && pintarRueda());
  let $lienzo = null, aspecto = leerAspecto(), presentes = new Set();
  const quien = selector({ personas: () => gente().filter((p) => p.activo).map((p) => p.id), si: () => presentes, fila: true, cara: (u) => caraDe(u, 40),
    cambia: () => { datos.ponerPresentes(presentes); fuera = new Set(); ganador = null; dibujar(); } });
  // Fotos solo cuando se sortean personas (o una lista con imagenes); con opciones de texto, solo Colores.
  const conFotos = () => fuente === 'grupo' || (fuente !== 'rapida' && todas().some((o) => o.imagen));
  const enFotos = () => aspecto === 'fotos' && conFotos();

  // En el PC la rueda es grande: con la miniatura del movil las fotos se verian borrosas.
  const foto = (url) => miniatura(url, pc.matches ? 800 : 240);

  // Opciones de la fuente elegida, sin las que se han quitado.
  function todas() {
    if (fuente === 'grupo') return sinRepetir(datos.presentes().map((id) => ({ ...dePersona(id), imagen: foto(persona(id)?.foto_url) ?? null })));
    if (fuente === 'rapida') return [...new Set(rapidas.split('\n').map((t) => t.trim()).filter(Boolean))].slice(0, 60).map((t) => ({ id: t, texto: t }));
    const l = datos.una(fuente);
    return l ? l.opciones.map((o, i) => ({ id: String(i), texto: o.texto, color: o.color, imagen: o.imagen_url ? foto(o.imagen_url) : null })) : [];
  }
  const enJuego = () => todas().filter((o) => !fuera.has(o.id));
  const nombreFuente = () => fuente === 'grupo' ? 'El grupo' : fuente === 'rapida' ? 'Opciones rápidas' : datos.una(fuente)?.nombre ?? 'Lista';

  function dibujar() {
    if (!vivo) return;
    const ops = enJuego(), quitados = todas().filter((o) => fuera.has(o.id));
    const g = ganador && ops.find((o) => o.id === ganador.id);
    const activos = gente().filter((p) => p.activo), hoy = presentes = new Set(datos.presentes());
    const editar = fuente === 'grupo' ? null : fuente === 'rapida' ? null : `#/azar/listas/${fuente}`;
    const mandos = html`<button class="az-tarjeta az-fuente" data-fuente ${girando ? 'disabled' : ''}>
        <span class="az-pila">${ops.slice(0, 3).map((o, i) => cara({ ...o, color: o.color ?? colores(ops)[i] }, 26, { foto: !!(o.persona || o.imagen) }))}</span>
        <span class="crece"><b>${nombreFuente()}${fuente === 'grupo' && html`<span class="az-insignia">Auto</span>`}</b>
          <small>${fuente === 'grupo' ? `Hoy estáis ${hoy.size} de ${activos.length}` : ops.length === 1 ? '1 opción' : `${ops.length} opciones`} · toca para cambiar de lista</small></span>
        <span class="az-flecha" style="transform:rotate(90deg);display:flex">${icono('sigue', 14)}</span></button>
      ${fuente === 'grupo' && html`<div ${girando ? html`inert` : ''}>${quien.pintar()}</div>`}
      ${fuente === 'rapida' && html`<textarea class="az-rapidas" data-rapidas rows="4" placeholder="Una opción por línea" aria-label="Opciones, una por línea" ${girando ? 'disabled' : ''}>${rapidas}</textarea><p class="az-texto">No se guardan como lista.</p>`}
      ${conFotos() && html`<div class="az-aspecto"><span class="az-etq">Aspecto</span><div class="az-seg" role="group" aria-label="Aspecto de la ruleta">
        <button type="button" data-aspecto="colores" aria-pressed="${String(!enFotos())}" ${girando ? 'disabled' : ''}>Colores</button>
        <button type="button" data-aspecto="fotos" aria-pressed="${String(enFotos())}" ${girando ? 'disabled' : ''}>Fotos</button></div></div>`}`;
    const rueda = html`<div class="az-rueda">${AGUJA}<canvas aria-label="Ruleta con ${ops.length} opciones" role="img"></canvas>
        <button class="az-centro" data-girar ${girando || ops.length < 2 ? 'disabled' : ''} aria-label="Girar la ruleta">Girar</button></div>`;
    const pie = html`${ops.length < 2 && html`<p class="az-texto" style="text-align:center">Hacen falta al menos dos opciones.</p>`}
      ${quitados.length > 0 && html`<div class="az-tarjeta az-quitados"><span>Fuera: ${quitados.map((o) => o.texto).join(', ')}</span><button data-reponer ${girando ? 'disabled' : ''}>Volver a ponerlos</button></div>`}
      <div class="az-pie"><button class="az-btn oro" data-girar ${girando || ops.length < 2 ? 'disabled' : ''}><span>${girando ? 'Girando…' : 'Girar'}</span></button></div>`;
    pintar(raiz, html`<div class="pagina az az-ruleta">${cabecera('Ruleta', editar && html`<a class="az-cuadro" href="${editar}" aria-label="Editar lista">${icono('lapiz', 18)}</a>`)}
      ${pc.matches ? html`<div class="az-cols"><div class="az-juega">${rueda}</div><aside class="az-mandos">${mandos}${pie}</aside></div>` : html`${mandos}${rueda}${pie}`}
      ${g && hoja && !girando ? resultado(g, ops) : ''}</div>`);
    $lienzo = raiz.querySelector('canvas');
    medida.disconnect(); medida.observe($lienzo);
    pintarRueda();
    ajustar(raiz);
  }

  // La hoja del resultado, del color del ganador.
  function resultado(g, ops) {
    const c = g.color ?? colores(ops)[ops.indexOf(g)], i = tinta(c);
    return html`<div class="az-velo" data-cerrar></div>
      <section class="az-hoja" role="dialog" aria-label="Resultado" style="--c:${c};--i:${i}">
        <div class="az-marca" aria-hidden="true">${iniciales(g.texto)}</div>
        <div class="az-gana">${cara({ ...g, color: c }, 104, { p: 4, anillo: i })}
          <div><span class="az-etq">${fuente === 'grupo' ? 'Le toca a' : 'Ha salido'}</span><span class="az-nombre" data-ajusta="30">${g.texto}</span>
            <small>Tirada ${tiradas} · 1 de ${ops.length}</small></div></div>
        ${ops.length > 2 && html`<button class="az-btn tinta" data-quitar><span data-ajusta="13">Quitar a ${g.texto} y volver a girar</span></button>`}
        <button class="az-btn suelto" data-otra><span>Otra vez</span></button>
      </section>`;
  }

  function pintarRueda() {
    if (!$lienzo) return;
    const lado = $lienzo.getBoundingClientRect().width;
    if (!lado) return; // aun sin sitio: ya avisara "medida"
    // Cuadrado exacto y a la resolucion de la pantalla. Se miran los dos lados: un lienzo nuevo mide 300 x 150, y con
    // una rueda de 300 px justos parecia ya ajustado y se quedaba aplastado.
    const ops = enJuego(), px = Math.round(lado * Math.min(devicePixelRatio || 1, 3));
    if ($lienzo.width !== px || $lienzo.height !== px) $lienzo.width = $lienzo.height = px;
    const cx = $lienzo.getContext('2d'), R = lado / 2;
    cx.setTransform(px / lado, 0, 0, px / lado, 0, 0);
    cx.clearRect(0, 0, lado, lado);
    if (!ops.length) { cx.fillStyle = '#13372F'; cx.beginPath(); cx.arc(R, R, R, 0, TAU); cx.fill(); return; }
    const n = ops.length, s = TAU / n, c = colores(ops), k = R / 100;
    // Hasta 10: foto y nombre. De 11 a 18: foto o color con inicial. Mas de 18: solo color.
    const nivel = n <= 10 ? 2 : n <= 18 ? 1 : 0;
    if (enFotos()) pintarFotos(cx, ops, R, k, s, c);
    else ops.forEach((o, i) => {
      const a0 = giro + i * s - Math.PI / 2, a1 = a0 + s, medio = a0 + s / 2;
      cx.beginPath(); cx.moveTo(R, R); cx.arc(R, R, R, a0, a1); cx.closePath();
      cx.fillStyle = c[i]; cx.fill();
      cx.save(); cx.translate(R, R); cx.rotate(medio);
      const tinta1 = tinta(c[i]);
      // Foto (o iniciales) cerca del borde, girada con su sector.
      const rf = Math.min(17 * k * (nivel === 2 ? 1 : 0.9), Math.sin(s / 2) * 84 * k * 0.92);
      const conCara = nivel > 0 && rf > 7 && (o.imagen || o.persona || nivel === 1);
      if (conCara) {
        const x = 84 * k;
        cx.beginPath(); cx.arc(x, 0, rf, 0, TAU); cx.fillStyle = c[i]; cx.fill();
        cx.beginPath(); cx.arc(x, 0, rf - 2, 0, TAU); cx.fillStyle = '#0A211C'; cx.fill();
        const ri = rf - 4, img = o.imagen ? imagen(o.imagen, pintarRueda) : null;
        cx.save(); cx.beginPath(); cx.arc(x, 0, ri, 0, TAU); cx.closePath(); cx.clip();
        cx.translate(x, 0); cx.rotate(Math.PI / 2); // la parte de arriba mira hacia fuera
        if (img) {
          const e = Math.max(2 * ri / img.width, 2 * ri / img.height);
          cx.drawImage(img, -img.width * e / 2, -img.height * e / 2, img.width * e, img.height * e);
        } else {
          cx.fillStyle = c[i]; cx.fillRect(-ri, -ri, 2 * ri, 2 * ri);
          cx.fillStyle = tinta1; cx.font = `800 ${Math.round(ri * 0.95)}px ${DSP}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
          cx.fillText(iniciales(o.texto), 0, ri * 0.06);
        }
        cx.restore();
      }
      // Nombre en rotulo: tangente a 60 % del radio si cabe; si no, a lo largo del radio.
      if (nivel === 2) {
        cx.fillStyle = tinta1; cx.textBaseline = 'middle';
        const texto = o.texto.toLocaleUpperCase('es');
        let f = 13 * k;
        cx.font = `800 ${f}px ${DSP}`;
        const cuerda = 2 * 60 * k * Math.sin(s / 2) * 0.86, mide = (t) => cx.measureText(t).width;
        if (n <= 8) {
          // Si no cabe en una linea, en dos, por el espacio que menos las desiguale.
          const cortes = [...texto.matchAll(/ /g)].map((m) => [texto.slice(0, m.index), texto.slice(m.index + 1)]).sort((a, b) => Math.max(...a.map(mide)) - Math.max(...b.map(mide)));
          let l = mide(texto) * (9.5 / 13) > cuerda && cortes.length ? cortes[0] : [texto];
          while (l.some((t) => mide(t) > cuerda) && f > 8 * k) { f *= 0.93; cx.font = `800 ${f}px ${DSP}`; }
          l = l.map((t) => { if (mide(t) <= cuerda) return t; while (t.length > 1 && mide(t + '…') > cuerda) t = t.slice(0, -1); return t + '…'; });
          cx.save(); cx.translate(60 * k, 0); cx.rotate(Math.PI / 2); cx.textAlign = 'center'; l.forEach((t, j) => cx.fillText(t, 0, j * f)); cx.restore();
        } else if (Math.sin(s / 2) * 70 * k * 2 > f * 0.8) {
          const fin = conCara ? (84 * k - rf - 5 * k) : 94 * k, ancho = fin - 31 * k;
          let t = texto;
          while (t.length > 1 && cx.measureText(t).width > ancho) t = t.slice(0, -1);
          if (t !== texto) t = t.slice(0, -1) + '…';
          const m = ((medio % TAU) + TAU) % TAU;
          if (m > Math.PI / 2 && m < Math.PI * 1.5) { cx.rotate(Math.PI); cx.textAlign = 'left'; cx.fillText(t, -fin, 0); }
          else { cx.textAlign = 'right'; cx.fillText(t, fin, 0); }
        }
      }
      cx.restore();
    });
    pintarBorde(cx, n, R, k, s);
  }

  // Modo Fotos: cada sector relleno con la foto recortada a su forma y el nombre en un rotulo junto al borde.
  // Quien no tiene foto lleva su color.
  function pintarFotos(cx, ops, R, k, s, c) {
    const n = ops.length;
    ops.forEach((o, i) => {
      const a0 = giro + i * s - Math.PI / 2, medio = a0 + s / 2;
      cx.save();
      cx.beginPath(); cx.moveTo(R, R); cx.arc(R, R, R, a0, a0 + s); cx.closePath(); cx.clip();
      cx.fillStyle = c[i]; cx.fillRect(0, 0, 2 * R, 2 * R);
      cx.translate(R, R); cx.rotate(medio);
      const img = o.imagen ? imagen(o.imagen, pintarRueda) : null;
      if (img) {
        // La foto mira hacia fuera y va lo justa para cubrir lo que se ve del sector (el centro lo tapa el boton), con
        // la cara donde el sector es ancho.
        const centro = n === 1 ? 0 : n <= 3 ? R * 0.52 : R * 0.6, lado = n <= 2 ? 2 * R : Math.max(R * 0.82, 2 * R * Math.sin(s / 2) * 1.02);
        const e = Math.max(lado / img.width, lado / img.height);
        cx.save(); cx.translate(centro, 0); cx.rotate(Math.PI / 2);
        cx.drawImage(img, -img.width * e / 2, -img.height * e / 2, img.width * e, img.height * e);
        cx.restore();
      }
      const velo = cx.createLinearGradient(R, 0, 0, 0);
      velo.addColorStop(0.3, 'rgba(0,0,0,0)'); velo.addColorStop(1, 'rgba(0,0,0,.25)');
      cx.fillStyle = velo; cx.fillRect(0, -R, R, 2 * R);
      cx.restore();
    });
    // Rotulos encima de todas las fotos.
    if (n > 14) return;
    ops.forEach((o, i) => {
      const medio = giro + i * s - Math.PI / 2 + s / 2;
      let f = 13 * k, texto = o.texto.toLocaleUpperCase('es');
      cx.font = `800 ${f}px ${DSP}`;
      const alto = f + 6 * k, y = R - 6 * k - alto / 2, cuerda = Math.min(2 * (y - alto / 2) * Math.tan(s / 2), 1.5 * R) * 0.9 - 14 * k;
      while (cx.measureText(texto).width > cuerda && f > 9 * k) { f *= 0.93; cx.font = `800 ${f}px ${DSP}`; }
      while (texto.length > 2 && cx.measureText(texto).width > cuerda) texto = texto.slice(0, -2) + '…';
      const w = cx.measureText(texto).width + 14 * k, h = f + 6 * k;
      cx.save(); cx.translate(R, R); cx.rotate(medio); cx.translate(y, 0); cx.rotate(Math.PI / 2);
      cx.fillStyle = 'rgba(10,33,28,.78)';
      cx.beginPath(); cx.roundRect(-w / 2, -h / 2, w, h, 4 * k); cx.fill();
      cx.fillStyle = c[i]; cx.fillRect(-w / 2 + 1, h / 2 - 2 * k, w - 2, 2 * k);
      cx.fillStyle = '#F3EBDD'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillText(texto, 0, k * 0.5);
      cx.restore();
    });
  }

  function pintarBorde(cx, n, R, k, s) {
    // Lineas de tapete entre sectores, sombra del borde y clavijas de laton.
    cx.strokeStyle = '#0A211C'; cx.lineWidth = n > 30 ? 0.8 : (enFotos() ? 2.4 : 1.6) * k;
    for (let i = 0; i < n; i++) { const a = giro + i * s - Math.PI / 2; cx.beginPath(); cx.moveTo(R, R); cx.lineTo(R + R * Math.cos(a), R + R * Math.sin(a)); cx.stroke(); }
    const sombra = cx.createRadialGradient(R, R, R * 0.75, R, R, R);
    sombra.addColorStop(0, 'rgba(0,0,0,0)'); sombra.addColorStop(1, 'rgba(0,0,0,.22)');
    cx.fillStyle = sombra; cx.beginPath(); cx.arc(R, R, R, 0, TAU); cx.fill();
    if (n <= 60) for (let i = 0; i < n; i++) {
      const a = giro + i * s - Math.PI / 2;
      cx.beginPath(); cx.arc(R + 96 * k * Math.cos(a), R + 96 * k * Math.sin(a), 2.2 * k, 0, TAU);
      cx.fillStyle = '#E8CF94'; cx.fill(); cx.lineWidth = 0.6 * k; cx.strokeStyle = '#8F7136'; cx.stroke();
    }
  }

  function girar() {
    const ops = enJuego();
    if (girando || ops.length < 2) return;
    const i = alAzar(ops.length), s = TAU / ops.length, u = 0.15 + Math.random() * 0.7;
    // La aguja esta arriba: el sector i queda debajo cuando -giro (mod TAU) cae dentro de el.
    const destino = -(i + u) * s, base = giro;
    const delta = ((destino - base) % TAU + TAU) % TAU + TAU * (quieto.matches ? 1 : 5 + alAzar(3));
    const dura = quieto.matches ? 1200 : 4800 + Math.random() * 1400, t0 = performance.now();
    girando = true; ganador = ops[i]; hoja = false; tiradas += 1;
    dibujar();
    let ultimo = Math.floor(((-giro % TAU) + TAU) % TAU / s);
    const $aguja = raiz.querySelector('.az-aguja');
    const paso = (ahora) => {
      if (!vivo) return;
      const t = Math.min(1, (ahora - t0) / dura), e = 1 - Math.pow(1 - t, 4);
      giro = base + delta * e;
      pintarRueda();
      const sector = Math.floor(((-giro % TAU) + TAU) % TAU / s);
      if (sector !== ultimo) {
        ultimo = sector;
        if (t < 0.97) vibrar(4);
        $aguja?.classList.remove('toca'); void $aguja?.offsetWidth; $aguja?.classList.add('toca');
      }
      if (t < 1) { raf = requestAnimationFrame(paso); return; }
      giro %= TAU; girando = false; hoja = true;
      vibrar(60);
      dibujar();
    };
    raf = requestAnimationFrame(paso);
  }

  async function cambiarFuente() {
    const ls = datos.todas() ?? [];
    const r = await elegir({ titulo: 'Qué sortear', opciones: [
      { id: 'grupo', nombre: 'El grupo (los de hoy)', icono: comun('grupo', 18) },
      ...ls.map((l) => ({ id: l.id, nombre: l.nombre, icono: comun('archivo', 18) })),
      { id: 'rapida', nombre: 'Escribir opciones rápidas', icono: comun('editar', 18) }] });
    if (!r || r === fuente) return;
    fuente = r; fuera = new Set(); ganador = null;
    history.replaceState(null, '', r === 'grupo' || r === 'rapida' ? '#/azar/ruleta' : `#/azar/ruleta/${r}`);
    dibujar();
  }

  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/azar');
    if (girando) return;
    if (t('[data-fuente]')) return cambiarFuente();
    if (t('[data-girar]')) return girar();
    if (t('[data-cerrar]')) { hoja = false; return dibujar(); }
    if (t('[data-otra]')) { hoja = false; dibujar(); return setTimeout(girar, 200); }
    if (t('[data-aspecto]')) {
      aspecto = t('[data-aspecto]').dataset.aspecto;
      try { localStorage.setItem('azar-ruleta-aspecto', aspecto); } catch { /* sin espacio */ }
      return dibujar();
    }
    if (quien.pulsar(e)) return;
    if (t('[data-quitar]') && ganador) { fuera.add(ganador.id); ganador = null; hoja = false; dibujar(); return setTimeout(girar, 250); }
    if (t('[data-reponer]')) { fuera = new Set(); ganador = null; return dibujar(); }
  };
  const escribir = (e) => {
    if (!e.target.matches('[data-rapidas]')) return;
    rapidas = e.target.value; ganador = null; fuera = new Set();
    pintarRueda();
    const n = enJuego().length;
    raiz.querySelectorAll('[data-girar]').forEach((b) => { b.disabled = n < 2; });
    raiz.querySelector('.az-fuente small').textContent = `${n === 1 ? '1 opción' : `${n} opciones`} · toca para cambiar de lista`;
  };
  // Tocar la rueda tambien la gira.
  const tocarRueda = (e) => { if (e.target.matches('.az-rueda canvas')) girar(); };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('click', tocarRueda);
  raiz.addEventListener('input', escribir);
  const repintar = () => pintarRueda();
  addEventListener('resize', repintar); // tambien al cambiar el zoom o de pantalla
  pc.addEventListener('change', dibujar);
  dibujar();
  const finAjuste = ajustarSiempre(raiz);
  // El rotulo de la rueda usa la fuente display: se repinta cuando llega.
  document.fonts?.load(`800 20px ${DSP}`).then(() => vivo && !girando && pintarRueda()).catch(() => {});
  datos.cargarCache().then(() => !girando && dibujar());
  datos.refrescar().then(() => !girando && dibujar()).catch(() => {});
  const q = [datos.alCambiar(() => !girando && pintarRueda()), gentes.alCambiar(() => !girando && dibujar())];
  return () => {
    vivo = false; cancelAnimationFrame(raf);
    raiz.removeEventListener('click', pulsar); raiz.removeEventListener('click', tocarRueda); raiz.removeEventListener('input', escribir);
    removeEventListener('resize', repintar); pc.removeEventListener('change', dibujar); medida.disconnect(); finAjuste(); q.forEach((f) => f());
  };
}
