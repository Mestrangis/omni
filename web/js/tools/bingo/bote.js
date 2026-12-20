// Bote de frases de Bingo, sobre el motor de botes de Juegos. Cada uno ve las suyas y el total; el admin, todas (y fusiona o borra).
import { html, pintar } from '../../core/html.js';
import { aviso, elegir, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import { hueco, porLotes } from '../../core/lista.js';
import { volver } from '../../app.js';
import { pila } from '../../core/rutas.js';
import { totales, quitar, fusionar } from '../juegos/datos.js';
import { meterEnBote, normal, parejas } from '../juegos/motor.js';
import * as datos from './datos.js';
import { icono, cabecera, cara } from './piezas.js';

const MAX = 40, AYUDA = `Algo que pueda pasar una noche. Máximo ${MAX} letras.`;
export function montar(raiz) {
  const origen = ['#/admin', '#/bingo/nueva'].includes(pila.at(-2)) ? pila.at(-2) : '#/bingo';
  let vivo = true, l = null, tot = null, ocupado = false, ver = 'todas', buscado = '', fundiendo = null;
  const admin = () => !!gente.yo()?.es_admin;
  pintar(raiz, html`<div class="pagina bg">${cabecera('Bote de frases')}
    <form class="bg-meter"><input class="bg-campo" name="t" maxlength="${MAX}" autocomplete="off" placeholder="Escribe una frase nueva…" aria-label="Frase nueva"><button class="bg-boton" aria-label="Meter en el bote">${icono('mas', 20)}</button>
      <small data-quedan>${AYUDA}</small></form>
    <div data-h="filtros"></div><div data-h="nota"></div><section class="bg-sec"><h2></h2><div class="bg-frases"></div><p class="bg-texto"></p></section></div>`);
  const $ = (s) => raiz.querySelector(s), filtros = hueco($('[data-h=filtros]')), nota = hueco($('[data-h=nota]'));
  const barra = (e) => html`<span class="bg-veces"><i><u style="width:${e.noches ? Math.round((e.pasadas / e.noches) * 100) : 0}%"></u></i>${e.noches ? `pasó ${e.pasadas} de ${e.noches} ${e.noches === 1 ? 'noche' : 'noches'}` : 'aún no ha salido'}</span>`;
  const lista = porLotes($('.bg-frases'), { lote: 30, paso: 15, clave: (e) => e.clave ?? e.id, plantilla: (e) => html`<div class="bg-frase${fundiendo?.id === e.id ? ' marcada' : ''}">${admin() && cara(e.autor, 30)}
    ${admin() ? html`<button type="button" class="crece" data-e="${e.id}"><b>${e.texto}</b>${barra(e)}</button>` : html`<span class="crece"><b>${e.texto}</b>${barra(e)}</span>`}
    ${!fundiendo && html`<button type="button" class="bg-cuadro" data-quitar="${e.id}" aria-label="Quitar ${e.texto}">${icono('papelera', 16)}</button>`}</div>` });
  function dibujar() {
    if (!vivo) return;
    const mias = l?.filter((e) => e.autor === miId()) ?? [], pares = admin() && l ? parejas(l) : [];
    if (ver === 'repes' && !pares.length) ver = 'todas';
    filtros(admin() && l && html`<div class="bg-chips" role="tablist">${[['todas', 'Todas', l.length], ['mias', 'Mías', mias.length], ['repes', 'Posibles repetidas', pares.length]].filter(([k, , c]) => k !== 'repes' || c)
      .map(([k, t, c]) => html`<button type="button" role="tab" data-ver="${k}" aria-selected="${String(k === ver)}">${t} · ${c}</button>`)}</div>
      <label class="bg-buscar">${icono('buscar', 18)}<input data-buscar placeholder="Buscar frase…" autocomplete="off" aria-label="Buscar frase"></label>`);
    const $b = $('[data-buscar]');
    if ($b && $b.value !== buscado) $b.value = buscado;
    nota(fundiendo && html`<div class="bg-nota"><span class="crece"><b>Fusionar «${fundiendo.texto}»</b><small>Toca la que se queda. Esta se quita.</small></span><button type="button" data-cancelar>Cancelar</button></div>`);
    $('section h2').textContent = admin() ? 'En el bote' : `Las que has metido tú${l ? ` · ${l.length}` : ''}`;
    const q = normal(buscado);
    const base = ver === 'mias' ? mias : ver === 'repes' ? pares.flatMap(([a, b], i) => [{ ...a, clave: `${i}a` }, { ...b, clave: `${i}b` }]) : l ?? [];
    lista.poner(q ? base.filter((e) => e.n.includes(q)) : base);
    $('section > p').textContent = !l ? 'Cargando…' : admin() ? (l.length ? '' : 'Todavía no hay ninguna.')
      : `${l.length ? '' : 'Ninguna todavía. '}${tot ? `Hay ${tot.bingo} en el bote entre todos. ` : ''}Los demás no ven las tuyas hasta que salen en un cartón.`;
  }
  const cargar = async () => {
    try {
      const [f, t] = await Promise.all([datos.frases(), totales()]);
      l = f.map((e) => ({ ...e, n: normal(e.texto) })); tot = t;
      dibujar();
    } catch (e) { if (vivo) aviso(mensaje(e)); }
  };
  const contar = () => { const i = $('[name=t]'); $('[data-quedan]').textContent = i.value ? `Quedan ${MAX - i.value.length} letras.` : AYUDA; };
  const enviar = async (e) => {
    e.preventDefault();
    const i = e.target.t, t = i.value.trim();
    if (!t || ocupado) return;
    ocupado = true;
    try {
      const ha = await meterEnBote('bingo', t);
      if (ha) aviso('Frase al bote.');
      if (ha !== null && vivo) { i.value = ''; contar(); }
      await cargar();
    } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; if (vivo) i.focus(); }
  };
  const escribir = (e) => {
    if (e.target.name === 't') contar();
    if (e.target.matches('[data-buscar]')) { buscado = e.target.value; dibujar(); }
  };
  const borrar = async (x) => {
    if (!(await confirmar('Quitar del bote', `«${x.texto}» no volverá a salir. Las partidas ya repartidas no cambian.`, 'Quitar', { oscura: true }))) return;
    await quitar(x.id);
    await cargar();
  };
  const pulsar = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const t = b.dataset;
    try {
      if ('volver' in t) return volver(origen);
      if ('cancelar' in t) { fundiendo = null; return dibujar(); }
      if (t.ver) { ver = t.ver; return dibujar(); }
      if (t.quitar) return await borrar(l.find((x) => x.id === t.quitar));
      if (!t.e) return;
      const x = l.find((y) => y.id === t.e);
      if (fundiendo) {
        const de = fundiendo;
        if (de.id !== x.id) {
          if (!(await confirmar('Fusionar', `Se queda «${x.texto}» y se quita «${de.texto}».`, 'Fusionar', { oscura: true, peligro: false }))) return;
          await fusionar(x.id, de.id);
        }
        fundiendo = null;
        dibujar();
        return await cargar();
      }
      const que = await elegir({ titulo: x.texto, texto: `La metió ${x.autor ? gente.nombreDe(x.autor) : 'alguien que ya no está'}.`, oscura: true,
        opciones: [{ id: 'fusionar', nombre: 'Fusionar con otra' }, { id: 'borrar', nombre: 'Quitar del bote', clase: 'peligro' }] });
      if (que === 'fusionar') { fundiendo = x; dibujar(); }
      if (que === 'borrar') await borrar(x);
    } catch (y) { aviso(mensaje(y)); }
  };
  raiz.addEventListener('submit', enviar);
  raiz.addEventListener('input', escribir);
  raiz.addEventListener('click', pulsar);
  dibujar();
  cargar();
  const baja = gente.alCambiar(dibujar);
  return () => { vivo = false; baja(); lista.fin(); raiz.removeEventListener('submit', enviar); raiz.removeEventListener('input', escribir); raiz.removeEventListener('click', pulsar); };
}
