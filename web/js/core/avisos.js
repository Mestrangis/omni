// Avisos para mi dentro de la app: cuenta de los que no he visto y un cartel al llegar con la app abierta.
// Las notificaciones del sistema van aparte (push.js); los dos salen de lo mismo, en el servidor.
import { html, crear } from './html.js';
import { sb, pedir, miId, escuchar } from './nube.js';
import { enPrimerPlano } from './vida.js';
import * as push from './push.js';

// El tipo empieza por el id de la herramienta. Nombre y descripcion para Perfil > Notificaciones.
export const TIPOS = [
  ['cartas-regalo', 'Te regalan una carta', 'Cuando alguien te da una de las suyas'],
  ['cartas-descubierta', 'Descubren una carta tuya', 'Cuando alguien da con una que creaste tú'],
  ['cartas-comunitaria', 'Carta comunitaria', 'Cuando se desbloquea una para todo el grupo'],
  ['cartas-nuevas', 'Cartas por descubrir', 'Una vez al día como mucho, si hay nuevas'],
  ['cartas-pistas', 'Pistas nuevas', 'Cuando te llegan las pistas del día'],
  ['porras-nueva', 'Porra nueva', 'Cuando abren una en la que puedes apostar'],
  ['porras-cierra', 'Se cierra y no has apostado', 'Dos horas antes de que cierre'],
  ['porras-resultado', 'Resultado de una porra', 'Cuando ponen el resultado de una que ves'],
  ['porras-pendiente', 'Falta tu resultado', 'Cuando cierra una porra tuya'],
  ['contadores-suma', 'Suman en un contador', 'En los que sigues con la campana, agrupado'],
  ['contadores-adelanta', 'Te adelantan', 'En las competiciones en las que participas'],
  ['tierlists-nueva', 'Tier list nueva', 'Cuando crean una que puedes ver'],
  ['tierlists-comentario', 'Comentarios', 'En tus tier lists y cuando te responden'],
  ['juegos-invita', 'Te invitan a una sala', 'Cuando abren una sala contigo'],
  ['juegos-caza', 'La caza', 'Los de la partida en marcha. Llegan aunque tengas puesto el no molestar'],
  ['bingo-invita', 'Partida de bingo', 'Cuando te meten en una partida'],
  ['bingo-canta', 'Línea y bingo', 'Cuando alguien canta en una partida tuya'],
  ['piques-duelo', 'Duelo apuntado', 'Cuando apuntan o corrigen un pique tuyo'],
  ['piques-trono', 'Trono perdido', 'Cuando te quitan el primer puesto de un juego'],
  ['cuentas-grupo', 'Te añaden a un grupo', 'Cuando alguien te mete en un grupo de gastos'],
  ['cuentas-gasto', 'Gasto nuevo', 'Cuando añaden un gasto en el que participas'],
  ['cuentas-pago', 'Pago marcado', 'Cuando marcan un pago tuyo o para ti'],
  ['capsulas-abre', 'Se abre una cápsula', 'El día que se abre una que es tuya o para ti'],
  ['encuestas-nueva', 'Encuesta nueva', 'Cuando preguntan algo que puedes votar'],
  ['encuestas-cierra', 'Cierra pronto y no has votado', 'Dos horas antes de que cierre'],
];
const DE_SERIE_NO = new Set(['cartas-pistas']); // como en aviso_quiere() del servidor

let lista = [], parar = null;
const oyentes = new Set();
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const deHerramienta = (id) => lista.filter((a) => a.tipo?.startsWith(`${id}-`));
export const sinVer = (origen) => (origen ? lista.filter((a) => a.origen === origen).length : lista.length);

