import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, acceso, mensaje, miId } from '../core/nube.js';
import { pedirDatos, confirmar, elegir, aviso } from '../core/ui.js';
import { comprimir, subir, pedirImagen } from '../core/imagenes.js';
import { VERSION } from '../config.js';
import * as gente from '../core/gente.js';
import { salir } from '../app.js';

const guardar = async (cambios) => {
  try { await pedir(sb.from('usuarios').update(cambios).eq('id', miId())); }
  catch (e) { throw e.code === '23505' ? new Error('Ya hay alguien con ese nombre.') : e; }
  await gente.refrescar();
};

export function montar(raiz) {
  let subiendo = false;
  function dibujar() {
    const yo = gente.yo();
    pintar(raiz, html`<div class="pagina">
      <header class="cabecera"><h1>Perfil</h1></header>
      <div style="display:flex;align-items:center;gap:16px">
        <button data-a="foto" aria-label="Cambiar tu foto" style="border:0;padding:0;background:none;border-radius:50%;opacity:${subiendo ? 0.5 : 1}">${gente.avatar(yo?.id, 84)}</button>
        <div style="display:flex;flex-direction:column;gap:6px;min-width:0"><h2 style="overflow-wrap:anywhere">${yo?.nombre ?? ''}</h2>
          <span class="suave">${subiendo ? 'Subiendo la foto…' : yo?.es_admin ? 'Admin del grupo' : 'Toca la foto para cambiarla'}</span></div>
      </div>
      <section class="bloque"><h2 class="etiqueta">Cuenta</h2><div class="panel">
        <button class="fila" data-a="foto">${icono('camara', 20)}<span class="crece">Foto</span>${icono('adelante', 16)}</button>
        <button class="fila" data-a="nombre">${icono('persona', 20)}<span class="crece">Nombre<small>${yo?.nombre ?? ''}</small></span>${icono('adelante', 16)}</button>
        <button class="fila" data-a="codigo">${icono('llave', 20)}<span class="crece">Cambiar código</span>${icono('adelante', 16)}</button>
      </div></section>
      <section class="bloque"><h2 class="etiqueta">App</h2><div class="panel">
        <a class="fila" href="#/instalar">${icono('movil', 20)}<span class="crece">Instalar en otro móvil</span>${icono('adelante', 16)}</a>
        ${yo?.es_admin && html`<a class="fila" href="#/admin">${icono('escudo', 20)}<span class="crece">Panel de admin<small>${gente.gente().length === 1 ? '1 persona' : `${gente.gente().length} personas`}</small></span>${icono('adelante', 16)}</a>`}
      </div></section>
      <button class="boton secundario" data-a="salir">${icono('salir', 18)}Cerrar sesión</button>
      <p class="suave" style="text-align:center">Versión ${VERSION}</p>
    </div>`);
  }

  const acciones = {
    async foto() {
      const yo = gente.yo();
      if (subiendo || !yo) return;
      if (yo.foto_url) {
        const que = await elegir({ titulo: 'Tu foto', opciones: [{ id: 'cambiar', nombre: 'Elegir otra' }, { id: 'quitar', nombre: 'Quitar la foto', clase: 'peligro' }] });
        if (!que) return;
        if (que === 'quitar') return guardar({ foto_url: null }).catch((e) => aviso(mensaje(e)));
      }
      const f = await pedirImagen();
      if (!f) return;
      subiendo = true; dibujar();
      try { await guardar({ foto_url: await subir(await comprimir(f, 800)) }); }
      catch (e) { aviso(mensaje(e)); }
      subiendo = false; dibujar();
    },
    async nombre() {
      await pedirDatos({ titulo: 'Tu nombre', texto: 'También es el que usarás para entrar.',
        campos: [{ id: 'nombre', nombre: 'Nombre', valor: gente.yo()?.nombre, max: 24 }],
        alEnviar: (d) => guardar({ nombre: d.nombre }) });
    },
    async codigo() {
      const ok = await pedirDatos({ titulo: 'Cambiar código', texto: 'Si no recuerdas el actual, el admin puede ponerte uno nuevo.',
        campos: [
          { id: 'actual', nombre: 'Código actual', tipo: 'password', codigo: true, max: 4 },
          { id: 'nuevo', nombre: 'Código nuevo', tipo: 'password', codigo: true, max: 4, auto: 'new-password' }],
        alEnviar: (d) => acceso('cambiar_codigo', d) });
      if (ok) aviso('Código cambiado.');
    },
    async salir() {
      if (await confirmar('Cerrar sesión', 'Para volver a entrar necesitarás tu nombre y tu código.', 'Cerrar sesión')) salir();
    },
  };
  const alPulsar = (e) => acciones[e.target.closest('[data-a]')?.dataset.a]?.();
  raiz.addEventListener('click', alPulsar);
  dibujar();
  const baja = gente.alCambiar(dibujar);
  return () => { baja(); raiz.removeEventListener('click', alPulsar); };
}
