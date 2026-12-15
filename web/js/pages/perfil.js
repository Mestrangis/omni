import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, acceso, mensaje, miId } from '../core/nube.js';
import { pedirDatos, confirmar, aviso, elegir, Icono } from '../core/ui.js';
import { subir, fotoEditada } from '../core/imagenes.js';
import { VERSION } from '../config.js';
import * as gente from '../core/gente.js';
import { salir, fijadas } from '../app.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { dibujo } from '../core/iconos.js';

const guardar = async (cambios) => {
  try { await pedir(sb.from('usuarios').update(cambios).eq('id', miId())); }
  catch (e) { throw e.code === '23505' ? new Error('Ya hay alguien con ese nombre.') : e; }
  await gente.refrescar();
};

export function montar(raiz) {
  let subiendo = false, claro = null; // claro: que icono esta puesto (solo en la app de Android)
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
      <section class="bloque"><h2 class="etiqueta">Tu color</h2>
        <p class="suave" style="margin:0">Es el tuyo en la ruleta, los sorteos y los equipos. Los que ya tiene alguien no se pueden elegir.</p>
        <div class="colores-perfil" role="radiogroup" aria-label="Tu color">${gente.PALETA_PERSONAS.map((c) => {
          const de = gente.gente().find((p) => p.activo && p.id !== yo?.id && p.color === c);
          return html`<button type="button" role="radio" data-color="${c}" aria-checked="${String(yo?.color === c)}" ${de ? 'disabled' : ''}
            aria-label="${de ? `${c}, lo tiene ${de.nombre}` : c}" style="background:${c}">${de && html`<span style="color:${gente.tintaSobre(c)}">${gente.iniciales(de.nombre)}</span>`}</button>`;
        })}</div></section>
      <section class="bloque"><h2 class="etiqueta">Fijadas en la barra</h2>
        <p class="suave" style="margin:0 0 10px">Hasta 3 herramientas entre Inicio y Perfil. Todas siguen en el inicio.</p>
        <div class="panel">${HERRAMIENTAS.map((h) => {
          const si = fijadas().some((f) => f.id === h.id);
          return html`<button class="fila" data-fijar="${h.id}" role="switch" aria-checked="${String(si)}">${dibujo(h.icono, 20, true)}<span class="crece">${h.nombre}</span><span class="interruptor" aria-checked="${String(si)}" aria-hidden="true"></span></button>`;
        })}</div></section>
      <section class="bloque"><h2 class="etiqueta">Ajustes</h2><div class="panel">
        ${claro !== null && html`<button class="fila" data-a="icono">${icono('galeria', 20)}<span class="crece">Icono de la app<small>${claro ? 'Claro' : 'Oscuro'}</small></span>${icono('adelante', 16)}</button>`}
        <a class="fila" href="#/instalar">${icono('movil', 20)}<span class="crece">Instalar en otro móvil</span>${icono('adelante', 16)}</a>
        ${yo?.es_admin && html`<a class="fila" href="#/admin">${icono('escudo', 20)}<span class="crece">Panel de admin<small>${gente.gente().length === 1 ? '1 persona' : `${gente.gente().length} personas`}</small></span>${icono('adelante', 16)}</a>`}
      </div></section>
      <button class="boton secundario" data-a="salir">${icono('salir', 18)}Cerrar sesión</button>
      <p class="suave" style="text-align:center">Putedex · versión ${VERSION}</p>
    </div>`);
  }

  const acciones = {
    async foto() {
      const yo = gente.yo();
      if (subiendo || !yo) return;
      let f;
      try { f = await fotoEditada('perfil', { quitar: !!yo.foto_url }); } catch (e) { return aviso(mensaje(e)); }
      if (!f) return;
      if (f === 'quitar') return guardar({ foto_url: null }).catch((e) => aviso(mensaje(e)));
      subiendo = true; dibujar();
      try { await guardar({ foto_url: await subir(f) }); }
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
    async icono() {
      const que = await elegir({ titulo: 'Icono de la app', texto: 'Al cambiarlo se cierra la app: vuelve a abrirla. El icono nuevo puede tardar unos segundos en verse. Si el acceso directo desaparece de la pantalla de inicio, vuelve a ponerlo desde la lista de aplicaciones.',
        opciones: [['oscuro', 'Oscuro'], ['claro', 'Claro']].map(([id, n]) => ({ id, nombre: `${n}${(id === 'claro') === claro ? ' (el de ahora)' : ''}` })) });
      if (!que || (que === 'claro') === claro) return;
      try { ({ claro } = await Icono.poner({ claro: que === 'claro' })); dibujar(); }
      catch (e) { aviso(mensaje(e)); }
    },
    async salir() {
      if (await confirmar('Cerrar sesión', 'Para volver a entrar necesitarás tu nombre y tu código.', 'Cerrar sesión')) salir();
    },
  };
  const alPulsar = (e) => {
    const fj = e.target.closest('[data-fijar]');
    if (fj) {
      const ids = fijadas().map((h) => h.id), id = fj.dataset.fijar;
      if (!ids.includes(id) && ids.length >= 3) return aviso('Ya hay 3 fijadas: quita una antes.');
      const nuevas = ids.includes(id) ? ids.filter((x) => x !== id) : HERRAMIENTAS.map((h) => h.id).filter((x) => x === id || ids.includes(x));
      return guardar({ barra: nuevas }).catch((x) => aviso(mensaje(x)));
    }
    const c = e.target.closest('[data-color]');
    if (c && !c.disabled && c.dataset.color !== gente.yo()?.color) return guardar({ color: c.dataset.color }).catch((x) => aviso(mensaje(x)));
    acciones[e.target.closest('[data-a]')?.dataset.a]?.();
  };
  raiz.addEventListener('click', alPulsar);
  dibujar();
  Icono?.leer().then((r) => { claro = r.claro; dibujar(); }, () => {});
  const baja = gente.alCambiar(dibujar);
  return () => { baja(); raiz.removeEventListener('click', alPulsar); };
}
