// Anadir elementos a una plantilla que ya existe, sin pasar por Editar: foto (elegida, hecha, pegada o arrastrada), recorte
// y nombre si se quiere. Salen "sin colocar" en la version de todos.
import { html, pintar } from '../../core/html.js';
import { abrirCapa, aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { subir, encuadrar, pedirImagen, hayCamara } from '../../core/imagenes.js';
import * as P from '../../core/pegar.js';
import * as datos from './datos.js';
import { preparar, recortar, MAX_NOMBRE } from './rapido-datos.js';
import { icono, hoja } from './piezas.js';

let abierta = false;
export async function abrir(id) {
  if (abierta) return;
  abierta = true;
  // Desde la lista puede que la plantilla aun no este cargada: hace falta para saber cuantos caben.
  try { if (!datos.detalle(id)) await datos.refrescarDetalle(id); } catch (e) { abierta = false; return aviso(mensaje(e)); }
  const d = datos.detalle(id);
  if (!d || !datos.puedeAnadir(d)) { abierta = false; return aviso('Aquí ya no se pueden añadir elementos.'); }
  const conRaton = matchMedia('(pointer: fine)').matches;
  let lista = [], enviando = false, vivo = true, serie = 0;
  const el = hoja('Añadir elemento', html`<h2>Añadir elemento</h2><p class="tl-dato">A «${d.titulo}». A todos les saldrá sin colocar en su versión.</p>
    <div class="tl-a-entrar"><div class="tl-a-botones"><button type="button" class="tl-btn" data-elegir>${icono('imagen', 18)}Elegir fotos</button>${hayCamara && html`<button type="button" class="tl-btn claro" data-camara>${icono('camara', 18)}Hacer foto</button>`}<button type="button" class="tl-btn claro" data-pegar>Pegar</button></div>
      ${conRaton && html`<small>O arrástralas hasta aquí, o copia una imagen y pulsa Ctrl+V.</small>`}</div>
    <div class="tl-a-lista" hidden></div><p class="tl-error" role="alert" hidden></p>
    <button type="button" class="tl-btn" data-listo hidden>Añadir</button>
    <a class="tl-a-mas" href="#/tierlists/${id}/anadir">Modo rápido y usuarios de la app</a>
    <input type="file" accept="image/*" multiple hidden>`);
  const $ = (q) => el.querySelector(q), $lista = $('.tl-a-lista'), $listo = $('[data-listo]'), $error = $('.tl-error'), archivos = $('input[type=file]');
  const rotulo = () => { $listo.textContent = lista.length > 1 ? `Añadir ${lista.length}` : 'Añadir'; };
  const fila = (x) => $lista.querySelector(`[data-x="${x.n}"]`);
  function verFoto(x) {
    const b = fila(x)?.querySelector('[data-recortar]');
    if (!b || !x.mini) return;
    if (x.vista) URL.revokeObjectURL(x.vista);
    x.vista = URL.createObjectURL(x.mini);
    pintar(b, html`<img src="${x.vista}" alt=""><span>Recortar</span>`);
    b.disabled = false;
  }
  // Las filas se ponen y se quitan sueltas, para no perder lo que se este escribiendo.
  function estado() { $lista.hidden = $listo.hidden = !lista.length; $listo.disabled = enviando || lista.some((x) => !x.blob); if (!enviando) rotulo(); }
  function quitar(x) { if (x.vista) URL.revokeObjectURL(x.vista); fila(x)?.remove(); lista = lista.filter((y) => y !== x); estado(); }
  function meter(traer) {
    if (enviando) return;
    if ((datos.detalle(id) ?? d).elementos.length + lista.length >= datos.MAX_ELEMENTOS) return aviso(`Como mucho, ${datos.MAX_ELEMENTOS} elementos.`);
    const x = { n: ++serie, clave: datos.clave(), blob: null };
    lista.push(x);
    $lista.insertAdjacentHTML('beforeend', String(html`<div class="tl-a-uno" data-x="${x.n}"><button type="button" data-recortar disabled aria-label="Recortar la foto"></button>
      <input maxlength="${MAX_NOMBRE}" placeholder="Nombre (opcional)" aria-label="Nombre, opcional" autocomplete="off" enterkeyhint="done"><button type="button" class="tl-x" data-quitar aria-label="Quitar">${icono('equis', 12)}</button></div>`));
    estado();
    Promise.resolve().then(traer).then((f) => preparar(x, f)).then(() => { if (vivo && lista.includes(x)) { verFoto(x); estado(); } }, (e) => { if (vivo) { quitar(x); aviso(mensaje(e)); } });
  }
  async function recibir(l) {
    const fotos = (await P.conTipo(l)).filter(P.esImagen);
    if (!vivo) return;
    if (!fotos.length) return aviso('Ahí no hay ninguna imagen.');
    fotos.forEach((f) => meter(() => f));
  }
  const recibirLo = (p) => { if (p.archivos.length) recibir(p.archivos); else if (p.url) meter(() => P.bajar(p.url)); else aviso('Ahí no hay ninguna imagen.'); };

  async function enviar() {
    if (enviando || !lista.length || lista.some((x) => !x.blob)) return;
    enviando = true; $error.hidden = true; el.classList.add('enviando'); estado();
    try {
      for (const [i, x] of lista.entries()) {
        $listo.textContent = lista.length > 1 ? `Subiendo ${i + 1} de ${lista.length}\u2026` : 'Subiendo\u2026';
        x.url ??= await subir(x.blob); // si algo falla, las ya subidas no se repiten
      }
      const nuevos = lista.map((x) => ({ clave: x.clave, nombre: fila(x).querySelector('input').value.trim().replace(/\s+/g, ' '), foto_url: x.url, usuario: null }));
      await datos.anadir(id, nuevos);
      aviso(nuevos.length === 1 ? 'Elemento añadido' : `${nuevos.length} elementos añadidos`);
      capa.cerrar();
    } catch (e) { $error.textContent = mensaje(e); $error.hidden = false; } finally { enviando = false; el.classList.remove('enviando'); if (vivo) estado(); }
  }
  el.addEventListener('click', async (e) => {
    const t = (q) => e.target.closest(q), n = t('[data-x]'), x = n && lista.find((y) => String(y.n) === n.dataset.x);
    if (t('.tl-a-mas')) { if (enviando) e.preventDefault(); return; }
    if (enviando) return;
    // Con fotos puestas, tocar fuera no lo tira todo.
    if ((e.target === el && !lista.length) || t('.tl-tirador')) return capa.cerrar();
    if (t('[data-elegir]')) return archivos.click();
    if (t('[data-camara]')) { try { const f = await pedirImagen(true); if (f && vivo) meter(() => f); } catch (z) { aviso(mensaje(z)); } return; }
    if (t('[data-pegar]')) { try { const p = await P.delPortapapeles(); if (vivo) recibirLo(p); } catch (z) { aviso(mensaje(z)); } return; }
    if (t('[data-listo]')) return enviar();
    if (!x) return;
    if (t('[data-quitar]')) return quitar(x);
    if (t('[data-recortar]') && x.grande) {
      let b;
      try { b = await encuadrar(x.grande, 'elemento'); } catch (z) { return aviso(mensaje(z)); }
      if (!b || !vivo || !lista.includes(x)) return;
      await recortar(x, b);
      if (vivo) verFoto(x);
    }
  });
  archivos.addEventListener('change', () => { const l = [...archivos.files]; archivos.value = ''; if (l.length) recibir(l); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.tl-a-uno input')) { e.preventDefault(); e.target.blur(); } });
  const tapado = () => enviando || !!document.querySelector('.editor-foto');
  const pegar = (e) => { const p = !tapado() && P.alPegar(e); if (p) { e.preventDefault(); recibirLo(p); } };
  const encima = (e) => { e.preventDefault(); if (!tapado()) el.classList.add('encima'); }, fuera = (e) => { if (!e.relatedTarget) el.classList.remove('encima'); };
  const soltar = (e) => { e.preventDefault(); el.classList.remove('encima'); if (!tapado()) recibirLo(P.deEvento(e.dataTransfer)); };
  const oyentes = [['paste', pegar], ['dragover', encima], ['dragleave', fuera], ['drop', soltar]];
  for (const [n, f] of oyentes) document.addEventListener(n, f);
  const capa = abrirCapa(el, () => {
    vivo = abierta = false;
    for (const [n, f] of oyentes) document.removeEventListener(n, f);
    lista.forEach((x) => x.vista && URL.revokeObjectURL(x.vista));
  });
  $('[data-elegir]').focus({ preventScroll: true });
}
