// Anadir un gasto o cambiarlo. Todo se calcula en centimos; el reparto definitivo lo hace el servidor.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { nombreDe, avatar } from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { reemplazar } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, cargando, icono } from './piezas.js';
import { esperar } from '../../core/espera.js';

const MODOS = [['igual', 'Igual'], ['exacto', 'Importes'], ['partes', 'Partes']];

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
  // Lo que se dice bajo el reparto. Los centimos que sobran los coloca el servidor.
  function resumen(c) {
    if (c.nadie) return 'Elige entre quiénes se reparte';
    if (f.modo === 'exacto') return c.mal ? 'Hay un importe que no se entiende' : !c.falta ? (c.total ? 'Cuadra con el total' : '') : c.falta > 0 ? `Faltan ${datos.euros(c.falta)} por repartir` : `Te pasas en ${datos.euros(-c.falta)}`;
    const n = personas.reduce((s, u) => s + (f.modo === 'igual' ? +f.sel.has(u) : f.partes[u] ?? 0), 0), una = datos.euros(Math.floor(c.total / n));
    const sobra = c.sobra > 0 ? ` \u00b7 ${c.sobra === 1 ? 'sobra 1 céntimo y se asigna' : `sobran ${c.sobra} céntimos y se asignan`} al guardar` : '';
    return (f.modo === 'igual' ? (n === 1 ? 'Para 1 persona' : `Entre ${n} \u00b7 ${una} cada uno`) : `${n === 1 ? '1 parte' : `${n} partes`} \u00b7 ${una} la parte`) + sobra;
  }
  const descuadra = (c) => !!(c.nadie || c.mal || c.falta);
  // Al escribir solo se cambian las cifras, para no perder el foco.
  function recalcular() {
    const c = cuentas(), r = raiz.querySelector('[data-resumen]');
    raiz.querySelectorAll('[data-toca]').forEach((x) => { x.textContent = datos.cifra(c.toca[x.dataset.toca]); });
    if (r) { r.textContent = resumen(c); r.classList.toggle('neg', descuadra(c)); }
    const b = raiz.querySelector('[data-guardar]');
    if (b && !ocupado) b.disabled = descuadra(c);
    const i = raiz.querySelector('[data-k=importe]');
    if (i) { i.style.width = `${Math.max(i.value.length, 4)}ch`; i.parentElement.classList.toggle('largo', i.value.length > 7); }
  }
  const fila = (u) => {
    const nombre = u === miId() ? 'Tú' : nombreDe(u), toca = html`<span class="cu-din"><span data-toca="${u}"></span><i>\u20ac</i></span>`;
    if (f.modo === 'igual') return html`<button type="button" class="cu-fila" role="checkbox" data-sel="${u}" aria-checked="${String(f.sel.has(u))}">${avatar(u, 34)}<span class="crece"><b>${nombre}</b></span>${toca}<span class="cu-caja">${icono('hecho', 14)}</span></button>`;
    if (f.modo === 'exacto') return html`<label class="cu-fila">${avatar(u, 34)}<span class="crece"><b>${nombre}</b></span><span class="cu-cantidad"><input data-exacto="${u}" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Lo que le toca a ${nombre}" value="${f.exacto[u] ?? ''}"><i>\u20ac</i></span></label>`;
    return html`<div class="cu-fila${f.partes[u] ? '' : ' nada'}">${avatar(u, 34)}<span class="crece"><b>${nombre}</b></span>${toca}
      <span class="cu-pasos"><button type="button" data-menos="${u}" aria-label="Una parte menos para ${nombre}" ${f.partes[u] ? '' : 'disabled'}>${icono('menos', 14)}</button><b>${f.partes[u] ?? 0}</b><button type="button" data-mas="${u}" aria-label="Una parte más para ${nombre}">${icono('mas', 14)}</button></span></div>`;
  };
  function dibujar() {
    if (!vivo) return;
    if (!listo) return pintar(raiz, cargando(esperar()));
    const x = raiz.querySelector('.cu-pagador')?.scrollLeft;
    pintar(raiz, html`<div class="pagina cu cu-nuevo">${cabecera(gid ? 'Editar gasto' : 'Nuevo gasto')}
      <div class="cu-alta"><input class="cu-concepto" data-k="concepto" maxlength="80" autocomplete="off" placeholder="¿En qué?" aria-label="Concepto" value="${f.concepto}">
        <label class="cu-importe"><input data-k="importe" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Importe" value="${f.importe}"><span>\u20ac</span></label>
        <input class="cu-fecha" type="date" data-k="fecha" aria-label="Fecha" value="${f.fecha}"></div>
      <section class="cu-bloque"><h2>Pagó</h2><div class="cu-pagador" role="radiogroup" aria-label="Quién pagó">${personas.map((u) => html`<button type="button" role="radio" data-pagador="${u}" aria-checked="${String(f.pagador === u)}">${avatar(u, 48)}<span>${u === miId() ? 'Tú' : nombreDe(u)}</span></button>`)}</div></section>
      <section class="cu-bloque"><h2>Reparto</h2>
        <div class="cu-seg" role="radiogroup" aria-label="Cómo se reparte">${MODOS.map(([m, n]) => html`<button type="button" role="radio" data-modo="${m}" aria-checked="${String(f.modo === m)}">${n}</button>`)}</div>
        ${f.modo === 'igual' && personas.length > 3 && quien.pintar()}
        <div>${personas.map(fila)}</div><p class="cu-resumen" data-resumen role="status"></p></section>
      <div class="cu-ticket"><button type="button" data-foto>${foto ? html`<img src="${foto.url}" alt="">` : html`<span class="cu-papel">${icono('camara', 20)}</span>`}<span class="crece"><b>${foto ? 'Ticket añadido' : 'Añadir el ticket'}</b><small>${foto ? 'Toca para cambiarlo' : 'Una foto, si quieres'}</small></span></button>
        ${foto && html`<button type="button" class="cu-quitar" data-sin-foto aria-label="Quitar la foto">${icono('equis', 11)}</button>`}</div>
      <p class="cu-error" role="alert" hidden></p>
      <div class="cu-pie"><button type="button" class="cu-btn" data-guardar>${gid ? 'Guardar cambios' : 'Guardar gasto'}</button></div></div>`);
    if (x) raiz.querySelector('.cu-pagador').scrollLeft = x;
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
    if (t('[data-sin-foto]')) { if (!foto.remota) URL.revokeObjectURL(foto.url); foto = null; return dibujar(); }
    if (t('[data-foto]')) {
      let b;
      try { b = await fotoEditada('ticket', {}); } catch (x) { return aviso(mensaje(x)); }
      if (!b) return;
      if (foto && !foto.remota) URL.revokeObjectURL(foto.url);
      foto = { blob: b, url: URL.createObjectURL(b) };
      return dibujar();
    }
    if (!t('[data-guardar]')) return;
    const err = raiz.querySelector('.cu-error'), b = t('[data-guardar]'), mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    const c = cuentas();
    if (!f.concepto.trim()) return mal('Escribe en qué se ha gastado.');
    if (!c.total) return mal('Escribe el importe, por ejemplo 23,50.');
    if (c.total > 1e8) return mal('El importe es demasiado grande.');
    if (!f.fecha) return mal('Elige la fecha.');
    if (descuadra(c)) return mal(resumen(c));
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
