// Panel de admin: accesos directos del lanzador. Crear, editar, borrar, ordenar y elegir quien los ve.
import { html, pintar, crear } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { mensaje } from '../core/nube.js';
import { abrirCapa, aviso, campo, confirmar, enviar } from '../core/ui.js';
import { fotoEditada, subir } from '../core/imagenes.js';
import { reordenable } from '../core/arrastrar.js';
import { selector } from '../core/selector.js';
import * as gente from '../core/gente.js';
import * as enlaces from '../core/enlaces.js';
import { baldosa } from '../tools/baldosas.js';

const web = (u) => u.replace(/^https:\/\//, '').replace(/\/$/, '');
const quien = (e) => (e.para_todos ? 'Todos' : !e.personas.length ? 'Nadie todavía' : e.personas.length === 1 ? 'Solo 1 persona' : `Solo ${e.personas.length} personas`);

export function montarEnlaces(raiz) {
  let l = null, vivo = true;
  function dibujar() {
    if (!vivo) return;
    pintar(raiz, html`<section class="bloque"><h2 class="etiqueta">Accesos directos</h2><div class="panel"><div class="ini-orden enl-lista">
      ${!l ? html`<p class="vacio">Cargando…</p>` : l.map((e) => html`<div data-enlace="${e.id}"><span class="asa" role="img" aria-label="Arrastra para mover ${e.nombre}">${icono('asa', 20)}</span>
        <button type="button" class="enl-fila" data-editar-enlace="${e.id}">${baldosa(e, 40)}<span class="crece"><b>${e.nombre}</b><small>${quien(e)} · ${web(e.url)}</small></span>${icono('editar', 16)}</button></div>`)}</div>
      ${l && html`<button type="button" class="fila" data-nuevo-enlace>${icono('mas', 20)}<span class="crece">Añadir acceso<small>Una web que se abre desde el inicio</small></span></button>`}</div></section>`);
  }
  const cargar = async () => { l = await enlaces.todos(); dibujar(); };

  function editar(e) {
    const d = { color: '#1E1F22', icono_url: null, para_todos: true, ...e }, si = new Set(e?.personas ?? []);
    const el = crear(html`<div class="velo"><form class="hoja" role="dialog" aria-modal="true" aria-label="${e ? `Editar ${e.nombre}` : 'Nuevo acceso'}"><h2>${e ? 'Editar acceso' : 'Nuevo acceso'}</h2>
      <button type="button" class="enl-icono" data-icono><span data-baldosa></span><span class="crece"><b>Icono</b><small data-dato>Toca para cambiarlo</small></span></button>
      ${campo({ id: 'nombre', nombre: 'Nombre', valor: e?.nombre, max: 20 })}
      ${campo({ id: 'url', nombre: 'Dirección', tipo: 'url', valor: e?.url, max: 500, ejemplo: 'https://' })}
      ${campo({ id: 'color', nombre: 'Color de fondo', tipo: 'color', valor: d.color })}
      <div class="enl-quien"><span class="crece" id="enl-todos"><b>Lo ve todo el grupo</b><small>Apágalo para elegir quién lo ve</small></span>
        <button type="button" class="interruptor" role="switch" aria-labelledby="enl-todos" data-todos></button></div><div data-personas></div>
      <p class="error" role="alert" hidden></p><button class="boton principal">Guardar</button>
      ${e && html`<button type="button" class="boton fantasma" data-borrar>Borrar acceso</button>`}<button type="button" class="boton fantasma" data-cerrar>Cancelar</button></form></div>`);
    const $ = (q) => el.querySelector(q), form = $('form');
    const ver = () => {
      pintar($('[data-baldosa]'), baldosa({ ...d, id: '', nombre: form.elements.nombre.value }, 60));
      $('[data-todos]').setAttribute('aria-checked', String(d.para_todos));
      pintar($('[data-personas]'), d.para_todos ? '' : s.pintar());
    };
    const s = selector({ personas: () => gente.gente().filter((p) => p.activo || si.has(p.id)).map((p) => p.id), si, cambia: () => ver() });
    let subiendo = false;
    async function ponerIcono() {
      if (subiendo) return;
      try {
        const f = await fotoEditada('enlace', { quitar: !!d.icono_url });
        if (!f) return;
        if (f === 'quitar') d.icono_url = null;
        else { subiendo = true; $('[data-dato]').textContent = 'Subiendo…'; d.icono_url = await subir(f); }
        ver();
      } catch (x) { aviso(mensaje(x)); } finally { subiendo = false; $('[data-dato]').textContent = 'Toca para cambiarlo'; }
    }
    ver();
    const capa = abrirCapa(el);
    form.addEventListener('input', (x) => { if (x.target.name === 'color') d.color = x.target.value; if (x.target.name) ver(); });
    el.addEventListener('click', async (x) => {
      if (x.target === el || x.target.closest('[data-cerrar]')) return capa.cerrar();
      if (s.pulsar(x)) return;
      if (x.target.closest('[data-icono]')) return ponerIcono();
      if (x.target.closest('[data-todos]')) { d.para_todos = !d.para_todos; return ver(); }
      if (x.target.closest('[data-borrar]') && (await confirmar(`Borrar ${e.nombre}`, 'Desaparece del inicio de todos. La web no se toca.', 'Borrar'))) {
        try { await enlaces.borrar(e.id); capa.cerrar(); await cargar(); } catch (z) { aviso(mensaje(z)); }
      }
    });
    enviar(form, async (f) => {
      if (subiendo) throw new Error('Espera a que suba el icono.');
      if (!/^https:\/\/[^\s/?#@]+\.[^\s/?#@]+([/?#]\S*)?$/i.test(f.url.trim())) throw new Error('La dirección tiene que empezar por https://');
      await enlaces.guardar({ ...(e && { id: e.id }), nombre: f.nombre.trim(), url: f.url.trim().replace(/^https/i, 'https'), color: d.color, icono_url: d.icono_url, para_todos: d.para_todos, personas: [...si] });
      capa.cerrar();
      await cargar().catch((x) => aviso(mensaje(x)));
    });
  }
  const alPulsar = (x) => {
    const b = x.target.closest('[data-editar-enlace]');
    if (b) editar(l.find((e) => e.id === b.dataset.editarEnlace)); else if (x.target.closest('[data-nuevo-enlace]')) editar(null);
  };
  raiz.addEventListener('click', alPulsar);
  const coger = reordenable(raiz, '[data-enlace]', (desde, hasta) => {
    const antes = l;
    l = [...l];
    l.splice(hasta, 0, ...l.splice(desde, 1));
    dibujar();
    enlaces.ordenar(l.map((e) => e.id)).catch((x) => { l = antes; dibujar(); aviso(mensaje(x)); });
  }, { asa: '.asa' });
  dibujar();
  cargar().catch((x) => aviso(mensaje(x)));
  return () => { vivo = false; coger.fin(); raiz.removeEventListener('click', alPulsar); };
}
