// Avisos para mi (Cuentas, Porras, Tier lists, Bingo, Piques y Cápsulas): cuenta de los que no he visto, un cartel al llegar con la app abierta y,
// en Android, el permiso para que salgan como notificacion con la app cerrada (los busca Avisos.java en segundo plano).
import { html, crear } from './html.js';
import { sb, pedir, miId, escuchar } from './nube.js';
import { enPrimerPlano } from './vida.js';

// El tipo empieza por el id de la herramienta. Nombre y descripcion para Ajustes > Notificaciones.
export const TIPOS = [
  ['cuentas-grupo', 'Te añaden a un grupo', 'Cuando alguien te mete en un grupo de gastos'],
  ['cuentas-gasto', 'Gasto nuevo', 'Cuando añaden un gasto en el que participas'],
  ['cuentas-pago', 'Pago marcado', 'Cuando marcan un pago tuyo o para ti'],
  ['porras-nueva', 'Porra nueva', 'Cuando abren una en la que puedes apostar'],
  ['porras-resultado', 'Resultado de una porra', 'Cuando ponen el resultado de una que ves'],
  ['tierlists-nueva', 'Tier list nueva', 'Cuando crean una que puedes ver'],
  ['bingo-invita', 'Partida de bingo', 'Cuando te reparten un cartón'],
  ['bingo-canta', 'Línea y bingo', 'Cuando alguien canta en una partida tuya'],
  ['piques-duelo', 'Duelo apuntado', 'Cuando apuntan o corrigen un pique tuyo'],
  ['piques-trono', 'Trono perdido', 'Cuando te quitan el primer puesto de un juego'],
  ['capsulas-abre', 'Se abre una cápsula', 'El día que se abre una que es tuya o para ti'],
];
const cap = window.Capacitor, P = cap?.isNativePlatform?.() && cap.isPluginAvailable?.('Avisos') ? cap.registerPlugin('Avisos') : null;

let lista = [], parar = null;
const oyentes = new Set();
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const deHerramienta = (id) => lista.filter((a) => a.tipo?.startsWith(`${id}-`));
export const sinVer = (origen) => (origen ? lista.filter((a) => a.origen === origen).length : lista.length);

const clave = () => `avisos-${miId()}`;
async function refrescar() {
  const l = await pedir(sb.from('avisos').select('id, tipo, titulo, texto, ruta, origen').eq('visto', false).order('id', { ascending: false }).limit(50));
  const cambia = JSON.stringify(l) !== JSON.stringify(lista), ensenado = Number(localStorage.getItem(clave()) ?? 0);
  lista = l;
  const nuevos = l.filter((a) => a.id > ensenado && !location.hash.startsWith(a.ruta));
  if (l.length && enPrimerPlano()) {
    localStorage.setItem(clave(), Math.max(ensenado, l[0].id));
    P?.alDia({ ultimo: l[0].id }).catch(() => {}); // ya se ha ensenado aqui: que no salga otra vez como notificacion
    if (nuevos.length) cartel(nuevos);
  }
  if (cambia) oyentes.forEach((f) => f());
}
export function arrancar() {
  if (parar) return;
  parar = escuchar('avisos', ['avisos'], () => refrescar().catch(console.warn));
  refrescar().catch(console.warn);
}
// Al abrir aquello de lo que van, se dan por vistos.
export function ver(origen) {
  P?.quitar({ origen }).catch(() => {});
  if (!lista.some((a) => a.origen === origen)) return;
  lista = lista.filter((a) => a.origen !== origen);
  oyentes.forEach((f) => f());
  sb.rpc('avisos_ver', { origen }).then(() => {}, () => {});
}

let reloj = 0;
addEventListener('hashchange', () => document.querySelector('.cartel')?.remove());
function cartel([a, ...mas]) {
  document.querySelector('.cartel')?.remove();
  const el = crear(html`<button type="button" class="cartel" role="status"><b>${a.titulo}</b><span>${a.texto}</span>${mas.length > 0 && html`<small>${mas.length === 1 ? 'Y 1 aviso más' : `Y ${mas.length} avisos más`}</small>`}</button>`);
  el.addEventListener('click', () => { el.remove(); location.hash = a.ruta; });
  document.body.append(el);
  clearTimeout(reloj);
  reloj = setTimeout(() => el.remove(), 7000);
}

// Ajustes ------------------------------------------------------------------
export const apagados = async () => (await pedir(sb.from('avisos_apagados').select('tipo'))).map((x) => x.tipo);
export const ajustar = (tipo, encendido) => pedir(sb.rpc('avisos_ajustar', { tipo, encendido }));
// Permiso del movil: 'si', 'preguntar', 'no' (hay que ir a los ajustes de Android) o null (en la web no hay).
export const permiso = async () => (P ? (await P.estado().catch(() => ({}))).permiso ?? null : null);
export const pedirPermiso = async () => (await P.pedir()).permiso;
export const abrirAjustes = () => P?.ajustes();
