// Datos de Juegos: botes y salas (todo por funciones de la base de datos).
import { sb, pedir, miId } from '../../core/nube.js';
import * as copia from '../../core/copia.js';
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';
import { falta } from '../../core/calma.js';

export const TONOS = { suave: 'Suave', picante: 'Picante', negro: 'Negro', verde: 'Verde' };
// Con copia en el movil: cuantas hay en cada bote y lo que he metido yo. Las salas y las partidas, siempre del servidor.
const vivas = new Map();
const guardada = async (k) => { if (!vivas.has(k)) { const v = await copia.leer(k); if (v && !vivas.has(k)) vivas.set(k, v); } return vivas.get(k) ?? null; };
const alDia = async (k) => { const v = await copia.traer(k); if (v !== undefined) { vivas.set(k, v); copia.guardar(k, v); } return vivas.get(k) ?? null; };
export const totalesGuardados = () => guardada('juegos'), miasGuardadas = (bote) => guardada(`bote-${bote}`);
export const totales = () => alDia('juegos');
export const mias = (bote) => alDia(`bote-${bote}`);
export const anadir = (bote, texto, tono = null, forzar = false, extra = null) => pedir(sb.rpc('juegos_anadir', { b: bote, t: texto, tono, forzar, extra }));
export const editar = (id, texto, extra = null) => pedir(sb.rpc('juegos_editar', { e: id, t: texto, extra }));
export const quitar = (id) => pedir(sb.rpc('juegos_quitar', { e: id }));
// Un lote de palabras de ¿Quien soy? para este movil (ver lote.js).
// De las que tiene, las que siguen en el bote.
export const loteVale = (movil) => copia.traer(`lote-${movil}`);
export const lote = (movil, tengo, usadas, vistas) => pedir(sb.rpc('juegos_lote', { movil, tengo, usadas, vistas }));

// SALAS. Una peticion que no contesta se da por perdida pronto y se repite.
const corta = (c) => pedir(AbortSignal.timeout ? c.abortSignal(AbortSignal.timeout(8000)) : c);
export const viva = (s) => !!s && s.estado !== 'cerrada';
// Todas las abiertas, para la portada. Quien ya se ha ido no cuenta.
let salas = []; // solo en la memoria
const deQue = new Map(); // de que juego es cada sala que ya se conoce, para no preguntarlo al entrar
export const abiertas = async () => { const v = await copia.traer('juegos-salas'); if (v) salas = v; const l = salas; for (const s of l) deQue.set(s.id, s.juego); return l; };
export const juegoDe = async (id) => {
  if (deQue.has(id)) return deQue.get(id);
  const p = corta(sb.rpc('juegos_sala_llegar', { s: id }));
  llegadas.set(id, { p, en: Date.now() });
  try { const r = await p; if (r?.sala) deQue.set(id, r.sala.juego); return r?.sala?.juego; }
  catch { llegadas.delete(id); return pedir(sb.rpc('juegos_sala_juego', { s: id })); }
};
// Llegar a la sala: entrar y traer como esta, de una vez. Si ya se pidio para saber que juego era, sirve lo mismo.
const llegadas = new Map();
export function llegar(id) {
  const ya = llegadas.get(id);
  llegadas.delete(id);
  return ya && Date.now() - ya.en < 10e3 ? ya.p : corta(sb.rpc('juegos_sala_llegar', { s: id }));
}
export const crear = async (tonos, jugadores, anonima) => { const id = await pedir(sb.rpc('juegos_sala_crear', { tonos, jugadores, anonima })); deQue.set(id, 'probable'); return id; };
export const entrar = ({ id = null, codigo = null }) => pedir(sb.rpc('juegos_sala_entrar', { s: id, codigo }));
export const salir = (s) => pedir(sb.rpc('juegos_sala_salir', { s }));

// Los juegos nuevos: una sola funcion para jugar y otra para lo mio (que trae tambien la sala si ha cambiado).
export const listas = () => pedir(sb.rpc('juegos_listas'));
export const visto = (j) => pedir(sb.rpc('juegos_visto', { j }));
export const abrir = async (j, jugadores) => { const id = await pedir(sb.rpc('juegos_sala_abrir', { j, jugadores })); deQue.set(id, j); return id; };
export const jugar = (s, accion, d = {}, r = null) => corta(sb.rpc('juegos_sala_jugar', { s, accion, d, r }));
export const mio = (s, va = -1, m = null) => corta(sb.rpc('juegos_sala_mio', { s, va, m }));
export const fotoPista = (s, n) => corta(sb.rpc('caza_foto', { s, n }));
export const avisar = (s) => pedir(sb.rpc('juegos_sala_avisar', { s }));
export const sacarImpostor = (excluir, categoria) => pedir(sb.rpc('juegos_sacar_impostor', { excluir, categoria }));
// "No mola": 'apuntado', 'quitado' o 'apartada'. Lo apartado solo lo ve el admin (null para el resto).
export const noMola = (e) => pedir(sb.rpc('juegos_no_mola', { e }));
export const apartadas = (b) => pedir(sb.rpc('juegos_apartadas', { b }));
export const recuperar = (e) => pedir(sb.rpc('juegos_recuperar', { e }));
export const borrarApartada = (cual) => pedir(sb.rpc('mod_borrar', { tipo: 'bote', cual, de: null }));
export const partidas = () => pedir(sb.rpc('juegos_partidas_ver'));

// Avisos que manda el servidor ('sala:<id>' o 'salas'). estado(true) cuando esta en marcha y estado(false) si se corta.
export function difusion(tema, f, estado = () => {}) {
  const canal = sb.channel(tema, { config: { private: true } }).on('broadcast', { event: 'cambio' }, (x) => f(x.payload ?? {})).subscribe((e) => estado(e === 'SUBSCRIBED'));
  return () => sb.removeChannel(canal).catch(() => {});
}
// La lista de salas en directo mientras se ve la portada. Cada poco se repasa: quien se va sin avisar deja de contar.
export function enDirecto(f) {
  let cortar = null, t = 0, r = 0;
  const pronto = () => { clearTimeout(t); t = setTimeout(f, 200 + Math.random() * 300); };
  const plano = (si) => {
    if (si && !cortar) { cortar = difusion('salas', pronto, (va) => va && pronto()); r = setInterval(() => { if (!falta()) f(); }, 20e3); }
    if (!si) { cortar?.(); cortar = null; clearInterval(r); clearTimeout(t); }
  };
  plano(enPrimerPlano());
  const baja = alCambiarPlano(plano);
  return () => { baja(); plano(false); };
}
