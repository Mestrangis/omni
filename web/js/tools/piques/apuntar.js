// Apuntar un resultado (o corregirlo): juego, 1 contra 1 o parejas, quien contra quien y marcador, con lo que gana o pierde cada uno.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, fecha as decirFecha, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { gente } from '../../core/gente.js';
import { hueco } from '../../core/lista.js';
import { atras, reemplazar, volver } from '../../core/rutas.js';
import * as datos from './datos.js';
import { calcular } from './elo.js';
import { icono, cabecera, cara, caras, cambio, deJuego, quien, equipo, elegirPersona, pantalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

const RECORDADO = 'piques-juego';
const local = (d) => { const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const VACIO = { a: 'Lado rojo', b: 'Lado azul' };

export function montar(raiz, { juego = null, duelo = null }) {
  let f = null, h = null, ocupado = false;
  // f: { juego, n: 1 | 2 por lado, a: [ids o null], b: [...], pa, pb, fecha: '' (ahora) o fecha, nota }
  function armar() {
    const l = datos.todos();
    if (!l) { if (!raiz.firstChild) pintar(raiz, html`<div class="pagina pq">${cabecera('Apuntar resultado')}<p class="pq-texto">${esperar()}</p></div>`); return; }
    const d = duelo && datos.duelo(duelo);
    if (duelo && (!d || !datos.puede(d))) { aviso(d ? 'Solo puede cambiarlo quien lo apuntó, en las primeras 24 horas.' : 'Ese duelo ya no existe.'); return reemplazar('#/piques'); }
    if (!l.length) return reemplazar('#/piques/nuevo');
    let antes = null;
    try { antes = localStorage.getItem(RECORDADO); } catch { /* sin almacenamiento */ }
    const j = [juego, antes, datos.duelosDe()[0]?.juego].find((x) => x && datos.juego(x)) ?? l[0].id;
    f = d ? { juego: d.juego, n: d.a.length, a: [...d.a], b: [...d.b], pa: d.pa, pb: d.pb, fecha: d.fecha, nota: d.nota } : { juego: j, n: 1, a: [miId()], b: [null], pa: 0, pb: 0, fecha: '', nota: '' };
    const lado = (k) => html`<div class="pq-lado ${k}"><div data-h="${k}"></div><div class="pq-marcador"><button type="button" data-menos="${k}" aria-label="Quitar uno a ${VACIO[k].toLowerCase()}">${icono('menos', 16)}</button>
      <input name="p${k}" inputmode="numeric" maxlength="3" autocomplete="off" value="${f[`p${k}`]}" aria-label="Marcador del ${VACIO[k].toLowerCase()}"><button type="button" data-mas="${k}" aria-label="Sumar uno a ${VACIO[k].toLowerCase()}">${icono('mas', 16)}</button></div></div>`;
    pintar(raiz, html`<div class="pagina pq pq-apuntar">${cabecera(duelo ? 'Corregir duelo' : 'Apuntar resultado')}
      <div data-h="juegos"></div><div data-h="modo"></div><div data-h="repetir"></div>
      <div class="pq-lados">${lado('a')}<span class="pq-vs">VS</span>${lado('b')}</div>
      <div data-h="cambio" class="pq-preve" role="status"></div>
      <div class="pq-extra"><label class="pq-tecla">${icono('fecha', 16)}<span data-h="fecha"></span><input type="datetime-local" name="fecha" aria-label="Fecha del duelo" max="${local(Date.now())}" value="${local(f.fecha || Date.now())}"></label>
        <label class="pq-tecla nota">${icono('nota', 16)}<input name="nota" maxlength="200" autocomplete="off" placeholder="Añadir nota" aria-label="Nota" value="${f.nota}"></label></div>
      <footer data-h="pie"></footer></div>`);
    h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
  }
  const listo = () => [...f.a, ...f.b].every(Boolean);
  // Con quien se ha jugado hace menos va primero.
  function sugeridos() {
    const l = [], puestos = new Set([...f.a, ...f.b]), mete = (u) => { if (!puestos.has(u) && !l.includes(u) && gente().some((p) => p.id === u && p.activo)) l.push(u); };
    for (const d of datos.duelosDe(f.juego)) { d.a.forEach(mete); d.b.forEach(mete); }
    gente().forEach((p) => mete(p.id));
    return l;
  }
  function repetibles() {
    const vistos = new Set(), l = [], activo = (u) => gente().some((p) => p.id === u && p.activo);
    const mios = datos.duelosDe(f.juego);
    for (const d of mios.length ? mios : datos.duelosDe()) {
      const k = [[...d.a].sort().join(), [...d.b].sort().join()].sort().join('|');
      if (vistos.has(k) || ![...d.a, ...d.b].every(activo)) continue;
      vistos.add(k);
      if (l.push(d) === 8) break;
    }
    return l;
  }
  // El duelo, metido en su sitio del historial del juego.
  function prever() {
    const id = duelo ?? '~', orig = duelo && datos.duelo(duelo), ahora = new Date().toISOString();
    const este = { ...f, id, fecha: f.fecha || ahora, creado_en: orig?.creado_en ?? ahora };
    return calcular([...datos.duelosDe(f.juego).filter((d) => d.id !== id), este]).cambios.get(id);
  }
  function dibujar() {
    if (!f) armar();
    if (!f) return;
    if (!datos.juego(f.juego)) f.juego = datos.todos()[0]?.id;
    if (!f.juego) return;
    const sug = sugeridos();
    h.juegos(html`<div class="pq-chips" role="radiogroup" aria-label="Juego">${datos.todos().map((j) => html`<button type="button" role="radio" data-juego="${j.id}" aria-checked="${String(j.id === f.juego)}" style="--c:${j.color}">${deJuego(j.icono, 18)}${j.nombre}</button>`)}</div>`);
    h.modo(html`<div class="pq-seg" role="radiogroup" aria-label="Cuántos juegan">${[[1, '1 contra 1'], [2, 'Parejas']].map(([n, t]) => html`<button type="button" role="radio" data-n="${n}" aria-checked="${String(n === f.n)}">${t}</button>`)}</div>`);
    const rep = duelo ? [] : repetibles();
    h.repetir(rep.length > 0 && html`<div class="pq-sec"><span>Repetir</span><div class="pq-repetir">${rep.map((d) => html`<button type="button" data-repite="${d.id}">${caras([...d.a, ...d.b], 22)}${equipo(d.a)} vs ${equipo(d.b)}</button>`)}</div></div>`);
    for (const k of ['a', 'b']) {
      h[k](html`<div class="puestos">${f[k].map((u, i) => html`<button type="button" data-puesto="${k}${i}" aria-label="${u ? `${quien(u)}. Cambiar` : `Elegir a alguien para el ${VACIO[k].toLowerCase()}`}">${u ? cara(u, f.n === 1 ? 70 : 54, k === 'a' ? 'roja' : 'azul') : html`<span class="pq-hueco" style="--t:${f.n === 1 ? 70 : 54}px">${icono('mas', 22)}</span>`}<b>${u ? quien(u) : 'Elegir'}</b></button>`)}</div>
        <div class="sugeridos">${sug.slice(0, 3).map((u) => html`<button type="button" data-pon="${k}" data-u="${u}" aria-label="Poner a ${quien(u)}">${cara(u, 30)}</button>`)}</div>`);
    }
    const c = listo() ? prever() : null;
    h.cambio(c ? html`<span class="a">${equipo(f.a)} ${cambio(c[0])}</span><i>·</i><span class="b">${equipo(f.b)} ${cambio(c[1])}</span>` : html`<small>Elige quién juega y verás los puntos que se mueven.</small>`);
    h.fecha(f.fecha ? decirFecha(f.fecha) : 'Ahora');
    h.pie(html`<button type="button" class="pq-boton" data-guardar ${ocupado || !listo() ? 'disabled' : ''}>${ocupado ? 'Guardando…' : 'Guardar'}</button>`);
  }
  const marcador = (k, v) => { f[`p${k}`] = Math.max(0, Math.min(999, v)); raiz.querySelector(`[name=p${k}]`).value = f[`p${k}`]; };
  // Pone a alguien en un puesto; si ya estaba en otro, se cambian.
  function poner(k, i, u) {
    for (const q of ['a', 'b']) { const x = f[q].indexOf(u); if (x >= 0) f[q][x] = f[k][i]; }
    f[k][i] = u;
  }
  async function guardar() {
    if (!f.pa && !f.pb && !(await confirmar('Empate a cero', 'No has puesto marcador. ¿Lo guardas como un empate 0 – 0?', 'Guardar empate', { peligro: false }))) return;
    const { juego: j, a, b, pa, pb, nota } = f, rey = datos.juego(j).ranking[0]?.u;
    ocupado = true; dibujar();
    try {
      await datos.guardarDuelo(duelo, { juego: j, a, b, pa, pb, nota, fecha: f.fecha ? new Date(f.fecha).toISOString() : null });
      try { localStorage.setItem(RECORDADO, j); } catch { /* sin almacenamiento */ }
      vibrar(25);
      const nuevo = datos.juego(j)?.ranking[0]?.u;
      aviso(nuevo && nuevo !== rey ? `${duelo ? 'Corregido' : 'Apuntado'}. ${nuevo === miId() ? 'Ahora mandas tú' : `Ahora manda ${quien(nuevo)}`}.` : duelo ? 'Corregido. Puntos recalculados.' : 'Apuntado.');
      atrasA(j);
    } catch (e) { aviso(mensaje(e)); ocupado = false; dibujar(); }
  }
  const atrasA = (j) => { if (location.hash.startsWith('#/piques/')) volver(`#/piques/${j}`); };
  const pulsar = async (e) => {
    const t = e.target.closest('button')?.dataset;
    if (!t || !f || ocupado) return;
    if ('guardar' in t) return guardar();
    if (t.juego) f.juego = t.juego;
    if (t.n && +t.n !== f.n) { f.n = +t.n; for (const k of ['a', 'b']) f[k] = f.n === 1 ? [f[k].find(Boolean) ?? null] : [f[k][0], null]; }
    if (t.repite) { const d = datos.duelo(t.repite); if (d) { f.n = d.a.length; f.a = [...d.a]; f.b = [...d.b]; } }
    if (t.mas) marcador(t.mas, f[`p${t.mas}`] + 1);
    if (t.menos) marcador(t.menos, f[`p${t.menos}`] - 1);
    if (t.pon) { const i = f[t.pon].indexOf(null); poner(t.pon, i < 0 ? f.n - 1 : i, t.u); }
    if (t.puesto) { const [k, i] = t.puesto, u = await elegirPersona(VACIO[k], [f[k][i]]); if (u) poner(k, +i, u); }
    dibujar();
  };
  const escribir = (e) => {
    const { name: n, value: v } = e.target;
    if (!f) return;
    if (n === 'pa' || n === 'pb') { f[n] = Math.min(999, +v.replace(/\D/g, '') || 0); if (v !== '' && String(f[n]) !== v) e.target.value = f[n]; }
    if (n === 'nota') f.nota = v;
    if (n === 'fecha') f.fecha = v ? new Date(v).toISOString() : '';
    dibujar();
  };
  const enfocar = (e) => { if (/^p[ab]$/.test(e.target.name)) e.target.select(); };
  const soltar = (e) => { if (/^p[ab]$/.test(e.target.name)) e.target.value = f[e.target.name]; };
  const abrirFecha = (e) => { if (e.target.name === 'fecha') try { e.target.showPicker(); } catch { /* se abre solo */ } };
  const oidos = [['input', escribir], ['focusin', enfocar], ['focusout', soltar], ['click', abrirFecha]];
  oidos.forEach(([n, g]) => raiz.addEventListener(n, g));
  const fin = pantalla(raiz, dibujar, pulsar, () => atras('#/piques', '#/piques'));
  return () => { fin(); oidos.forEach(([n, g]) => raiz.removeEventListener(n, g)); };
}
