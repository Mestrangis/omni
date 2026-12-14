import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, acceso, mensaje } from '../core/nube.js';
import { pedirDatos, confirmar, elegir, aviso, hace } from '../core/ui.js';
import * as gente from '../core/gente.js';
import * as cache from '../core/cache.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { volver } from '../app.js';

export function montar(raiz) {
  let aj = null, vivo = true;
  const bajas = [];
  // Cada herramienta pinta aqui su parte; sobrevive a los repintados de esta pagina.
  const extras = document.createElement('div');
  extras.style.display = 'contents';
  function dibujar() {
    if (!vivo) return;
    const yo = gente.yo();
    if (yo && !yo.es_admin) return void location.replace('#/');
    const l = gente.gente();
    pintar(raiz, html`<div class="pagina">
      <header class="cabecera"><button class="cuadrado" data-a="volver" aria-label="Volver">${icono('atras', 20)}</button><h1>Panel de admin</h1></header>
      <div data-extras style="display:contents"></div>
      <section class="bloque"><h2 class="etiqueta">Entrada al grupo</h2><div class="panel">
        <button class="fila" data-a="clave">${icono('llave', 20)}<span class="crece">Clave del grupo<small>${aj?.clave_grupo ?? 'Cargando…'}</small></span>${icono('editar', 16)}</button>
        <div class="fila">${icono('grupo', 20)}<span class="crece" id="reg">Permitir registros nuevos<small>Apágalo cuando estéis todos dentro</small></span>
          <button class="interruptor" role="switch" aria-labelledby="reg" aria-checked="${aj?.registros_abiertos ? 'true' : 'false'}" data-a="registros"></button></div>
      </div></section>
      <section class="bloque"><h2 class="etiqueta">Imágenes</h2><div class="panel">
        <button class="fila" data-a="imagenes">${icono('galeria', 20)}<span class="crece">Cuenta de Cloudinary<small>${!aj ? 'Cargando…' : aj.imagenes_nube ? `${aj.imagenes_nube} · ${aj.imagenes_preset ?? 'sin preset'}` : 'Sin configurar: no se pueden subir fotos'}</small></span>${icono('editar', 16)}</button>
      </div></section>
      <section class="bloque"><h2 class="etiqueta">Usuarios · ${l.length}</h2><div class="panel">
        ${l.map((p) => html`<button class="fila" data-u="${p.id}" ${p.id === yo?.id ? 'disabled' : ''}>${gente.avatar(p.id, 40)}<span class="crece"><b>${p.nombre}</b><small>${!p.activo ? 'Desactivado' : p.ultima_vez ? hace(p.ultima_vez) : 'Nunca ha entrado'}</small></span>${p.id === yo?.id ? html`<small>Tú</small>` : icono('opciones', 20)}</button>`)}
      </div></section></div>`);
    raiz.querySelector('[data-extras]').append(extras);
  }
  const ajustar = async (c) => {
    aj = await pedir(sb.from('ajustes').update(c).eq('id', 1).select().single());
    dibujar();
  };
  const acciones = {
    volver: () => volver('#/perfil'),
    clave: () => aj && pedirDatos({ titulo: 'Clave del grupo', texto: 'La pide el registro. Cambiarla no echa a nadie.',
      campos: [{ id: 'clave_grupo', nombre: 'Clave nueva', valor: aj.clave_grupo, ayuda: 'Mínimo 6 caracteres.' }],
      alEnviar: (d) => { if (d.clave_grupo.trim().length < 6) throw new Error('Pon al menos 6 caracteres.'); return ajustar({ clave_grupo: d.clave_grupo.trim() }); } }),
    imagenes: () => aj && pedirDatos({ titulo: 'Cuenta de Cloudinary', texto: 'El preset tiene que ser sin firmar (Unsigned).',
      campos: [{ id: 'imagenes_nube', nombre: 'Cloud name', valor: aj.imagenes_nube }, { id: 'imagenes_preset', nombre: 'Upload preset', valor: aj.imagenes_preset }],
      alEnviar: async (d) => {
        if (!/^[\w-]+$/.test(d.imagenes_nube.trim()) || !/^[\w-]+$/.test(d.imagenes_preset.trim())) throw new Error('Solo letras, números y guiones.');
        await ajustar({ imagenes_nube: d.imagenes_nube.trim(), imagenes_preset: d.imagenes_preset.trim() });
        await cache.guardar('ajustes', null);
      } }),
    registros: () => aj && ajustar({ registros_abiertos: !aj.registros_abiertos }).catch((e) => aviso(mensaje(e))),
  };
  async function usuario(id) {
    const p = gente.persona(id);
    const que = await elegir({ titulo: p.nombre, opciones: [
      { id: 'codigo', nombre: 'Poner un código nuevo', icono: icono('llave', 18) },
      { id: 'activo', nombre: p.activo ? 'Desactivar' : 'Volver a activar', icono: icono('privado', 18) },
      { id: 'eliminar', nombre: 'Eliminar', clase: 'peligro', icono: icono('cerrar', 16) }] });
    try {
      if (que === 'codigo') {
        const ok = await pedirDatos({ titulo: `Código de ${p.nombre}`, texto: 'Díselo tú: no se le avisa desde la app.',
          campos: [{ id: 'nuevo', nombre: 'Código nuevo', codigo: true, max: 4 }],
          alEnviar: (d) => acceso('resetear_codigo', { usuario: id, nuevo: d.nuevo }) });
        if (ok) aviso('Código cambiado.');
      }
      if (que === 'activo') {
        if (p.activo && !(await confirmar(`Desactivar a ${p.nombre}`, 'Dejará de poder entrar y de ver nada. Lo que ha hecho se conserva.', 'Desactivar'))) return;
        await acceso('activar', { usuario: id, activo: !p.activo });
      }
      if (que === 'eliminar') {
        if (!(await confirmar(`Eliminar a ${p.nombre}`, 'Se borra su cuenta y sus marcadores privados. Los del grupo se quedan. No se puede deshacer.', 'Eliminar para siempre'))) return;
        await acceso('eliminar', { usuario: id });
      }
      if (que) await gente.refrescar();
    } catch (e) { aviso(mensaje(e)); }
  }
  const alPulsar = (e) => {
    const b = e.target.closest('[data-a],[data-u]');
    if (b?.dataset.u) usuario(b.dataset.u); else acciones[b?.dataset.a]?.();
  };
  raiz.addEventListener('click', alPulsar);
  dibujar();
  pedir(sb.from('ajustes').select('*').single()).then((a) => { aj = a; dibujar(); }).catch((e) => aviso(mensaje(e)));
  for (const h of HERRAMIENTAS) {
    const el = extras.appendChild(document.createElement('div'));
    el.style.display = 'contents';
    h.cargar().then((m) => { if (vivo && m.montarAdmin) bajas.push(m.montarAdmin(el)); }).catch(console.warn);
  }
  bajas.push(gente.alCambiar(dibujar));
  return () => { vivo = false; bajas.forEach((f) => f()); raiz.removeEventListener('click', alPulsar); };
}
