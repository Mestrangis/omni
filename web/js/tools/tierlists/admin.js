// La parte de Tier lists del panel de admin: a partir de que desviacion un elemento es polemico, los elementos quitados que aun se pueden recuperar y los nombres automaticos (tambien los del modo rapido de Cartas).
import { html, pintar, crear } from '../../core/html.js';
import { abrirCapa, aviso, confirmar, elegir, enviar, hace, pedirDatos } from '../../core/ui.js';
import { avatar, miniatura, persona, nombreDe } from '../../core/gente.js';
import { icono } from '../../core/iconos.js';
import { sb, pedir, mensaje, funcion } from '../../core/nube.js';
import { decimal } from './datos.js';
import { ruedita } from '../../core/espera.js';

export function montarAdmin(el) {
  let n = null, ia = null, vivo = true;
  const dibujar = () => vivo && pintar(el, html`<section class="bloque"><h2 class="etiqueta">Tier lists</h2><div class="panel"><button type="button" class="fila" data-pol ${n === null ? 'disabled' : ''}>${icono('barra', 20)}
    <span class="crece">Elementos polémicos<small>${n === null ? ruedita() : `Cuando los votos se separan más de ${decimal(n, 2)} puntos de la media`}</small></span>${icono('editar', 16)}</button>
    <button type="button" class="fila" data-frases>${icono('nota', 20)}<span class="crece">Frases de Coincidencias<small>Lo que sale bajo las caras, según el porcentaje</small></span>${icono('editar', 16)}</button>
    <button type="button" class="fila" data-quitados>${icono('borrar', 20)}<span class="crece">Elementos quitados<small>Se pueden recuperar durante 7 días, con sus votos</small></span>${icono('adelante', 14)}</button>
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
  // Una frase por linea en cada tramo. Solo se guardan los tramos que se hayan tocado.
  async function editarFrases() {
    let l;
    try { l = await pedir(sb.rpc('tier_frases_lista')); } catch (x) { return aviso(mensaje(x)); }
    if (!vivo) return;
    const hasta = (i) => (l[i].tramo === 100 ? 'Idénticos: 100 %' : `De ${l[i].tramo} a ${l[i + 1].tramo - 1} %`), limpia = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
    const caja = crear(html`<div class="velo"><form class="hoja" role="dialog" aria-modal="true" aria-label="Frases de Coincidencias"><h2>Frases de Coincidencias</h2>
      <p>Una por línea, de 90 letras como mucho. Donde pongas {nombre} sale el de la otra persona. A cada pareja le toca siempre la misma en cada tier list; 50 % es como con cualquiera.</p>
      ${l.map((x, i) => html`<label class="campo"><span>${hasta(i)}</span><textarea name="t${x.tramo}" rows="6" maxlength="2800" required>${x.frases.join('\n')}</textarea></label>`)}
      <p class="error" role="alert" hidden></p><button class="boton principal">Guardar</button><button type="button" class="boton fantasma" data-cerrar>Cancelar</button></form></div>`), capa = abrirCapa(caja);
    caja.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) capa.cerrar(); });
    enviar(caja.querySelector('form'), async (d) => {
      const van = l.map((x, i) => ({ ...x, i, textos: limpia(d[`t${x.tramo}`]) })).filter((x) => x.textos.join('\n') !== x.frases.join('\n'));
      for (const x of van) {
        const larga = x.textos.find((t) => [...t].length > 90);
        if (larga || !x.textos.length) throw new Error(`${hasta(x.i)}: ${larga ? `«${larga.slice(0, 30)}…» pasa de 90 letras.` : 'deja al menos una frase.'}`);
      }
      for (const x of van) await pedir(sb.rpc('tier_frases_guardar', { cual: x.tramo, textos: x.textos }));
      capa.cerrar();
      if (van.length) aviso('Frases guardadas');
    });
  }
  // Lo quitado en los ultimos 7 dias. Al recuperarlo vuelve a la lista con los votos de quien siga en la app.
  async function verQuitados() {
    let l;
    try { l = await pedir(sb.rpc('tier_papelera_lista')); } catch (x) { return aviso(mensaje(x)); }
    if (!vivo) return;
    const caja = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Elementos quitados"></section></div>`), capa = abrirCapa(caja);
    const nombre = (x) => persona(x.usuario)?.nombre ?? (x.nombre || 'Sin nombre'), votos = (n) => (n === 1 ? '1 voto' : `${n} votos`);
    const queda = (x) => { const h = Math.max(1, Math.round((new Date(x.hasta) - Date.now()) / 36e5)); return h < 48 ? `${h} h` : `${Math.round(h / 24)} días`; };
    const pon = () => pintar(caja.firstElementChild, html`<h2>Elementos quitados</h2><p>${l.length ? 'Toca uno para devolverlo a su tier list, con sus votos.' : 'No hay ninguno de los últimos 7 días.'}</p>
      <div>${l.map((x) => html`<button type="button" class="fila" data-e="${x.id}">${x.usuario ? avatar(x.usuario, 44) : x.foto_url && html`<img class="mod-mini" src="${miniatura(x.foto_url, 120)}" alt="" loading="lazy">`}
        <span class="crece"><b>${nombre(x)}</b><small>${x.lista} · ${votos(x.votos)}</small><small>${x.por ? `Lo quitó ${nombreDe(x.por)}` : 'Quitado'} ${hace(x.en)} · quedan ${queda(x)}</small></span>${icono('deshacer', 18)}</button>`)}</div>
      <button type="button" class="boton fantasma" data-cerrar>Cerrar</button>`);
    pon();
    caja.addEventListener('click', async (e) => {
      if (e.target === caja || e.target.closest('[data-cerrar]')) return capa.cerrar();
      const b = e.target.closest('[data-e]'), x = b && l.find((k) => k.id === b.dataset.e);
      if (!x || !(await confirmar(`¿Recuperar «${nombre(x)}»?`, `Vuelve a «${x.lista}» con ${votos(x.votos)}, para todos.`, 'Recuperar', { peligro: false }))) return;
      b.disabled = true;
      try {
        const r = await pedir(sb.rpc('tier_papelera_recuperar', { e: x.id }));
        l = l.filter((k) => k !== x); pon();
        aviso(`Recuperado con ${votos(r.votos)}${r.perdidos ? `. ${r.perdidos === 1 ? 'Otro no se ha podido' : `Otros ${r.perdidos} no se han podido`} recuperar` : ''}`);
      } catch (z) { b.disabled = false; aviso(mensaje(z)); }
    });
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-quitados]')) return verQuitados();
    if (e.target.closest('[data-frases]')) return editarFrases();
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
