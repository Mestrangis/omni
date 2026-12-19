// La parte de Tier lists del panel de admin: a partir de que desviacion un elemento es polemico y la IA que sugiere nombres.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, elegir, pedirDatos } from '../../core/ui.js';
import { icono } from '../../core/iconos.js';
import { sb, pedir, mensaje, funcion } from '../../core/nube.js';
import { decimal } from './datos.js';

export function montarAdmin(el) {
  let n = null, ia = null, vivo = true;
  const dibujar = () => vivo && pintar(el, html`<section class="bloque"><h2 class="etiqueta">Tier lists</h2><div class="panel"><button type="button" class="fila" data-pol ${n === null ? 'disabled' : ''}>${icono('barra', 20)}
    <span class="crece">Elementos polémicos<small>${n === null ? 'Cargando\u2026' : `Cuando los votos se separan más de ${decimal(n, 2)} puntos de la media`}</small></span>${icono('editar', 16)}</button>
    <button type="button" class="fila" data-ia ${ia ? '' : 'disabled'}>${icono('llave', 20)}<span class="crece">Clave de Gemini<small>${!ia ? 'Cargando\u2026' : ia.error ?? (ia.hay ? `Puesta \u00b7 ${ia.modelo} \u00b7 ${ia.minuto} por minuto y ${ia.dia} al día` : 'Sin poner: no se pueden sugerir nombres con IA')}</small></span>${icono('editar', 16)}</button></div></section>`);
  const ponerIa = () => pedirDatos({ titulo: 'Clave de Gemini', texto: 'Se comprueba con Google y se guarda en el servidor. Nadie puede volver a leerla desde la app. Al sugerir nombres se envían a Google miniaturas de las fotos.',
    campos: [{ id: 'clave', nombre: ia.hay ? 'Clave nueva' : 'Clave', tipo: 'password', auto: 'off', max: 200, opcional: ia.hay, ayuda: ia.hay ? 'Déjala vacía para seguir con la de ahora.' : '' },
      { id: 'modelo', nombre: 'Modelo', valor: ia.modelo }, { id: 'minuto', nombre: 'Peticiones por minuto', valor: ia.minuto, max: 4 }, { id: 'dia', nombre: 'Peticiones al día', valor: ia.dia, max: 6, ayuda: 'Cada petición lleva hasta 6 fotos. Ponlas por debajo de los límites de tu proyecto de Google.' }],
    alEnviar: async (d) => { ia = await funcion('nombres', 'configurar', { ...d, minuto: Number(d.minuto), dia: Number(d.dia) }); dibujar(); } });
  async function tocarIa() {
    if (!ia.hay) return ponerIa();
    const q = await elegir({ titulo: 'Clave de Gemini', opciones: [{ id: 'cambiar', nombre: 'Cambiar la clave o los límites', icono: icono('llave', 18) }, { id: 'quitar', nombre: 'Quitar la clave', clase: 'peligro', icono: icono('cerrar', 16) }] });
    if (q === 'cambiar') return ponerIa();
    if (q !== 'quitar' || !(await confirmar('¿Quitar la clave?', 'El botón de sugerir nombres desaparecerá para todos.', 'Quitar'))) return;
    try { ia = await funcion('nombres', 'quitar'); dibujar(); } catch (x) { aviso(mensaje(x)); }
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-ia]') && ia && !ia.error) return tocarIa();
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
  funcion('nombres', 'estado').then((r) => { ia = r; dibujar(); }, (x) => { ia = { error: mensaje(x) }; dibujar(); });
  return () => { vivo = false; el.removeEventListener('click', pulsar); };
}
