// Ruleta: una lista, el grupo de hoy u opciones rapidas. Gira con desaceleracion y vibra al pasar y al parar.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { aviso, elegir, vibrar } from '../../core/ui.js';
import * as gentes from '../../core/gente.js';
import { miniatura } from '../../core/gente.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, colores, tinta, alAzar, dePersona, botonPublicar, publicar, icono } from './piezas.js';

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

export function montar(raiz, fuenteInicial) {
  let fuente = fuenteInicial ?? 'grupo', fuera = new Set(), giro = 0, girando = false, ganador = null, publicado = false, vivo = true, raf = 0;
  let $lienzo = null;

  // Opciones de la fuente elegida, sin las que se han quitado.
  function todas() {
    if (fuente === 'grupo') return datos.presentes().map(dePersona);
    if (fuente === 'rapida') return [...new Set(rapidas.split('\n').map((t) => t.trim()).filter(Boolean))].slice(0, 60).map((t) => ({ id: t, texto: t }));
    const l = datos.una(fuente);
    return l ? l.opciones.map((o, i) => ({ id: String(i), texto: o.texto, color: o.color, imagen: o.imagen_url ? miniatura(o.imagen_url, 240) : null })) : [];
  }
  const enJuego = () => todas().filter((o) => !fuera.has(o.id));
  const nombreFuente = () => fuente === 'grupo' ? 'El grupo de hoy' : fuente === 'rapida' ? 'Opciones rápidas' : datos.una(fuente)?.nombre ?? 'Lista';

  function dibujar() {
    if (!vivo) return;
    const ops = enJuego(), quitados = todas().filter((o) => fuera.has(o.id));
    const g = ganador && ops.find((o) => o.id === ganador.id);
    pintar(raiz, html`<div class="pagina az az-ruleta">${cabecera('Ruleta')}
      <button class="panel fila az-fuente" data-fuente ${girando ? 'disabled' : ''}><span class="az-ico">${comun(fuente === 'grupo' ? 'grupo' : fuente === 'rapida' ? 'editar' : 'archivo', 18)}</span>
        <span class="crece"><b>${nombreFuente()}</b><small>${ops.length === 1 ? '1 opción' : `${ops.length} opciones`} · Toca para cambiar</small></span>${comun('adelante', 18)}</button>
      ${fuente === 'rapida' && html`<label class="campo"><span>Una opción por línea</span><textarea data-rapidas rows="4" placeholder="Pizza&#10;Sushi&#10;Hamburguesa" ${girando ? 'disabled' : ''}>${rapidas}</textarea><small>No se guardan como lista.</small></label>`}
      ${fuente === 'grupo' && html`<a class="boton fantasma az-mini" href="#/azar/hoy">${comun('persona', 16)}Cambiar quién está hoy</a>`}
      <div class="az-rueda"><span class="az-aguja" aria-hidden="true"></span><canvas aria-label="Ruleta con ${ops.length} opciones" role="img"></canvas>
        <button class="az-centro" data-girar ${girando || ops.length < 2 ? 'disabled' : ''} aria-label="Girar">${icono('ruleta', 22)}</button></div>
      <div class="az-resultado" aria-live="polite">${g && !girando ? html`<span class="etiqueta">Ha salido</span><b>${g.texto}</b>` : html`<span class="suave">${ops.length < 2 ? 'Hacen falta al menos dos opciones.' : girando ? 'Girando…' : 'Toca la rueda o el botón para girar.'}</span>`}</div>
      ${g && !girando ? html`<div class="az-acciones"><button class="boton principal" data-quitar>${comun('cerrar', 16)}Quitar «${g.texto}» y girar</button>
          <button class="boton secundario" data-girar ${ops.length < 2 ? 'disabled' : ''}>Volver a girar</button>${botonPublicar(publicado)}</div>`
        : html`<button class="boton principal" data-girar ${girando || ops.length < 2 ? 'disabled' : ''}>Girar</button>`}
      ${quitados.length > 0 && html`<div class="panel az-fuera"><span class="crece"><small class="etiqueta">Fuera</small><span>${quitados.map((o) => o.texto).join(', ')}</span></span>
        <button class="boton fantasma az-mini" data-reponer ${girando ? 'disabled' : ''}>${comun('reiniciar', 16)}Volver a ponerlos</button></div>`}</div>`);
    $lienzo = raiz.querySelector('canvas');
    pintarRueda();
  }

  function pintarRueda() {
    if (!$lienzo) return;
    const ops = enJuego(), lado = $lienzo.clientWidth || 300, dpr = Math.min(devicePixelRatio || 1, 3);
    if ($lienzo.width !== Math.round(lado * dpr)) { $lienzo.width = $lienzo.height = Math.round(lado * dpr); }
    const cx = $lienzo.getContext('2d'), R = lado / 2;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, lado, lado);
    if (!ops.length) { cx.fillStyle = '#ECECEA'; cx.beginPath(); cx.arc(R, R, R - 2, 0, TAU); cx.fill(); return; }
    const s = TAU / ops.length, c = colores(ops), conFoto = ops.length <= 16;
    const fuenteTexto = Math.max(11, Math.min(17, 260 / ops.length + 6));
    ops.forEach((o, i) => {
      const a0 = giro + i * s - Math.PI / 2, a1 = a0 + s, medio = a0 + s / 2;
      cx.beginPath(); cx.moveTo(R, R); cx.arc(R, R, R - 2, a0, a1); cx.closePath();
      cx.fillStyle = c[i]; cx.fill();
      cx.strokeStyle = 'rgba(255,255,255,.9)'; cx.lineWidth = ops.length > 30 ? 1 : 2; cx.stroke();
      const img = conFoto && o.imagen ? imagen(o.imagen, pintarRueda) : null;
      const rf = Math.min(R * 0.16, Math.sin(s / 2) * R * 0.7);
      cx.save(); cx.translate(R, R); cx.rotate(medio);
      if (img && rf > 10) {
        const x = R - rf - 10;
        cx.save(); cx.beginPath(); cx.arc(x, 0, rf, 0, TAU); cx.closePath(); cx.clip();
        cx.translate(x, 0); cx.rotate(Math.PI / 2); // la parte de arriba de la foto mira hacia fuera
        const k = Math.max(2 * rf / img.width, 2 * rf / img.height);
        cx.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k);
        cx.restore();
        cx.beginPath(); cx.arc(x, 0, rf, 0, TAU); cx.strokeStyle = 'rgba(255,255,255,.95)'; cx.lineWidth = 2; cx.stroke();
      }
      cx.fillStyle = tinta(c[i]); cx.font = `500 ${fuenteTexto}px Arimo, Arial, sans-serif`;
      cx.textAlign = 'right'; cx.textBaseline = 'middle';
      const fin = img && rf > 10 ? R - 2 * rf - 18 : R - 14, ancho = fin - R * 0.2;
      let t = o.texto;
      while (t.length > 1 && cx.measureText(t).width > ancho) t = t.slice(0, -1);
      if (t !== o.texto) t = t.slice(0, -1) + '…';
      if (Math.sin(s / 2) * fin * 2 > fuenteTexto * 0.8) {
        // En la mitad izquierda se gira el texto para que no quede del reves.
        const m = ((medio % TAU) + TAU) % TAU;
        if (m > Math.PI / 2 && m < Math.PI * 1.5) { cx.rotate(Math.PI); cx.textAlign = 'left'; cx.fillText(t, -fin, 0); }
        else cx.fillText(t, fin, 0);
      }
      cx.restore();
    });
    cx.beginPath(); cx.arc(R, R, R - 1.5, 0, TAU); cx.strokeStyle = 'rgba(0,0,0,.08)'; cx.lineWidth = 3; cx.stroke();
  }

  function girar() {
    const ops = enJuego();
    if (girando || ops.length < 2) return;
    const i = alAzar(ops.length), s = TAU / ops.length, u = 0.15 + Math.random() * 0.7;
    // La aguja esta arriba: el sector i queda debajo cuando -giro (mod TAU) cae dentro de el.
    const destino = -(i + u) * s, base = giro;
    const delta = ((destino - base) % TAU + TAU) % TAU + TAU * (quieto.matches ? 1 : 5 + alAzar(3));
    const dura = quieto.matches ? 1200 : 4800 + Math.random() * 1400, t0 = performance.now();
    girando = true; ganador = ops[i]; publicado = false;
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
      giro %= TAU; girando = false;
      vibrar(60);
      dibujar();
    };
    raf = requestAnimationFrame(paso);
  }

  async function cambiarFuente() {
    const ls = datos.todas() ?? [];
    const r = await elegir({ titulo: 'Qué sortear', opciones: [
      { id: 'grupo', nombre: 'El grupo de hoy', icono: comun('grupo', 18) },
      ...ls.map((l) => ({ id: l.id, nombre: l.nombre, icono: comun('archivo', 18) })),
      { id: 'rapida', nombre: 'Escribir opciones rápidas', icono: comun('editar', 18) }] });
    if (!r || r === fuente) return;
    fuente = r; fuera = new Set(); ganador = null;
    history.replaceState(null, '', r === 'grupo' || r === 'rapida' ? '#/azar/ruleta' : `#/azar/ruleta/${r}`);
    dibujar();
  }

  const textoPublicar = () => `ha girado la ruleta (${nombreFuente()}) y ha salido ${ganador.texto}`;
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/azar');
    if (girando) return;
    if (t('[data-fuente]')) return cambiarFuente();
    if (t('[data-girar]')) return girar();
    if (t('[data-quitar]') && ganador) { fuera.add(ganador.id); ganador = null; dibujar(); return setTimeout(girar, 250); }
    if (t('[data-reponer]')) { fuera = new Set(); ganador = null; return dibujar(); }
    if (t('[data-publicar]') && ganador) publicado = await publicar(t('[data-publicar]'), 'ruleta', textoPublicar()) || publicado;
  };
  const escribir = (e) => {
    if (!e.target.matches('[data-rapidas]')) return;
    rapidas = e.target.value; ganador = null; fuera = new Set();
    pintarRueda();
    const n = enJuego().length;
    raiz.querySelectorAll('[data-girar]').forEach((b) => { b.disabled = n < 2; });
    raiz.querySelector('.az-fuente small').textContent = `${n === 1 ? '1 opción' : `${n} opciones`} · Toca para cambiar`;
  };
  // Tocar la rueda tambien la gira.
  const tocarRueda = (e) => { if (e.target.matches('.az-rueda canvas')) girar(); };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('click', tocarRueda);
  raiz.addEventListener('input', escribir);
  const ajustar = () => pintarRueda();
  addEventListener('resize', ajustar);
  dibujar();
  datos.cargarCache().then(() => !girando && dibujar());
  datos.refrescar().then(() => !girando && dibujar()).catch(() => {});
  const q = [datos.alCambiar(() => !girando && pintarRueda()), gentes.alCambiar(() => !girando && dibujar())];
  return () => {
    vivo = false; cancelAnimationFrame(raf);
    raiz.removeEventListener('click', pulsar); raiz.removeEventListener('click', tocarRueda); raiz.removeEventListener('input', escribir);
    removeEventListener('resize', ajustar); q.forEach((f) => f());
  };
}
