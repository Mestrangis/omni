import { html, pintar } from '../core/html.js';
import { dibujo, icono } from '../core/iconos.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';
import { hace } from '../core/ui.js';
import { hayActualizacion, APK } from '../core/versiones.js';
import { logotipo } from '../core/marca.js';
import * as gente from '../core/gente.js';
import * as cache from '../core/cache.js';

const PASO = 15;
export function montar(raiz) {
  let vivo = true, resumenes = {}, feed = null, cuantas = PASO, nueva = null, fallo = false;
  const bajas = [];

  function dibujar() {
    if (!vivo) return;
    const yo = gente.yo();
    const ayer = new Date(); ayer.setDate(ayer.getDate() - 1); ayer.setHours(0, 0, 0, 0);
    const n = (feed ?? []).filter((a) => new Date(a.fecha) >= ayer && a.autor !== yo?.id).length;
    pintar(raiz, html`<div class="pagina">
      <header class="cabecera"><div class="marca" style="flex:1">${logotipo()}</div>
        <a href="#/perfil" aria-label="Tu perfil">${gente.avatar(yo?.id, 40)}</a></header>
      <div><h1>Hola${yo ? `, ${yo.nombre}` : ''}</h1>
        ${feed && html`<p class="suave" style="margin-top:8px">${n === 0 ? 'Sin novedades en el grupo desde ayer' : n === 1 ? '1 novedad en el grupo desde ayer' : `${n} novedades en el grupo desde ayer`}</p>`}</div>
      ${nueva && html`<a class="panel fila" href="${APK}" target="_blank" rel="noopener">${icono('bajar', 20)}<span class="crece"><b>Hay una versión nueva</b><small>Toca para descargar la ${nueva}</small></span></a>`}
      <section class="bloque"><h2 class="etiqueta">Herramientas</h2><div class="lanzador">
        ${HERRAMIENTAS.map((h) => html`<a class="panel ficha" href="#/${h.ruta}"><span class="signo" style="background:${h.color}">${dibujo(h.icono, 24, true)}</span>
          ${resumenes[h.id]?.novedad && html`<em>${resumenes[h.id].novedad}</em>`}<span><b>${h.nombre}</b><span class="suave">${resumenes[h.id]?.texto ?? ''}</span></span></a>`)}
      </div></section>
      <section class="bloque"><h2 class="etiqueta">Actividad del grupo</h2><div class="panel">
        ${feed?.slice(0, cuantas).map((a) => html`<a class="fila" href="${a.enlace}">${gente.avatar(a.autor, 36)}<span class="crece"><span><b>${gente.nombreDe(a.autor)}</b> ${a.texto}</span><small>${hace(a.fecha)}</small></span></a>`)}
        ${feed && !feed.length && html`<p class="vacio">Aquí saldrá lo que vaya pasando en el grupo.</p>`}
        ${!feed && html`<p class="vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando…'}</p>`}
      </div>${feed?.length > cuantas && html`<button class="boton fantasma" data-mas>Ver más</button>`}</section>
    </div>`);
  }
  raiz.addEventListener('click', alPulsar);
  function alPulsar(e) { if (e.target.closest('[data-mas]')) { cuantas += PASO; dibujar(); } }

  async function refrescar() {
    const r = await Promise.allSettled(HERRAMIENTAS.map(async (h) => {
      const m = await h.cargar();
      return { id: h.id, resumen: await m.resumen?.(), actividad: (await m.actividad?.()) ?? [] };
    }));
    const bien = r.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    fallo = bien.length < r.length;
    if (bien.length) {
      for (const x of bien) resumenes[x.id] = x.resumen;
      feed = bien.flatMap((x) => x.actividad).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
      if (!fallo) cache.guardar('inicio', { resumenes, feed });
    }
    dibujar();
  }

  (async () => {
    const g = await cache.leer('inicio');
    if (g) ({ resumenes, feed } = g);
    dibujar();
    // Las entradas de las herramientas se cargan a la vez; los avisos de cambios se agrupan en un solo refresco.
    const mods = await Promise.all(HERRAMIENTAS.map((h) => h.cargar().catch(() => null)));
    if (!vivo) return;
    let t = 0;
    const pronto = () => { clearTimeout(t); t = setTimeout(() => { if (vivo) refrescar(); }, 400); };
    bajas.push(() => clearTimeout(t));
    for (const m of mods) if (m?.escucharCambios) bajas.push(m.escucharCambios(pronto));
    refrescar();
    nueva = await hayActualizacion();
    if (nueva) dibujar();
  })();
  bajas.push(gente.alCambiar(dibujar));
  return () => { vivo = false; raiz.removeEventListener('click', alPulsar); bajas.forEach((f) => f()); };
}
