// Anadir un gasto o cambiarlo. Todo se calcula en centimos; el reparto definitivo lo hace el servidor.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { nombreDe } from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { reemplazar } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, cara } from './piezas.js';

const MODOS = [['igual', 'Iguales'], ['exacto', 'Exacto'], ['partes', 'Por partes']];

export function montar(raiz, id, gid = null) {
  const f = { concepto: '', importe: '', pagador: miId(), fecha: datos.diaDe(Date.now()), modo: 'igual', sel: new Set(), exacto: {}, partes: {} };
  let foto = null, vivo = true, ocupado = false, listo = false, personas = [];
  const quien = selector({ personas: () => personas, si: () => f.sel, cambia: () => dibujar(), soloBarra: true });
  const salir = () => volver(gid ? `#/cuentas/${id}/${gid}` : `#/cuentas/${id}`);

  function cargar() {
    const g = datos.uno(id), k = gid && datos.gasto(id, gid);
    if (listo || !g || (gid && !k)) return;
    if (k && !datos.mio(k)) return reemplazar(`#/cuentas/${id}/${gid}`);
    personas = g.saldos.map((s) => s.usuario).sort((a, b) => (b === miId()) - (a === miId()) || nombreDe(a).localeCompare(nombreDe(b), 'es'));
    f.sel = new Set(personas);
    for (const u of personas) f.partes[u] = 1;
    if (k) {
      Object.assign(f, { concepto: k.concepto, importe: datos.paraCampo(k.importe), pagador: k.pagador, fecha: k.fecha, modo: k.modo, sel: new Set(k.reparto.map((r) => r.usuario)) });
      if (k.modo === 'partes') for (const u of personas) f.partes[u] = 0;
      for (const r of k.reparto) { if (r.partes) f.partes[r.usuario] = r.partes; if (k.modo === 'exacto') f.exacto[r.usuario] = datos.paraCampo(r.importe); }
      foto = k.foto_url ? { url: k.foto_url, remota: true } : null;
    }
    listo = true;
  }
  // Lo que le toca a cada uno, redondeado hacia abajo, y los centimos que sobran (los coloca el servidor).
  function cuentas() {
    const total = datos.leerEuros(f.importe) ?? 0, toca = {};
    if (f.modo === 'exacto') {
      let suma = 0, mal = false;
      for (const u of personas) { const t = (f.exacto[u] ?? '').trim(), c = t ? datos.leerEuros(t) : 0; if (c === null) mal = true; toca[u] = c ?? 0; suma += c ?? 0; }
      return { total, toca, falta: total - suma, mal };
    }
    const peso = (u) => (f.modo === 'igual' ? (f.sel.has(u) ? 1 : 0) : f.partes[u] ?? 0), todo = personas.reduce((s, u) => s + peso(u), 0);
    let sobra = todo ? total : 0;
    for (const u of personas) { toca[u] = todo ? Math.floor((total * peso(u)) / todo) : 0; sobra -= toca[u]; }
    return { total, toca, sobra, nadie: !todo };
  }
  const resumen = (c) => (c.nadie ? 'Elige entre quiénes se reparte.' : f.modo === 'exacto'
    ? (c.mal ? 'Hay un importe que no se entiende.' : !c.falta ? 'Cuadra con el total.' : c.falta > 0 ? `Faltan ${datos.euros(c.falta)} por repartir.` : `Te pasas en ${datos.euros(-c.falta)}.`)
    : c.sobra === 1 ? 'Sobra 1 céntimo: se asigna a una persona al guardar.' : c.sobra > 1 ? `Sobran ${c.sobra} céntimos: se asignan de uno en uno al guardar.` : '');
  // Al escribir solo se cambian las cifras, para no perder el foco.
  function recalcular() {
    const c = cuentas(), r = raiz.querySelector('[data-resumen]');
    raiz.querySelectorAll('[data-toca]').forEach((x) => { x.textContent = datos.euros(c.toca[x.dataset.toca]); });
    if (r) { r.textContent = resumen(c); r.classList.toggle('rojo', f.modo === 'exacto' && !!(c.mal || c.falta)); }
  }
  const fila = (u) => {
    const nombre = u === miId() ? 'Tú' : nombreDe(u);
    if (f.modo === 'igual') return html`<button type="button" class="ct-fila" role="checkbox" data-sel="${u}" aria-checked="${String(f.sel.has(u))}"><span class="ct-caja">${icono('hecho', 14)}</span>${cara(u, 30)}<span class="crece">${nombre}</span><b data-toca="${u}"></b></button>`;
    if (f.modo === 'exacto') return html`<label class="ct-fila">${cara(u, 30)}<span class="crece">${nombre}</span><input class="pr-entrada ct-importe" data-exacto="${u}" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Lo que le toca a ${nombre}" value="${f.exacto[u] ?? ''}"><span>\u20ac</span></label>`;
    return html`<div class="ct-fila${f.partes[u] ? '' : ' nada'}">${cara(u, 30)}<span class="crece">${nombre}<small data-toca="${u}"></small></span>
      <button type="button" class="pr-cuadro" data-menos="${u}" aria-label="Una parte menos para ${nombre}" ${f.partes[u] ? '' : 'disabled'}>${icono('menos', 14)}</button><b class="ct-n">${f.partes[u] ?? 0}</b><button type="button" class="pr-cuadro" data-mas="${u}" aria-label="Una parte más para ${nombre}">${icono('mas', 14)}</button></div>`;
  };
  function dibujar() {
    if (!vivo) return;
    if (!listo) return pintar(raiz, html`<div class="pagina po ct">${cabecera('', '', gid ? 'Gasto' : 'Grupo')}<p class="pr-vacio">Cargando\u2026</p></div>`);
    pintar(raiz, html`<div class="pagina po ct">${cabecera(gid ? 'Editar gasto' : 'Nuevo gasto', '', gid ? 'Gasto' : 'Grupo')}
      <div class="pr-papel ct-ticket">
        <label class="pr-campo"><span>Concepto</span><input class="pr-entrada" data-k="concepto" maxlength="80" autocomplete="off" placeholder="Gasolina" value="${f.concepto}"></label>
        <label class="pr-campo"><span>Importe</span><span class="ct-grande"><input class="pr-casilla" data-k="importe" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${f.importe}"><b>\u20ac</b></span></label>
        <div class="pr-campo"><span>Quién pagó</span><div class="ct-pagador" role="radiogroup" aria-label="Quién pagó">${personas.map((u) => html`<button type="button" role="radio" data-pagador="${u}" aria-checked="${String(f.pagador === u)}">${cara(u, 40)}<b>${u === miId() ? 'Tú' : nombreDe(u)}</b></button>`)}</div></div>
        <label class="pr-campo"><span>Fecha</span><input class="pr-entrada" type="date" data-k="fecha" value="${f.fecha}"></label>
        <div class="pr-campo"><span>Foto del ticket \u00b7 opcional</span><button type="button" class="pr-foto ct-tk" data-foto>${foto ? html`<img src="${foto.url}" alt="Foto del ticket (toca para cambiarla)">` : html`${icono('camara', 18)}Toca para añadir la foto`}</button></div>
      </div>
      <div class="pr-papel ct-ticket"><h2 class="pr-etq">Cómo se reparte</h2>
        <div class="pr-seg" role="radiogroup" aria-label="Cómo se reparte">${MODOS.map(([m, n]) => html`<button type="button" role="radio" data-modo="${m}" aria-checked="${String(f.modo === m)}">${n}</button>`)}</div>
        ${f.modo === 'igual' && quien.pintar()}
        <div class="ct-filas">${personas.map(fila)}</div><p class="pr-nota" data-resumen role="status" style="margin:0"></p>
        <p class="pr-error" hidden></p></div>
      <button class="pr-btn" data-guardar>${gid ? 'Guardar cambios' : 'Añadir gasto'}</button></div>`);
    recalcular();
  }
  const leer = () => {
    raiz.querySelectorAll('[data-k]').forEach((x) => { f[x.dataset.k] = x.value; });
    raiz.querySelectorAll('[data-exacto]').forEach((x) => { f.exacto[x.dataset.exacto] = x.value; });
  };
  const escribir = () => { leer(); if (listo) recalcular(); };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return salir();
    if (ocupado || !listo) return;
    leer();
    if (quien.pulsar(e)) return;
    if (t('[data-sel]')) { const u = t('[data-sel]').dataset.sel; if (!f.sel.delete(u)) f.sel.add(u); return dibujar(); }
    if (t('[data-mas]')) { const u = t('[data-mas]').dataset.mas; f.partes[u] = Math.min(99, (f.partes[u] ?? 0) + 1); return dibujar(); }
    if (t('[data-menos]')) { const u = t('[data-menos]').dataset.menos; f.partes[u] = Math.max(0, (f.partes[u] ?? 0) - 1); return dibujar(); }
    if (t('[data-pagador]')) { f.pagador = t('[data-pagador]').dataset.pagador; return dibujar(); }
    if (t('[data-modo]')) { f.modo = t('[data-modo]').dataset.modo; return dibujar(); }
    if (t('[data-foto]')) {
      let b;
      try { b = await fotoEditada('ticket', { quitar: !!foto }); } catch (x) { return aviso(mensaje(x)); }
      if (!b) return;
      if (foto && !foto.remota) URL.revokeObjectURL(foto.url);
      foto = b === 'quitar' ? null : { blob: b, url: URL.createObjectURL(b) };
      return dibujar();
    }
    if (!t('[data-guardar]')) return;
    const err = raiz.querySelector('.pr-error'), b = t('[data-guardar]'), mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    const c = cuentas();
    if (!f.concepto.trim()) return mal('Escribe en qué se ha gastado.');
    if (!c.total) return mal('Escribe el importe, por ejemplo 23,50.');
    if (c.total > 1e8) return mal('El importe es demasiado grande.');
    if (!f.fecha) return mal('Elige la fecha.');
    if (c.nadie || c.mal || c.falta) return mal(resumen(c));
    const reparto = personas.filter((u) => (f.modo === 'igual' ? f.sel.has(u) : f.modo === 'partes' ? f.partes[u] : c.toca[u]))
      .map((u) => ({ usuario: u, ...(f.modo !== 'igual' && { valor: f.modo === 'partes' ? f.partes[u] : c.toca[u] }) }));
    ocupado = true; b.disabled = true; err.hidden = true;
    try {
      const foto_url = !foto ? null : foto.remota ? foto.url : await subir(foto.blob);
      await datos.guardarGasto(id, { ...(gid && { id: gid }), concepto: f.concepto.trim(), importe: c.total, pagador: f.pagador, fecha: f.fecha, foto_url, modo: f.modo, reparto });
      aviso(gid ? 'Gasto guardado' : 'Gasto añadido');
      salir();
    } catch (x) { mal(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('input', escribir);
  cargar(); dibujar();
  if (!listo) datos.ponerAlDia(id).then(() => { if (!vivo) return; cargar(); if (!listo) reemplazar(datos.uno(id) ? `#/cuentas/${id}` : '#/cuentas'); else dibujar(); }, (x) => aviso(mensaje(x)));
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); raiz.removeEventListener('input', escribir); if (foto && !foto.remota) URL.revokeObjectURL(foto.url); };
}