const clave = () => `avisos-${miId()}`;
export async function refrescar(dado) {
  const l = (await dado) ?? await pedir(sb.from('avisos').select('id, tipo, titulo, texto, ruta, origen').eq('visto', false).order('id', { ascending: false }).limit(50));
  const cambia = JSON.stringify(l) !== JSON.stringify(lista), ensenado = Number(localStorage.getItem(clave()) ?? 0);
  lista = l;
  const nuevos = l.filter((a) => a.id > ensenado && !location.hash.startsWith(a.ruta));
  if (l.length && enPrimerPlano()) {
    localStorage.setItem(clave(), Math.max(ensenado, l[0].id));
    if (nuevos.length) cartel(nuevos);
  }
  if (cambia) oyentes.forEach((f) => f());
  verPantalla();
}
// El aviso nuevo ya viene entero en el cambio, y de los que he visto aqui no hay nada que preguntar. Lo demas se pide.
function directo({ eventType: que, new: a }) {
  if (que === 'INSERT' && a?.id && a.usuario === miId() && 'ruta' in a) {
    if (!a.visto && !lista.some((x) => x.id === a.id)) refrescar([{ id: a.id, tipo: a.tipo, titulo: a.titulo, texto: a.texto, ruta: a.ruta, origen: a.origen }, ...lista].slice(0, 50)).catch(console.warn);
    return false;
  }
  return !(que === 'UPDATE' && a?.visto && !lista.some((x) => x.id === a.id));
}
// ya: acaban de llegar con el inicio.
export function arrancar(ya = false) {
  if (parar) return;
  parar = escuchar('avisos', ['avisos'], () => refrescar().catch(console.warn), { importa: directo });
  if (!ya) refrescar().catch(console.warn);
}
// Al abrir aquello de lo que van, se dan por vistos.
export function ver(origen) {
  if (!lista.some((a) => a.origen === origen)) return;
  push.quitar(origen);
  lista = lista.filter((a) => a.origen !== origen);
  oyentes.forEach((f) => f());
  setTimeout(() => sb.rpc('avisos_ver', { origen }).then(() => {}, () => {}), location.hash.startsWith('#/juegos/sala/') ? 1000 + Math.random() * 2500 : 0);
}
// Los que no tienen pantalla propia que los de por vistos: al entrar en Cartas, en Juegos o en la lista de avisos.
function verPantalla() {
  if (!enPrimerPlano()) return;
  const de = { cartas: 'cartas-', juegos: 'juegos-', avisos: 'admin-' }[location.hash.split('/')[1]];
  if (de) new Set(lista.filter((a) => a.tipo.startsWith(de)).map((a) => a.origen)).forEach(ver);
}

let reloj = 0;
addEventListener('hashchange', () => { document.querySelector('.cartel')?.remove(); verPantalla(); });
function cartel([a, ...mas]) {
  document.querySelector('.cartel')?.remove();
  const el = crear(html`<button type="button" class="cartel" role="status"><b>${a.titulo}</b><span>${a.texto}</span>${mas.length > 0 && html`<small>${mas.length === 1 ? 'Y 1 aviso más' : `Y ${mas.length} avisos más`}</small>`}</button>`);
  el.addEventListener('click', () => { el.remove(); location.hash = a.ruta; });
  document.body.append(el);
  clearTimeout(reloj);
  reloj = setTimeout(() => el.remove(), 7000);
}

// Ajustes ------------------------------------------------------------------
export const ultimos = () => pedir(sb.from('avisos').select('id, tipo, titulo, texto, ruta, creado_en').order('id', { ascending: false }).limit(60));
// Los tipos apagados: lo que he elegido y, si no he tocado nada, lo de serie.
export async function apagados() {
  const mios = new Map((await pedir(sb.from('avisos_apagados').select('tipo, encendido'))).map((x) => [x.tipo, x.encendido]));
  return TIPOS.map(([t]) => t).filter((t) => !(mios.get(t) ?? !DE_SERIE_NO.has(t)));
}
export const ajustar = (tipo, encendido) => pedir(sb.rpc('avisos_ajustar', { tipo, encendido }));
// { desde, hasta } como '02:00', o null si esta apagado.
export async function silencio() {
  const [a] = await pedir(sb.from('avisos_ajustes').select('silencio_desde, silencio_hasta'));
  return a?.silencio_desde ? { desde: a.silencio_desde.slice(0, 5), hasta: a.silencio_hasta.slice(0, 5) } : null;
}
export const callar = (s) => pedir(sb.rpc('avisos_silencio', { desde: s?.desde ?? null, hasta: s?.hasta ?? null, zona: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid' }));
