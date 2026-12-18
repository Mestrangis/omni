// Selector de personas, igual en toda la app: todo el grupo, nadie, grupos guardados y contador.
// Uso: const s = selector({ personas: () => ids, si: Set, cambia: redibujar, fijo: (id) => bool, cara: (id) => html });
// s.pintar() da el HTML y s.pulsar(evento) devuelve true si el toque era suyo. "si" (un Set o una funcion que lo da) se
// modifica en el sitio y despues se llama a cambia(). Con "fijo", esa persona no se puede quitar ("motivo" dice por que).
// fila: caras en una sola linea; soloBarra: sin caras, cuando la pantalla ya tiene su propia lista.
import { html } from './html.js';
import { sb, pedir, miId, mensaje } from './nube.js';
import { avatar, nombreDe } from './gente.js';
import { aviso, confirmar, elegir, pedirDatos } from './ui.js';
import * as cache from './cache.js';

let grupos = null, deQuien = null, serie = 0;
async function refrescar() {
  const yo = miId(), l = await pedir(sb.from('gente_grupos').select('*').order('nombre'));
  if (yo !== miId()) return;
  grupos = l; deQuien = yo;
  cache.guardar('gente-grupos', grupos);
}

export function selector({ personas, si: elegidas, cambia = () => {}, fijo = () => false, cara = (u) => avatar(u, 48, true), fila = false, soloBarra = false,
  motivo = (u) => (u === miId() ? 'Tú participas siempre.' : `A ${nombreDe(u)} no se le puede quitar.`) }) {
  const n = ++serie, si = { has: (u) => lista().has(u), add: (u) => lista().add(u), delete: (u) => lista().delete(u) };
  const lista = () => (typeof elegidas === 'function' ? elegidas() : elegidas);
  // Si solo cambian los grupos guardados se repinta el selector, no la pantalla (para no cortar a quien escribe).
  const caja = () => document.querySelector(`[data-sg-caja="${n}"]`);
  const repintar = () => { const c = caja(); if (c) c.outerHTML = String(pintar()); };
  if (deQuien !== miId()) grupos = null;
  const validos = (g) => g.miembros.filter((u) => personas().includes(u));
  const elegidos = () => personas().filter((u) => si.has(u));
  const poner = (ids) => {
    const l = new Set(ids);
    if (ids.length && !personas().some((u) => l.has(u))) return;
    for (const u of personas()) if (l.has(u) || (si.has(u) && fijo(u))) si.add(u); else si.delete(u);
    cambia();
  };
  const igual = (g) => { const v = validos(g).filter((u) => !fijo(u)), e = elegidos().filter((u) => !fijo(u)); return v.length > 0 && v.length === e.length && v.every((u) => si.has(u)); };

  const guardar = async () => {
    const miembros = elegidos();
    if (!miembros.length) return aviso('Marca a alguien antes de guardar.');
    if (await pedirDatos({ titulo: 'Guardar selección', texto: miembros.length === 1 ? '1 persona' : `${miembros.length} personas`,
      campos: [{ id: 'nombre', nombre: 'Nombre', ejemplo: 'Los del fútbol', max: 40 }],
      alEnviar: async (d) => {
        if (!d.nombre.trim()) throw new Error('Ponle un nombre.');
        await pedir(sb.from('gente_grupos').insert({ nombre: d.nombre.trim(), miembros }));
        await refrescar();
      } })) { aviso('Selección guardada'); repintar(); }
  };
  const opciones = async (g) => {
    const que = await elegir({ titulo: g.nombre, texto: g.miembros.map(nombreDe).join(', '), opciones: [
      { id: 'nombre', nombre: 'Cambiar el nombre' }, { id: 'gente', nombre: 'Guardar con la selección actual' },
      { id: 'compartir', nombre: g.compartido ? 'Dejar de compartir' : 'Compartir con todo el grupo' }, { id: 'borrar', nombre: 'Borrar', clase: 'peligro' }] });
    if (!que) return;
    const cambiar = (d) => pedir(sb.from('gente_grupos').update(d).eq('id', g.id));
    try {
      if (que === 'nombre') {
        if (!await pedirDatos({ titulo: 'Cambiar el nombre', campos: [{ id: 'nombre', nombre: 'Nombre', valor: g.nombre, max: 40 }],
          alEnviar: async (d) => { if (!d.nombre.trim()) throw new Error('Ponle un nombre.'); await cambiar({ nombre: d.nombre.trim() }); } })) return;
      } else if (que === 'gente') {
        if (!elegidos().length) return aviso('Marca a alguien antes de guardar.');
        await cambiar({ miembros: elegidos() });
      } else if (que === 'compartir') await cambiar({ compartido: !g.compartido });
      else {
        if (!await confirmar('¿Borrar el grupo guardado?', `«${g.nombre}» dejará de salir${g.compartido ? ' para todos' : ''}.`, 'Borrar')) return;
        await pedir(sb.from('gente_grupos').delete().eq('id', g.id));
      }
      await refrescar();
      repintar();
    } catch (x) { aviso(mensaje(x)); }
  };

  (async () => {
    try {
      if (!grupos) { const g = await cache.leer('gente-grupos'); if (g && !grupos) { grupos = g; repintar(); } }
      const antes = JSON.stringify(grupos);
      await refrescar();
      if (JSON.stringify(grupos) !== antes) repintar();
    } catch (x) { console.warn(x); }
  })();

  function pintar() {
    const l = personas();
    return html`<div class="sel" data-sg-caja="${n}"><div class="sel-barra"><button type="button" data-sg="todos">Todo el grupo</button><button type="button" data-sg="nadie">Nadie</button>
        <span role="status">${elegidos().length} de ${l.length} seleccionados</span></div>
      <div class="sel-grupos">${(grupos ?? []).filter((g) => g.creador === miId() || validos(g).length).map((g) => html`<span class="sel-grupo${igual(g) ? ' si' : ''}"><button type="button" data-sg-grupo="${g.id}" aria-pressed="${String(igual(g))}">${g.nombre}</button>${g.creador === miId() && html`<button type="button" data-sg-editar="${g.id}" aria-label="Opciones de ${g.nombre}">···</button>`}</span>`)}
        <button type="button" class="sel-guardar" data-sg="guardar">Guardar selección</button></div>
      ${!soloBarra && html`<div class="sel-gente${fila ? ' fila' : ''}">${l.map((u) => html`<button type="button" data-sg-quien="${u}" aria-pressed="${String(si.has(u))}">${cara(u)}<b>${u === miId() ? 'Tú' : nombreDe(u)}</b></button>`)}</div>`}</div>`;
}
  return {
    pintar,
    pulsar: (e) => {
      const b = e.target.closest('[data-sg], [data-sg-grupo], [data-sg-editar], [data-sg-quien]');
      if (!b || b.closest('[data-sg-caja]')?.dataset.sgCaja !== String(n)) return false; // puede haber dos en una pantalla
      const { sg, sgGrupo, sgEditar, sgQuien: u } = b.dataset, g = grupos?.find((x) => x.id === (sgGrupo ?? sgEditar));
      if (sg === 'todos') poner(personas());
      else if (sg === 'nadie') poner([]);
      else if (sg === 'guardar') guardar();
      else if (sgGrupo) { if (g) poner(g.miembros); }
      else if (sgEditar) { if (g) opciones(g); }
      else if (si.has(u) && fijo(u)) aviso(motivo(u));
      else {
        const x = caja()?.querySelector('.sel-gente.fila')?.scrollLeft;
        if (!si.delete(u)) si.add(u);
        cambia();
        if (x) { const f = caja()?.querySelector('.sel-gente.fila'); if (f) f.scrollLeft = x; }
      }
      return true;
    },
  };
}
