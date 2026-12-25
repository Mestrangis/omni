// Crear un grupo de gastos o cambiarlo (quien lo creo).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente, nombreDe, avatar } from '../../core/gente.js';
import { selector } from '../../core/selector.js';
import { TODOS_AHORA, confirmarAnterior } from '../../core/quien.js';
import { subir, fotoEditada } from '../../core/imagenes.js';
import { reemplazar, irAPestana } from '../../core/rutas.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, cargando, icono } from './piezas.js';
import { esperar } from '../../core/espera.js';

export function montar(raiz, id = null) {
  const f = { nombre: '', gente: new Set([miId()]) };
  let foto = null, vivo = true, ocupado = false, listo = !id; // foto: { blob, url } si es nueva; { url, remota } si ya estaba
  const saldos = () => (id && datos.uno(id)?.saldos) || [];
  const conGastos = (u) => { const s = saldos().find((x) => x.usuario === u); return !!s && !!(s.pagado || s.debe || s.enviado || s.recibido); };
  const quien = selector({ todos: TODOS_AHORA, personas: () => [...new Set([...gente().filter((p) => p.activo).map((p) => p.id), ...saldos().map((s) => s.usuario)])],
    si: () => f.gente, cambia: () => { leer(); dibujar(); }, fijo: (u) => u === miId() || conGastos(u), cara: (u) => avatar(u, 48),
    motivo: (u) => (u === miId() ? 'Tú participas siempre en tus grupos.' : `${nombreDe(u)} ya tiene gastos en el grupo.`) });
  function cargar() {
    const g = datos.uno(id);
    if (!g || listo) return;
    if (!datos.gestiona(g)) return reemplazar(`#/cuentas/${id}`);
    f.nombre = g.nombre;
    f.gente = new Set([miId(), ...g.saldos.map((s) => s.usuario)]);
    foto = g.imagen_url ? { url: g.imagen_url, remota: true } : null;
    listo = true;
  }
  function dibujar() {
    if (!vivo) return;
    const g = id && datos.uno(id);
    if (!listo) return pintar(raiz, cargando(esperar()));
    pintar(raiz, html`<div class="pagina cu">${cabecera(id ? 'Ajustes del grupo' : 'Nuevo grupo')}
      <label class="cu-campo"><span>Nombre</span><input data-k="nombre" maxlength="60" autocomplete="off" placeholder="Viaje a Gijón" value="${f.nombre}"></label>
      <div class="cu-campo"><span>Imagen, si quieres</span><button type="button" class="cu-imagen" data-foto>${foto ? html`<img src="${foto.url}" alt="Imagen del grupo (toca para cambiarla)">` : html`${icono('galeria', 18)}Añadir una imagen`}</button></div>
      <div class="cu-campo"><span>Quién participa</span>${quien.pintar()}
        <p class="cu-pequeno">Solo los marcados verán el grupo. Quien entre más adelante no lo verá.${g?.gastos > 0 ? ' Quien ya tiene gastos o pagos no se puede quitar.' : ''}</p></div>
      <p class="cu-error" role="alert" hidden></p>
      ${id && html`<button type="button" class="cu-btn nada" data-borrar>Borrar el grupo</button>`}
      <div class="cu-pie"><button type="button" class="cu-btn" data-guardar>${id ? 'Guardar cambios' : 'Crear grupo'}</button></div></div>`);
  }
  const leer = () => { const x = raiz.querySelector('[data-k=nombre]'); if (x) f.nombre = x.value; };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver(id ? `#/cuentas/${id}` : '#/cuentas');
    if (ocupado) return;
    if (listo && quien.pulsar(e)) return;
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
      const err = raiz.querySelector('.cu-error'), b = t('[data-guardar]'), mal = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      if (f.nombre.trim().length < 2) return mal('Ponle un nombre al grupo.');
      if (f.gente.size < 2) return mal('Elige al menos a otra persona.');
      if (id && !(await confirmarAnterior({ tipo: 'personas', personas: [miId(), ...saldos().map((s) => s.usuario)] }, { tipo: 'personas', personas: [...f.gente] }))) return;
      ocupado = true; b.disabled = true; err.hidden = true;
      try {
        const imagen_url = !foto ? null : foto.remota ? foto.url : await subir(foto.blob);
        const r = await datos.guardarGrupo({ ...(id && { id }), nombre: f.nombre.trim(), imagen_url, miembros: [...f.gente] });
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
