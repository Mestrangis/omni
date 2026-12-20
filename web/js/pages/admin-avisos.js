// Panel de admin: mandar un aviso a quien quiera, la hora del aviso diario de cartas y la cuenta de OneSignal.
import { html, pintar, crear } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { sb, pedir, funcion, mensaje } from '../core/nube.js';
import { abrirCapa, aviso, campo, confirmar, elegir, enviar, pedirDatos } from '../core/ui.js';
import { selector } from '../core/selector.js';
import * as gente from '../core/gente.js';
import { REPO } from '../config.js';

const [duena, repo] = REPO.split('/');
const WEB = `https://${duena.toLowerCase()}.github.io/${repo}/`; // a donde llevan los avisos de la web
const alas = (h) => `${String(h).padStart(2, '0')}:00`;

export function montarAvisos(raiz) {
  let e = null, hora = null, vivo = true;
  function dibujar() {
    if (!vivo) return;
    pintar(raiz, html`<section class="bloque"><h2 class="etiqueta">Notificaciones</h2><div class="panel">
      <button type="button" class="fila" data-mandar>${icono('campana', 20)}<span class="crece">Enviar un aviso<small>A todo el grupo o a quien elijas</small></span>${icono('adelante', 16)}</button>
      <button type="button" class="fila" data-hora>${icono('cartas', 20)}<span class="crece">Aviso de cartas nuevas<small>${hora === null ? 'Cargando…' : `Una vez al día, desde las ${alas(hora)}`}</small></span>${icono('editar', 16)}</button>
      <button type="button" class="fila" data-cuenta>${icono('llave', 20)}<span class="crece">Cuenta de OneSignal<small>${!e ? 'Cargando…' : !e.hay ? 'Sin configurar: no llegan notificaciones' : e.dispositivos === 1 ? 'Conectada · 1 dispositivo' : `Conectada · ${e.dispositivos} dispositivos`}</small></span>${icono('editar', 16)}</button>
    </div></section>`);
  }
  function mandar() {
    const ids = gente.gente().filter((p) => p.activo).map((p) => p.id), si = new Set(ids);
    const el = crear(html`<div class="velo"><form class="hoja" role="dialog" aria-modal="true" aria-label="Enviar un aviso"><h2>Enviar un aviso</h2>
      ${campo({ id: 'titulo', nombre: 'Título', max: 60 })}
      <label class="campo"><span>Texto</span><textarea name="texto" maxlength="400" rows="4" required></textarea></label>
      <div data-personas></div>
      <p class="error" role="alert" hidden></p><button class="boton principal">Enviar</button><button type="button" class="boton fantasma" data-cerrar>Cancelar</button></form></div>`);
    const ver = () => pintar(el.querySelector('[data-personas]'), s.pintar());
    const s = selector({ personas: () => ids, si, cambia: ver });
    ver();
    const capa = abrirCapa(el);
    el.addEventListener('click', (x) => {
      if (x.target.closest('[data-cerrar]')) capa.cerrar(); else s.pulsar(x);
    });
    enviar(el.querySelector('form'), async (f) => {
      if (!si.size) throw new Error('Elige al menos a una persona.');
      const n = await pedir(sb.rpc('avisos_admin_enviar', { titulo: f.titulo, texto: f.texto, personas: si.size === ids.length ? null : [...si] }));
      capa.cerrar();
      aviso(n === 1 ? 'Aviso enviado a 1 persona' : `Aviso enviado a ${n} personas`);
    });
  }
  async function cuenta() {
    if (!e) return;
    if (e.hay) {
      const que = await elegir({ titulo: 'Cuenta de OneSignal', opciones: [{ id: 'cambiar', nombre: 'Cambiar el App ID o la clave', icono: icono('editar', 18) }, { id: 'quitar', nombre: 'Desconectar', clase: 'peligro', icono: icono('cerrar', 16) }] });
      if (que === 'quitar' && (await confirmar('Desconectar OneSignal', 'Nadie recibirá notificaciones hasta que vuelvas a conectarla.', 'Desconectar'))) e = await funcion('push', 'quitar');
      if (que !== 'cambiar') return dibujar();
    }
    await pedirDatos({ titulo: 'Cuenta de OneSignal', texto: 'En OneSignal, entra en tu app y abre Settings > Keys & IDs.',
      campos: [{ id: 'app', nombre: 'App ID', valor: e.app, max: 40 }, { id: 'clave', nombre: 'App API Key', max: 200, tipo: 'password', opcional: e.hay, ayuda: e.hay ? 'Déjala vacía para seguir con la que hay.' : 'Se guarda en el servidor y no se vuelve a enseñar.' }],
      alEnviar: async (d) => { e = await funcion('push', 'configurar', { app: d.app, clave: d.clave, web: WEB }); } });
    dibujar();
  }
  const ponerHora = () => hora !== null && pedirDatos({ titulo: 'Aviso de cartas nuevas', texto: 'Sale una vez al día, solo si hay cartas nuevas y sin decir cuáles.',
    campos: [{ id: 'hora', nombre: 'Hora', tipo: 'time', valor: alas(hora), ayuda: 'Solo cuenta la hora, sin los minutos.' }],
    alEnviar: async (d) => {
      const h = Number(d.hora.slice(0, 2));
      await pedir(sb.from('ajustes').update({ aviso_cartas_hora: h }).eq('id', 1).select('aviso_cartas_hora').single());
      hora = h;
      dibujar();
    } });
  const pulsar = (x) => {
    const t = (q) => x.target.closest(q);
    if (t('[data-mandar]')) mandar(); else if (t('[data-hora]')) ponerHora(); else if (t('[data-cuenta]')) cuenta().catch((z) => aviso(mensaje(z)));
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  funcion('push', 'estado').then((r) => { e = r; dibujar(); }, console.warn);
  pedir(sb.from('ajustes').select('aviso_cartas_hora').single()).then((r) => { hora = r.aviso_cartas_hora; dibujar(); }, console.warn);
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); };
}
