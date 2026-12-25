import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, acceso, mensaje } from '../core/nube.js';
import { pedirDatos, confirmar, elegir, aviso, hace } from '../core/ui.js';
import * as gente from '../core/gente.js';
import * as cache from '../core/cache.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';
import * as tutorial from '../core/tutorial.js';
import { reemplazar } from '../core/rutas.js';
import { montarEnlaces } from './admin-enlaces.js';
import { montarAvisos } from './admin-avisos.js';
import { diferido } from '../core/diferido.js';
import { esperar, ruedita } from '../core/espera.js';

// Editor de los textos de un tutorial (#/admin/tutoriales/<id>). Las ilustraciones van con la app; los textos, aqui.
function montarTutorial(raiz, id) {
  let t = null, vivo = true, ocupado = false;
  function dibujar() {
    if (!vivo) return;
    pintar(raiz, html`<div class="pagina">${cabeceraDentro('Panel de admin', t?.nombre ?? 'Tutorial', '', html`data-a="volver"`)}
      ${!t ? html`<p class="vacio">${esperar('poco')}</p>` : html`<form class="tut-editor" novalidate>
        ${t.pantallas.map((p, k) => html`<section class="panel"><h2 class="etiqueta">Pantalla ${k + 1}${p.solo === 'rapido' ? ' · solo en el modo rápido' : ''}</h2>
          <label class="campo"><span>Título</span><input name="titulo-${p.id}" value="${p.titulo}" maxlength="60" required autocomplete="off"></label>
          <label class="campo"><span>Texto</span><textarea name="texto-${p.id}" maxlength="400" rows="4" required>${p.texto}</textarea></label></section>`)}
        <p class="error" role="alert" hidden></p>
        <button class="boton principal" ${ocupado ? 'disabled' : ''}>Guardar textos</button>
        <button type="button" class="boton secundario" data-a="probar">Ver cómo queda</button>
        <button type="button" class="boton fantasma" data-a="restaurar">Volver a los textos originales</button></form>`}</div>`);
  }
  const guardar = async (textos) => {
    ocupado = true;
    try {
      const pantallas = await pedir(sb.rpc('tutorial_guardar', { t: id, textos }));
      t = { ...t, pantallas };
      tutorial.cambiarTextos(id, t);
      aviso(textos ? 'Textos guardados.' : 'Textos originales recuperados.');
    } finally { ocupado = false; dibujar(); }
  };
  const alPulsar = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'volver') return volver('#/admin');
    if (!t || ocupado) return;
    if (a === 'probar') return tutorial.abrir(id, { modo: 'rapido' });
    if (a === 'restaurar' && (await confirmar('Textos originales', 'Se pierden los cambios que hayas hecho en este tutorial.', 'Restaurar'))) guardar(null).catch((x) => aviso(mensaje(x)));
  };
  const alEnviar = (e) => {
    e.preventDefault();
    if (!t || ocupado) return;
    const f = new FormData(e.target), err = e.target.querySelector('.error');
    const textos = t.pantallas.map((p) => ({ id: p.id, titulo: String(f.get(`titulo-${p.id}`)).trim(), texto: String(f.get(`texto-${p.id}`)).trim() }));
    const mal = textos.findIndex((x) => !x.titulo || !x.texto);
    err.hidden = mal < 0;
    if (mal >= 0) { err.textContent = `A la pantalla ${mal + 1} le falta el título o el texto.`; return; }
    guardar(textos).catch((x) => { err.hidden = false; err.textContent = mensaje(x); });
  };
  raiz.addEventListener('click', alPulsar);
  raiz.addEventListener('submit', alEnviar);
  dibujar();
  tutorial.todos().then((l) => { t = l.find((x) => x.id === id) ?? null; if (!t) return void reemplazar('#/admin'); dibujar(); }).catch((x) => aviso(mensaje(x)));
  return () => { vivo = false; raiz.removeEventListener('click', alPulsar); raiz.removeEventListener('submit', alEnviar); };
}

