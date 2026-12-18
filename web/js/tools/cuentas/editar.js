// Crear un grupo de gastos o cambiarlo (quien lo creo o el admin, si participa).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente, nombreDe } from '../../core/gente.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { reemplazar, irAPestana } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, cara } from './piezas.js';

export function montar(raiz, id = null) {
  const f = { nombre: '', gente: new Set() };
  let foto = null, vivo = true, ocupado = false, listo = !id; // foto: { blob, url } si es nueva; { url, remota } si ya estaba
  function cargar() {
    const g = datos.uno(id);
    if (!g || listo) return;
    if (!datos.gestiona(g)) return reemplazar(`#/cuentas/${id}`);
    f.nombre = g.nombre;
    f.gente = new Set(g.saldos.map((s) => s.usuario).filter((u) => u !== miId()));
    foto = g.imagen_url ? { url: g.imagen_url, remota: true } : null;
    listo = true;
  }
  function dibujar() {
    if (!vivo) return;
    const g = id && datos.uno(id);
    if (!listo) return pintar(raiz, html`<div class="pagina po ct">${cabecera('', '', 'Grupo')}<p class="pr-vacio">Cargando\u2026</p></div>`);
    const activos = gente().filter((p) => p.activo && p.id !== miId()).map((p) => p.id);
    const personas = [...new Set([...activos, ...(g?.saldos.map((s) => s.usuario).filter((u) => u !== miId()) ?? [])])];
    const fijo = (u) => { const s = g?.saldos.find((x) => x.usuario === u); return !!s && !!(s.pagado || s.debe || s.enviado || s.recibido); };
    pintar(raiz, html`<div class="pagina po ct">${cabecera(id ? 'Editar el grupo' : 'Nuevo grupo', '', id ? 'Grupo' : 'Cuentas')}
      <div class="pr-papel ct-ticket">
        <label class="pr-campo"><span>Nombre</span><input class="pr-entrada" data-k="nombre" maxlength="60" autocomplete="off" placeholder="Viaje a Gijón" value="${f.nombre}"></label>
        <div class="pr-campo"><span>Imagen \u00b7 opcional</span><button type="button" class="pr-foto" data-foto>${foto ? html`<img src="${foto.url}" alt="Imagen del grupo (toca para cambiarla)">` : html`${icono('galeria', 18)}Toca para añadir una imagen`}</button></div>
        <div class="pr-campo"><span>Quién participa</span><div class="pr-elige">${personas.map((u) => html`<button type="button" data-quien="${u}" aria-pressed="${String(f.gente.has(u))}" ${fijo(u) ? html`data-fijo` : ''}>${cara(u, 48)}<b>${nombreDe(u)}</b></button>`)}</div>
          <span class="pr-nota">Tú y ${f.gente.size === 1 ? '1 persona más' : `${f.gente.size} personas más`}. Solo vosotros veréis el grupo.${g?.gastos > 0 ? ' Quien ya tiene gastos no se puede quitar.' : ''}</span></div>
        <p class="pr-error" hidden></p></div>
      <button class="pr-btn" data-guardar>${id ? 'Guardar cambios' : 'Crear grupo'}</button>
      ${id && html`<button type="button" class="pr-btn nada" data-borrar>Borrar el grupo</button>`}</div>`);
  }
  const leer = () => { const x = raiz.querySelector('[data-k=nombre]'); if (x) f.nombre = x.value; };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver(id ? `#/cuentas/${id}` : '#/cuentas');
    if (ocupado) return;
    if (t('[data-quien]')) {
      const b = t('[data-quien]'), u = b.dataset.quien;
      if ('fijo' in b.dataset && f.gente.has(u)) return aviso(`${nombreDe(u)} ya tiene gastos en el grupo.`);
      leer(); if (!f.gente.delete(u)) f.gente.add(u);
      return dibujar();
    }
    if (t('[data-foto]')) {
      leer();
      let b;
      try { b = await fotoEditada('grupo', { quitar: !!foto }); } catch (x) { return aviso(mensaje(x)); }
      if (!b) return;
      if (foto && !foto.remota) URL.revokeObjectURL(foto.url);
      foto = b === 'quitar' ? null : { blob: b, url: URL.createObjectURL(b) };
      return dibujar();
    }
    if (t('[data-guardar]')) {
      leer();
      const err = raiz.querySelector('.pr-error'), b = t('[data-guardar]'), mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      if (f.nombre.trim().length < 2) return mal('Ponle un nombre al grupo.');
      if (!f.gente.size) return mal('Elige al menos a otra persona.');
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        const imagen_url = !foto ? null : foto.remota ? foto.url : await subir(foto.blob);
        const r = await datos.guardarGrupo({ ...(id && { id }), nombre: f.nombre.trim(), imagen_url, miembros: [miId(), ...f.gente] });
        aviso(id ? 'Grupo guardado' : 'Grupo creado');
        if (id) volver(`#/cuentas/${id}`); else reemplazar(`#/cuentas/${r}`);
      } catch (x) { mal(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
      return;
    }
    const g = t('[data-borrar]') && datos.uno(id);
    if (g && await confirmar('¿Borrar el grupo?', `\u00ab${g.nombre}\u00bb se borrará para todos, con sus gastos y pagos${g.gastos && !datos.saldado(g) ? ', y aún quedan cuentas sin saldar' : ''}. No se puede recuperar.`, 'Borrar el grupo')) {
      ocupado = true;
      try { await datos.borrarGrupo(id); aviso('Grupo borrado'); irAPestana('#/cuentas', '#/cuentas'); } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  cargar(); dibujar();
  if (!listo) Promise.resolve(datos.cargarCache()).then(() => datos.refrescar()).then(() => { if (!vivo) return; cargar(); if (!listo) reemplazar('#/cuentas'); else dibujar(); }, (x) => aviso(mensaje(x)));
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); if (foto && !foto.remota) URL.revokeObjectURL(foto.url); };
}
