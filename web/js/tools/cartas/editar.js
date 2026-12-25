// Crear o editar una carta, con sus claves y variantes.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { subir, fotoEditada, hayCamara } from '../../core/imagenes.js';
import { miniatura } from '../../core/gente.js';
import * as datos from './datos.js';
import { icono, gema, RAREZAS, cuando } from './carta.js';
import { pasos, sub } from './piezas.js';
import { volver } from '../../app.js';
import { boton } from '../../core/tutorial.js';
import { reemplazar } from '../../core/rutas.js';
import { esperar } from '../../core/espera.js';

const aCampo = (f) => { const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const simple = (t) => datos.palabrasDe(t).join(' ');

export function montar(raiz, id) {
  let vivo = true, local = null;
  const destino = id ? `#/cartas/${id}` : '#/cartas';
  const alVolver = (e) => { if (e.target.closest('[data-volver]')) volver(destino); };
  const mensajeSuelto = (t) => vivo && pintar(raiz, html`<div class="pagina crt-pag">${sub(id ? 'Editar carta' : 'Nueva carta')}<p class="vacio">${t}</p></div>`);
  raiz.addEventListener('click', alVolver);
  mensajeSuelto(esperar());
  (async () => {
    try {
      if (id) { const c = await datos.paraEditar(id); if (vivo) formulario(c); return; }
      await datos.refrescar();
      const k = datos.todo().castigo;
      if (k) return mensajeSuelto(`No puedes crear cartas hasta el ${cuando(k.hasta)}${k.motivo ? `. ${k.motivo}` : ''}.`);
      if (vivo) formulario(null);
    } catch (x) { mensajeSuelto(mensaje(x)); }
  })();

  function formulario(de) {
    // Desde "Crear esta carta", las palabras buscadas ya vienen como claves.
    const semilla = datos.busqueda.resultado?.resultado === 'nada'
      ? [...new Set(datos.palabrasDe(datos.busqueda.texto))].filter((p) => p.replace(/[^a-z]/g, '').length >= 3).slice(0, 8) : [];
    const s = de ? structuredClone(de) : { id: crypto.randomUUID(), nombre: '', descripcion: '', foto_url: null, rareza: 'comun', estadisticas: [], fecha: new Date().toISOString(),
      lugar: '', comunitaria: false, claves: semilla.length ? semilla.map((p) => [p]) : [[]] };
    s.claves_necesarias ??= s.claves.length;
    while (s.estadisticas.length < 4) s.estadisticas.push({ nombre: '', valor: '' });
    let blob = null, ocupado = false, tocada = false;
    pintar(raiz, html`<form class="pagina crt-pag crt-form" novalidate><header class="crt-cab"><button type="button" data-cancelar>Cancelar</button><h1 class="crt-cab-t">${de ? 'Editar carta' : 'Nueva carta'}${boton('cartas-crear', '', 'chico')}</h1><button>Guardar</button></header>
      ${!de && html`<a class="crt-rapido-ir ancho" href="#/cartas/rapido">${icono('rayo', 15)}Modo rápido: muchas cartas seguidas con el teclado</a>`}
      <div class="crt-grupo"><button type="button" class="crt-fotazo" data-foto="galeria">Foto de la carta</button><div class="${hayCamara ? 'crt-dos' : ''}">${hayCamara && html`<button type="button" class="boton secundario" data-foto="camara">${icono('camara', 18)}Cámara</button>`}<button type="button" class="boton secundario" data-foto="galeria">${icono('galeria', 18)}Galería</button></div></div>
      <label class="campo"><span>Nombre</span><input data-c="nombre" maxlength="40" value="${s.nombre}" autocomplete="off"></label>
      <label class="campo"><span>Descripción o lore</span><textarea data-c="descripcion" maxlength="180">${s.descripcion}</textarea><span class="crt-num" data-largo></span></label>
      <div class="crt-grupo"><span class="etiqueta">Rareza</span><div class="crt-rarezas" role="radiogroup" aria-label="Rareza"></div><p class="suave">Cuanto más rara, más brilla: las épicas son perladas y las legendarias y míticas llevan laminado.</p></div>
      <div class="crt-grupo"><span class="etiqueta">Estadísticas</span>${s.estadisticas.map((e, i) => html`<div class="crt-stat"><input data-e="${i}" data-k="nombre" maxlength="12" placeholder="Nombre libre" aria-label="Nombre de la estadística ${i + 1}" value="${e.nombre}" autocomplete="off"><input data-e="${i}" data-k="valor" inputmode="numeric" maxlength="3" placeholder="0–100" aria-label="Valor de la estadística ${i + 1}" value="${String(e.valor)}" autocomplete="off"></div>`)}<p class="suave">Hasta 4. Nombre libre, valor de 0 a 100.</p></div>
      <label class="campo"><span>Fecha y hora</span><input type="datetime-local" data-c="fecha" value="${aCampo(s.fecha)}"></label>
      <label class="campo"><span>Lugar</span><input data-c="lugar" maxlength="40" value="${s.lugar ?? ''}" autocomplete="off"></label>
      <div class="crt-grupo"><span class="etiqueta">Claves secretas</span><p class="suave">Cada clave admite variantes: basta con acertar una de ellas. Escribe una palabra o frase y pulsa Intro o una coma.</p><div class="crt-grupo" data-claves></div>
        <button type="button" class="boton crt-anade" data-nueva>${icono('mas', 16)}Añadir clave</button></div>
      <div class="panel crt-paso-fila"><div><b>Claves necesarias</b><small>Con menos, la verán a medias.</small></div><div data-nec></div></div>
      <div class="panel crt-paso-fila"><div><b id="crt-com">Carta comunitaria</b><small>La primera persona que la descubra la desbloquea para todo el grupo.${de?.descubierta_en && ' Ya está descubierta: no se puede cambiar.'}</small></div><button type="button" class="interruptor" role="switch" aria-labelledby="crt-com" aria-checked="${String(s.comunitaria)}" data-com ${de?.descubierta_en ? 'disabled' : ''}></button></div>
      <p class="error" role="alert" hidden></p><button class="boton principal">${de ? 'Guardar cambios' : 'Crear carta'}</button></form>`);
    const $ = (q) => raiz.querySelector(q);

    const foto = () => { const b = $('.crt-fotazo'), u = local ?? (s.foto_url && miniatura(s.foto_url, 1000)); b.classList.toggle('puesta', !!u); b.style.backgroundImage = u ? `url("${u}")` : ''; };
    const largo = () => { $('[data-largo]').textContent = `${s.descripcion.length} / 180`; };
    const rarezas = () => pintar($('.crt-rarezas'), html`${Object.entries(RAREZAS).map(([k, r]) => html`<button type="button" role="radio" aria-checked="${String(s.rareza === k)}" data-rareza="${k}">${gema(k)}${r.nombre}</button>`)}`);
    // Repinta las claves sin perder lo que haya a medio escribir en otros huecos.
    const claves = (foco, vaciar) => {
      const escrito = new Map([...raiz.querySelectorAll('.crt-variante')].map((x) => [+x.dataset.i, x.value]));
      if (vaciar !== undefined) escrito.delete(vaciar);
      pintar($('[data-claves]'), html`${s.claves.map((v, i) => html`<div class="panel crt-clave"><div>Clave ${i + 1}<small>· ${v.length === 1 ? '1 variante' : `${v.length} variantes`}</small>
        ${s.claves.length > 1 ? html`<button type="button" class="crt-quita" data-quita="${i}" aria-label="Quitar la clave ${i + 1}">${icono('borrar', 16)}</button>` : html`<span style="height:44px"></span>`}</div>
        <div class="crt-variantes">${v.map((t, j) => html`<button type="button" data-var="${i},${j}" aria-label="Quitar ${t}">${t}${icono('cerrar', 10)}</button>`)}${v.length < 12 && html`<input class="crt-variante" data-i="${i}" maxlength="40" placeholder="+ variante" value="${escrito.get(i) ?? ''}" aria-label="Nueva variante de la clave ${i + 1}" autocapitalize="none" autocomplete="off" enterkeyhint="done">`}</div></div>`)}`);
      $('[data-nueva]').hidden = s.claves.length >= 8;
      pintar($('[data-nec]'), pasos('nec', s.claves_necesarias, 1, s.claves.length, `de ${s.claves.length}`, 'claves necesarias'));
      if (foco !== undefined) $(`.crt-variante[data-i="${foco}"]`)?.focus();
    };
    foto(); largo(); rarezas(); claves();

    const error = (t) => { const e = $('.error'); e.textContent = t; e.hidden = false; e.scrollIntoView({ block: 'center' }); };
    // Apunta lo escrito en el hueco de variante. Devuelve false si no vale.
    function apuntar(i, texto, foco) {
      const nuevas = texto.split(',').map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean);
      for (const t of nuevas) {
        if (simple(t).replace(/[^a-z]/g, '').length < 3) { aviso(`«${t}» no vale: necesita al menos 3 letras.`); return false; }
        if (s.claves.some((v) => v.some((x) => simple(x) === simple(t)))) { aviso(`«${t}» ya está puesta.`); return false; }
        if (s.claves[i].length < 12) s.claves[i].push(t);
      }
      claves(foco ? i : undefined, i);
      return true;
    }
    const form = $('form');
    form.addEventListener('input', (e) => {
      const d = e.target.dataset, v = e.target.value;
      tocada = true;
      if (d.c === 'fecha') { if (v) s.fecha = new Date(v).toISOString(); } else if (d.c) s[d.c] = v;
      if (d.c === 'descripcion') largo();
      if (d.e) s.estadisticas[d.e][d.k] = v;
      if (d.i && v.includes(',')) apuntar(+d.i, v, true);
    });
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      e.preventDefault(); // Intro no envia el formulario a medias
      if (e.target.dataset.i) apuntar(+e.target.dataset.i, e.target.value, true);
    });
    form.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b || ocupado || b.type !== 'button') return;
      const d = b.dataset;
      if ('cancelar' in d) { if (!tocada || await confirmar('¿Salir sin guardar?', 'Se perderá lo que has escrito.', 'Salir')) volver(destino); return; }
      tocada = true;
      if (d.foto) {
        let f;
        try { f = await fotoEditada('carta', { origen: d.foto }); } catch (x) { return aviso(mensaje(x)); }
        if (!f || !vivo) return;
        blob = f;
        if (local) URL.revokeObjectURL(local);
        local = URL.createObjectURL(blob);
        foto();
      }
      if (d.rareza) { s.rareza = d.rareza; rarezas(); $(`[data-rareza="${d.rareza}"]`).focus({ preventScroll: true }); }
      const todas = s.claves_necesarias === s.claves.length; // por defecto hacen falta todas
      if ('nueva' in d) { s.claves.push([]); if (todas) s.claves_necesarias++; claves(s.claves.length - 1); }
      if (d.quita) {
        const i = +d.quita, huecos = [...raiz.querySelectorAll('.crt-variante')];
        huecos.forEach((x) => { const k = +x.dataset.i; if (k === i) x.value = ''; else if (k > i) x.dataset.i = k - 1; });
        s.claves.splice(i, 1); s.claves_necesarias = Math.min(s.claves_necesarias, s.claves.length); claves();
      }
      if (d.var) { const [i, j] = d.var.split(',').map(Number); s.claves[i].splice(j, 1); claves(i); }
      if (d.mm) { s.claves_necesarias = Math.min(s.claves.length, Math.max(1, s.claves_necesarias + +d.d)); claves(); $(`[data-mm][data-d="${d.d}"]`).focus({ preventScroll: true }); }
      if ('com' in d) { s.comunitaria = !s.comunitaria; b.setAttribute('aria-checked', s.comunitaria); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ocupado) return;
      $('.error').hidden = true;
      for (const [i, v] of [...raiz.querySelectorAll('.crt-variante')].map((x) => [+x.dataset.i, x.value])) if (v.trim() && !apuntar(i, v)) return;
      if (!blob && !s.foto_url) return error('Falta la foto.');
      if (!s.nombre.trim()) return error('Ponle un nombre a la carta.');
      const stats = s.estadisticas.filter((x) => x.nombre.trim() || String(x.valor).trim());
      if (stats.some((x) => !x.nombre.trim() || !/^\d{1,3}$/.test(String(x.valor).trim()) || +x.valor > 100)) return error('Cada estadística necesita un nombre y un valor de 0 a 100.');
      const vacia = s.claves.findIndex((v) => !v.length);
      if (vacia >= 0) return error(`La clave ${vacia + 1} está vacía.`);
      ocupado = true;
      const botones = raiz.querySelectorAll('button:not([type=button])');
      botones.forEach((b) => { b.disabled = true; });
      try {
        if (blob) { s.foto_url = await subir(blob); blob = null; }
        await datos.guardar({ id: s.id, nombre: s.nombre, descripcion: s.descripcion, foto_url: s.foto_url, rareza: s.rareza, fecha: s.fecha, lugar: s.lugar ?? '', comunitaria: s.comunitaria,
          claves: s.claves, claves_necesarias: s.claves_necesarias, estadisticas: stats.map((x) => ({ nombre: x.nombre, valor: +x.valor })) });
        if (!de) datos.busqueda.resultado = null;
        if (!vivo) return;
        if (de) volver(destino); else reemplazar(`#/cartas/${s.id}`);
      } catch (x) { if (vivo) error(mensaje(x)); }
      ocupado = false;
      botones.forEach((b) => { b.disabled = false; });
    });
  }
  return () => { vivo = false; raiz.removeEventListener('click', alVolver); if (local) URL.revokeObjectURL(local); };
}
