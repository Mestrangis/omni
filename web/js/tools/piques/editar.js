// Crear un juego o editarlo (quien lo creo o el admin): nombre, icono, color y reglas.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { hueco } from '../../core/lista.js';
import { volver } from '../../app.js';
import { irAPestana, reemplazar } from '../../core/rutas.js';
import * as datos from './datos.js';
import { cabecera, deJuego, JUEGOS, COLORES, pantalla } from './piezas.js';

export function montar(raiz, id = null) {
  let f = null, ocupado = false, h = null;
  function armar() {
    const j = id && datos.juego(id);
    if (id && !j) { if (datos.todos()) reemplazar('#/piques'); return; }
    if (j && !datos.gestiona(j)) return reemplazar(`#/piques/${id}`);
    const usados = new Set(datos.todos()?.map((x) => x.color)), libre = COLORES.find(([, c]) => !usados.has(c)) ?? COLORES[0];
    f = j ? { nombre: j.nombre, icono: j.icono, color: j.color, reglas: j.reglas } : { nombre: '', icono: 'mando', color: libre[1], reglas: '' };
    pintar(raiz, html`<div class="pagina pq pq-form">${cabecera(id ? 'Editar juego' : 'Juego nuevo')}
      <div class="pq-muestra" data-h="muestra"></div>
      <label class="pq-sec"><span>Nombre</span><input class="pq-campo" name="nombre" maxlength="24" autocomplete="off" placeholder="FIFA, mus, dardos…" value="${f.nombre}"></label>
      <div class="pq-sec"><span>Icono</span><div data-h="iconos"></div></div>
      <div class="pq-sec"><span>Color</span><div data-h="colores"></div></div>
      <label class="pq-sec"><span>Reglas</span><textarea class="pq-campo" name="reglas" maxlength="2000" rows="5" placeholder="Opcional. Cómo se juega, qué vale y qué no.">${f.reglas}</textarea></label>
      <footer data-h="pie"></footer></div>`);
    h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
  }
  function dibujar() {
    if (!f) armar();
    if (!f) return;
    h.muestra(html`<span class="corte" style="--c:${f.color}">${deJuego(f.icono, 40)}</span><b>${f.nombre.trim() || 'Nombre'}</b>`);
    h.iconos(html`<div class="pq-iconos" role="radiogroup" aria-label="Icono">${Object.entries(JUEGOS).map(([k, [n]]) => html`<button type="button" role="radio" data-icono="${k}" aria-checked="${String(k === f.icono)}" aria-label="${n}">${deJuego(k, 26)}</button>`)}</div>`);
    h.colores(html`<div class="pq-colores" role="radiogroup" aria-label="Color">${COLORES.map(([n, c]) => html`<button type="button" role="radio" data-color="${c}" aria-checked="${String(c === f.color)}" aria-label="${n}" style="background:${c}"></button>`)}</div>`);
    h.pie(html`<button type="button" class="pq-boton" data-guardar ${ocupado || !f.nombre.trim() ? 'disabled' : ''}>${ocupado ? 'Guardando…' : id ? 'Guardar' : 'Crear juego'}</button>${id && html`<button type="button" class="pq-nada" data-borrar>Borrar este juego</button>`}`);
  }
  async function hacer(g) {
    ocupado = true; dibujar();
    try { await g(); } catch (e) { aviso(mensaje(e)); ocupado = false; dibujar(); }
  }
  const pulsar = async (e) => {
    const t = e.target.closest('button')?.dataset;
    if (!t || ocupado) return;
    if (t.icono) f.icono = t.icono;
    if (t.color) f.color = t.color;
    if ('guardar' in t) return hacer(async () => { const r = await datos.guardarJuego(id, f); if (id) volver(`#/piques/${r}`); else reemplazar(`#/piques/${r}`); });
    if ('borrar' in t) {
      const n = datos.duelosDe(id).length;
      if (await confirmar(`Borrar ${f.nombre}`, `Se borra para todos, con su ranking${n ? ` y ${n === 1 ? 'su duelo' : `sus ${n} duelos`}` : ''}. No se puede recuperar.`, 'Borrar')) hacer(async () => { await datos.borrarJuego(id); irAPestana('#/piques', '#/piques'); });
      return;
    }
    dibujar();
  };
  const escribir = (e) => { if (f && e.target.name in f) { f[e.target.name] = e.target.value; dibujar(); } };
  raiz.addEventListener('input', escribir);
  const fin = pantalla(raiz, dibujar, pulsar, () => volver(id ? `#/piques/${id}` : '#/piques'));
  return () => { fin(); raiz.removeEventListener('input', escribir); };
}
