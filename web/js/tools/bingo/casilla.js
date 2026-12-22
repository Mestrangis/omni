// Escribir una casilla del carton: a mano o partiendo de una idea del bote ("Dame una idea"), que se puede cambiar.
import { html, crear } from '../../core/html.js';
import { abrirCapa } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { normal } from '../juegos/motor.js';
import * as datos from './datos.js';
import { icono } from './piezas.js';

const MAX = 40;
let ideas = null, pidiendo = null;
export const cargarIdeas = () => (pidiendo ??= datos.frases().then((l) => { ideas = l; return l; }).finally(() => { setTimeout(() => { pidiendo = null; }, 60000); }));
// Una al azar que no este ya en el carton ni se acabe de proponer. Las que menos han salido tienen el doble de papeletas.
export function idea(usadas, dichas = new Set()) {
  const no = new Set(usadas.filter(Boolean).map(normal)), libres = (ideas ?? []).filter((x) => !no.has(normal(x.texto)));
  let l = libres.filter((x) => !dichas.has(x.id));
  if (!l.length) { dichas.clear(); l = libres; }
  if (!l.length) return null;
  const pocas = Math.min(...l.map((x) => x.noches)), bombo = l.flatMap((x) => (x.noches === pocas ? [x, x] : [x])), x = bombo[Math.floor(Math.random() * bombo.length)];
  dichas.add(x.id);
  return x;
}

// partida(): la de ahora. guardar(casillas): la guarda y deja partida() al dia.
export function escribirCasilla(i, { partida, u, guardar }) {
  let donde = i, elegida = null, ocupado = false;
  const dichas = new Set(), textos = () => datos.textos(partida(), u);
  const el = crear(html`<div class="velo oscura"><form class="hoja bg-hoja" role="dialog" aria-modal="true" aria-label="Escribir una casilla"><div class="bg bg-casilla">
    <div class="bg-de"><b class="crece" data-cual></b><button type="button" class="bg-cuadro" data-vaciar aria-label="Vaciar la casilla">${icono('papelera', 16)}</button></div>
    <input class="bg-campo" name="t" maxlength="${MAX}" autocomplete="off" enterkeyhint="done" placeholder="Algo que pueda pasar esta noche" aria-label="Qué puede pasar">
    <small data-ayuda></small>
    <button type="button" class="bg-boton dos" data-idea>${icono('chispas', 20)}<span>Dame una idea</span></button>
    <button class="bg-boton" data-guardar></button></div>
    <button type="button" class="boton fantasma" data-cerrar>Cerrar</button></form></div>`);
  const $ = (s) => el.querySelector(s), $t = $('[name=t]');
  const capa = abrirCapa(el);
  const siguiente = () => { const l = textos(), n = l.length; for (let k = 1; k < n; k++) if (!l[(donde + k) % n]) return (donde + k) % n; return -1; };
  const ayuda = (t = '', mal = false) => { $('[data-ayuda]').textContent = t || ($t.value ? `Quedan ${MAX - $t.value.length} letras.` : `Máximo ${MAX} letras.`); $('[data-ayuda]').classList.toggle('mal', mal); };
  function ir(k) {
    donde = k; elegida = null; dichas.clear();
    $t.value = textos()[k] ?? '';
    $('[data-cual]').textContent = `Casilla ${k + 1}`;
    $('[data-vaciar]').hidden = !$t.value;
    $('[data-guardar]').textContent = siguiente() < 0 ? 'Guardar' : 'Guardar y seguir';
    $('[data-idea] span').textContent = 'Dame una idea';
    ayuda();
  }
  async function poner(texto) {
    if (ocupado) return;
    ocupado = $('[data-guardar]').disabled = true;
    try {
      await guardar([{ i: donde, texto, id: elegida?.texto === texto ? elegida.id : null }]);
      const s = texto ? siguiente() : -1;
      if (s < 0) capa.cerrar(); else { ir(s); $t.focus(); }
    } catch (e) { ayuda(mensaje(e), true); }
    ocupado = $('[data-guardar]').disabled = false;
  }
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = $t.value.trim().replace(/\s+/g, ' ');
    if (!t) { ayuda('Escribe algo o pide una idea.', true); return $t.focus(); }
    if (t === textos()[donde]) { const s = siguiente(); return s < 0 ? capa.cerrar() : ir(s); }
    poner(t);
  });
  el.addEventListener('input', () => ayuda());
  el.addEventListener('click', async (e) => {
    if (e.target === el || e.target.closest('[data-cerrar]')) return capa.cerrar();
    if (e.target.closest('[data-vaciar]')) return poner('');
    if (!e.target.closest('[data-idea]')) return;
    try { if (!ideas) await cargarIdeas(); } catch (x) { return ayuda(mensaje(x), true); }
    const x = idea(textos().filter((_, k) => k !== donde), dichas);
    if (!x) return ayuda('No quedan ideas que no tengas ya. Escribe la tuya.', true);
    elegida = x;
    $t.value = x.texto;
    $('[data-idea] span').textContent = 'Otra idea';
    ayuda();
  });
  ir(i);
  cargarIdeas().catch(() => {});
  $t.focus();
}
