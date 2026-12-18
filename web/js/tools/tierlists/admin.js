// La parte de Tier lists del panel de admin: a partir de que desviacion un elemento es polemico.
import { html, pintar } from '../../core/html.js';
import { aviso, pedirDatos } from '../../core/ui.js';
import { icono } from '../../core/iconos.js';
import { sb, pedir, mensaje } from '../../core/nube.js';
import { decimal } from './datos.js';

export function montarAdmin(el) {
  let n = null, vivo = true;
  const dibujar = () => vivo && pintar(el, html`<section class="bloque"><h2 class="etiqueta">Tier lists</h2><div class="panel"><button type="button" class="fila" data-pol ${n === null ? 'disabled' : ''}>${icono('barra', 20)}
    <span class="crece">Elementos polémicos<small>${n === null ? 'Cargando\u2026' : `Cuando los votos se separan más de ${decimal(n, 2)} puntos de la media`}</small></span>${icono('editar', 16)}</button></div></section>`);
  const pulsar = (e) => {
    if (!e.target.closest('[data-pol]') || n === null) return;
    pedirDatos({ titulo: 'Elementos polémicos', texto: 'Un elemento es polémico si la desviación típica de sus votos pasa de este número. Cada tier es un punto.',
      campos: [{ id: 'v', nombre: 'Desviación', valor: decimal(n, 2), max: 5, ayuda: 'Entre 0,1 y 9. Cuanto más baja, más polémicos.' }],
      alEnviar: async (d) => {
        const v = Number(d.v.trim().replace(',', '.'));
        if (!(v >= 0.1 && v <= 9)) throw new Error('Pon un número entre 0,1 y 9.');
        n = Number((await pedir(sb.from('ajustes').update({ tier_polemico: Math.round(v * 100) / 100 }).eq('id', 1).select('tier_polemico').single())).tier_polemico);
        dibujar();
      } });
  };
  el.addEventListener('click', pulsar);
  dibujar();
  pedir(sb.from('ajustes').select('tier_polemico').single()).then((a) => { n = Number(a.tier_polemico); dibujar(); }).catch((x) => vivo && aviso(mensaje(x)));
  return () => { vivo = false; el.removeEventListener('click', pulsar); };
}
