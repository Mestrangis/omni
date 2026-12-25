// La parte de Tier lists del panel de admin: a partir de que desviacion un elemento es polemico y los nombres automaticos (tambien los del modo rapido de Cartas).
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, elegir, pedirDatos } from '../../core/ui.js';
import { icono } from '../../core/iconos.js';
import { sb, pedir, mensaje, funcion } from '../../core/nube.js';
import { decimal } from './datos.js';
import { ruedita } from '../../core/espera.js';

export function montarAdmin(el) {
  let n = null, ia = null, vivo = true;
  const dibujar = () => vivo && pintar(el, html`<section class="bloque"><h2 class="etiqueta">Tier lists</h2><div class="panel"><button type="button" class="fila" data-pol ${n === null ? 'disabled' : ''}>${icono('barra', 20)}
    <span class="crece">Elementos polémicos<small>${n === null ? ruedita() : `Cuando los votos se separan más de ${decimal(n, 2)} puntos de la media`}</small></span>${icono('editar', 16)}</button>
    <button type="button" class="fila" data-ia ${ia ? '' : 'disabled'}>${icono('llave', 20)}<span class="crece">Clave de Gemini<small>${!ia ? ruedita() : ia.error ?? (ia.hay ? `Puesta \u00b7 ${ia.modelo} \u00b7 ${ia.minuto} por minuto y ${ia.dia} al día` : 'Sin poner: no se pueden sugerir nombres con IA')}</small></span>${icono('editar', 16)}</button>
    <div class="fila">${icono('persona', 20)}<span class="crece" id="tl-famosos">Reconocer famosos al pegar<small>${!ia?.famosos ? ruedita() : !ia.famosos.hay ? 'Apagado: faltan las claves de Amazon' : ia.famosos.activo ? 'Solo si el texto copiado no da nombre. Envía la foto a Amazon' : 'Apagado'}</small></span>
      <button type="button" class="interruptor" role="switch" aria-labelledby="tl-famosos" aria-checked="${String(!!ia?.famosos?.activo)}" data-famosos ${ia?.famosos?.hay ? '' : 'disabled'}></button></div>
    <button type="button" class="fila" data-aws ${ia?.famosos ? '' : 'disabled'}>${icono('llave', 20)}<span class="crece">Claves de Amazon<small>${!ia?.famosos ? ruedita() : ia.famosos.hay ? `Puestas \u00b7 ${ia.famosos.region} \u00b7 confianza ${ia.famosos.confianza} % \u00b7 ${ia.famosos.dia} al día` : 'Sin poner'}</small></span>${icono('editar', 16)}</button></div></section>`);
  const ponerAws = () => { const a = ia.famosos; return pedirDatos({ titulo: 'Claves de Amazon', texto: 'De un usuario de AWS que solo tenga el permiso rekognition:RecognizeCelebrities. Se comprueban y se guardan en el servidor; nadie puede volver a leerlas.',
    campos: [{ id: 'id', nombre: 'Clave de acceso', max: 128, opcional: a.hay, ejemplo: a.hay ? 'La de ahora' : 'AKIA\u2026' }, { id: 'secreta', nombre: 'Clave secreta', tipo: 'password', max: 128, opcional: a.hay, ayuda: a.hay ? 'Déjalas vacías para seguir con las de ahora.' : '' },
      { id: 'region', nombre: 'Región', valor: a.region, max: 30 }, { id: 'confianza', nombre: 'Confianza mínima (%)', valor: a.confianza, max: 3, ayuda: 'De 80 a 100. Cuanto más alta, menos fallos.' }, { id: 'dia', nombre: 'Fotos al día', valor: a.dia, max: 5 }],
    alEnviar: async (d) => { ia = await funcion('nombres', 'configurar_famosos', { ...d, confianza: Number(d.confianza), dia: Number(d.dia) }); dibujar(); } }); };
  async function tocarAws() {
    if (!ia.famosos.hay) return ponerAws();
    const q = await elegir({ titulo: 'Claves de Amazon', opciones: [{ id: 'cambiar', nombre: 'Cambiar las claves o los límites', icono: icono('llave', 18) }, { id: 'quitar', nombre: 'Quitar las claves', clase: 'peligro', icono: icono('cerrar', 16) }] });
    if (q === 'cambiar') return ponerAws();
    if (q !== 'quitar' || !(await confirmar('¿Quitar las claves?', 'Se apagará el reconocimiento de famosos.', 'Quitar'))) return;
    try { ia = await funcion('nombres', 'quitar_famosos'); dibujar(); } catch (x) { aviso(mensaje(x)); }
  }
  async function cambiarFamosos(b) {
    b.disabled = true;
    try { ia = await funcion('nombres', 'activar_famosos', { si: !ia.famosos.activo }); } catch (x) { aviso(mensaje(x)); }
    dibujar();
  }
  const ponerIa = () => pedirDatos({ titulo: 'Clave de Gemini', texto: 'Se comprueba con Google y se guarda en el servidor. Nadie puede volver a leerla desde la app. Al pegar una imagen se envía a Google el texto que traía, y al sugerir nombres, miniaturas de las fotos.',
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
    if (e.target.closest('[data-aws]') && ia?.famosos) return tocarAws();
    if (e.target.closest('[data-famosos]') && ia?.famosos?.hay) return cambiarFamosos(e.target.closest('[data-famosos]'));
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