export function montar(raiz, [sub, id, otro] = []) {
  if (sub === 'moderacion') return diferido(raiz, () => import('./moderacion.js'), (m) => m.montar(raiz, [id, otro]));
  if (sub === 'tutoriales' && id) return montarTutorial(raiz, id);
  let aj = null, vivo = true, tutos = null;
  gente.refrescarTodo().catch(() => {}); // la ultima vez de cada cual no llega en directo
  const bajas = [];
  // Cada herramienta pinta aqui su parte; sobrevive a los repintados de esta pagina.
  const extras = document.createElement('div');
  extras.style.display = 'contents';
  function dibujar() {
    if (!vivo) return;
    const yo = gente.yo();
    if (yo && !yo.es_admin) return void reemplazar('#/');
    const l = gente.gente();
    pintar(raiz, html`<div class="pagina">
      ${cabeceraDentro('Perfil', 'Panel de admin', '', html`data-a="volver"`)}
      <section class="bloque"><h2 class="etiqueta">Moderación</h2><div class="panel"><a class="fila" href="#/admin/moderacion">${icono('escudo', 20)}<span class="crece">Contenido, castigos y registro<small>Ver, corregir o borrar lo de cualquiera</small></span>${icono('adelante', 16)}</a></div></section>
      <div data-extras style="display:contents"></div>
      <section class="bloque"><h2 class="etiqueta">Entrada al grupo</h2><div class="panel">
        <button class="fila" data-a="clave">${icono('llave', 20)}<span class="crece">Clave del grupo<small>${aj?.clave_grupo ?? ruedita()}</small></span>${icono('editar', 16)}</button>
        <div class="fila">${icono('grupo', 20)}<span class="crece" id="reg">Permitir registros nuevos<small>Apágalo cuando estéis todos dentro</small></span>
          <button class="interruptor" role="switch" aria-labelledby="reg" aria-checked="${aj?.registros_abiertos ? 'true' : 'false'}" data-a="registros"></button></div>
      </div></section>
      <section class="bloque"><h2 class="etiqueta">Imágenes</h2><div class="panel">
        <button class="fila" data-a="imagenes">${icono('galeria', 20)}<span class="crece">Cuenta de Cloudinary<small>${!aj ? ruedita() : aj.imagenes_nube ? `${aj.imagenes_nube} · ${aj.imagenes_preset ?? 'sin preset'}` : 'Sin configurar: no se pueden subir fotos'}</small></span>${icono('editar', 16)}</button>
      </div></section>
      <section class="bloque"><h2 class="etiqueta">Tutoriales</h2><div class="panel">
        ${!tutos ? html`<p class="vacio">${esperar('poco')}</p>` : tutos.map((t) => html`<a class="fila" href="#/admin/tutoriales/${t.id}">${icono('editar', 20)}<span class="crece">${t.nombre}<small>${t.pantallas.length} pantallas · textos que ve todo el grupo</small></span>${icono('adelante', 16)}</a>`)}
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
      { id: 'cosas', nombre: 'Lo que ha creado y castigos', icono: icono('escudo', 18) },
      { id: 'codigo', nombre: 'Poner un código nuevo', icono: icono('llave', 18) },
      { id: 'activo', nombre: p.activo ? 'Desactivar' : 'Volver a activar', icono: icono('privado', 18) },
      { id: 'eliminar', nombre: 'Eliminar', clase: 'peligro', icono: icono('cerrar', 16) }] });
    if (que === 'cosas') { location.hash = `#/admin/moderacion/persona/${id}`; return; }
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
      if (que) await gente.refrescarTodo();
    } catch (e) { aviso(mensaje(e)); }
  }
  const alPulsar = (e) => {
    const b = e.target.closest('[data-a],[data-u]');
    if (b?.dataset.u) usuario(b.dataset.u); else acciones[b?.dataset.a]?.();
  };
  raiz.addEventListener('click', alPulsar);
  dibujar();
  pedir(sb.from('ajustes').select('*').single()).then((a) => { aj = a; dibujar(); }).catch((e) => aviso(mensaje(e)));
  tutorial.todos().then((l) => { tutos = l; dibujar(); }).catch((e) => aviso(mensaje(e)));
  const accesos = extras.appendChild(document.createElement('div'));
  accesos.style.display = 'contents';
  bajas.push(montarEnlaces(accesos));
  const notis = extras.appendChild(document.createElement('div'));
  notis.style.display = 'contents';
  bajas.push(montarAvisos(notis));
  for (const h of HERRAMIENTAS) {
    const el = extras.appendChild(document.createElement('div'));
    el.style.display = 'contents';
    h.cargar().then((m) => { if (vivo && m.montarAdmin) bajas.push(m.montarAdmin(el)); }).catch(console.warn);
  }
  bajas.push(gente.alCambiar(dibujar));
  return () => { vivo = false; bajas.forEach((f) => f()); raiz.removeEventListener('click', alPulsar); };
}
