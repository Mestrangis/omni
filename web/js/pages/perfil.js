import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, acceso, mensaje, miId } from '../core/nube.js';
import { pedirDatos, confirmar, aviso, elegir, Icono } from '../core/ui.js';
import * as tema from '../core/tema.js';
import { subir, fotoEditada } from '../core/imagenes.js';
import { VERSION } from '../config.js';
import * as gente from '../core/gente.js';
import { salir, fijadas } from '../app.js';
import { ICONOS_APP } from '../core/iconos-app.js';

const guardar = async (cambios) => {
  try { await pedir(sb.from('usuarios').update(cambios).eq('id', miId())); }
  catch (e) { throw e.code === '23505' ? new Error('Ya hay alguien con ese nombre.') : e; }
  await gente.refrescar();
};

export function montar(raiz, partes = []) {
  // Subpantallas de Ajustes: #/perfil/barra y #/perfil/icono.
  if (partes[0] === 'barra' || partes[0] === 'icono') {
    let fin = null, vivo = true;
    import('./ajustes.js').then((m) => { if (vivo) fin = m.montar(raiz, partes[0]); });
    return () => { vivo = false; fin?.(); };
  }
  let subiendo = false, icono_ = null; // que icono esta puesto (solo en la app de Android)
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
      <section class="bloque"><h2 class="etiqueta">Ajustes</h2><div class="panel">
        <button class="fila" data-a="tema">${icono('ver', 20)}<span class="crece">Apariencia<small>${tema.MODOS.find(([m]) => m === tema.modo())[1]}</small></span>${icono('adelante', 16)}</button>
        <a class="fila" href="#/perfil/barra">${icono('barra', 20)}<span class="crece">Fijadas en la barra<small>${fijadas().map((h) => h.nombre).join(', ') || 'Ninguna'}</small></span>${icono('adelante', 16)}</a>
        ${icono_ !== null && html`<a class="fila" href="#/perfil/icono">${icono('galeria', 20)}<span class="crece">Icono de la app<small>${ICONOS_APP.find((v) => v.id === icono_)?.nombre ?? 'Oscuro'}</small></span>${icono('adelante', 16)}</a>`}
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
    async salir() {
      if (await confirmar('Cerrar sesión', 'Para volver a entrar necesitarás tu nombre y tu código.', 'Cerrar sesión')) salir();
    },
  };
  acciones.tema = async () => {
    const m = await elegir({ titulo: 'Apariencia', texto: 'Afecta a este dispositivo. Contadores, Azar, Juegos y Porras mantienen su estilo.',
      opciones: tema.MODOS.map(([id, nombre]) => ({ id, nombre: id === tema.modo() ? `${nombre} (ahora)` : nombre })) });
    if (m) { tema.poner(m); dibujar(); }
  };
  const alPulsar = (e) => {
    const c = e.target.closest('[data-color]');
    if (c && !c.disabled && c.dataset.color !== gente.yo()?.color) return guardar({ color: c.dataset.color }).catch((x) => aviso(mensaje(x)));
    acciones[e.target.closest('[data-a]')?.dataset.a]?.();
  };
  raiz.addEventListener('click', alPulsar);
  dibujar();
  Icono?.leer().then((r) => { icono_ = r.nombre ?? (r.claro ? 'claro' : 'oscuro'); dibujar(); }, () => {});
  const baja = gente.alCambiar(dibujar);
  return () => { baja(); raiz.removeEventListener('click', alPulsar); };
}
