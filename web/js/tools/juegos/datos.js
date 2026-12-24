// Datos de Juegos: botes y salas (todo por funciones de la base de datos).
import { sb, pedir, miId } from '../../core/nube.js';
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';

export const TONOS = { suave: 'Suave', picante: 'Picante', negro: 'Negro', verde: 'Verde' };
export const totales = () => pedir(sb.rpc('juegos_totales'));
export const mias = (bote) => pedir(sb.from('juegos_entradas').select('id, texto, tono, extra, creado_en, apartada_en').eq('bote', bote).eq('autor', miId()).order('creado_en', { ascending: false }));
export const anadir = (bote, texto, tono = null, forzar = false, extra = null) => pedir(sb.rpc('juegos_anadir', { b: bote, t: texto, tono, forzar, extra }));
export const editar = (id, texto, extra = null) => pedir(sb.rpc('juegos_editar', { e: id, t: texto, extra }));
export const quitar = (id) => pedir(sb.rpc('juegos_quitar', { e: id }));
// Un lote de palabras de ¿Quien soy? para este movil (ver lote.js).
export const lote = (movil, tengo, usadas, vistas) => pedir(sb.rpc('juegos_lote', { movil, tengo, usadas, vistas }));

// SALAS. Una peticion que no contesta se da por perdida pronto y se repite.
const corta = (c) => pedir(AbortSignal.timeout ? c.abortSignal(AbortSignal.timeout(8000)) : c);
export const viva = (s) => !!s && s.estado !== 'cerrada';
// Todas las abiertas, para la portada. Quien ya se ha ido no cuenta.
const deQue = new Map(); // de que juego es cada sala que ya se conoce, para no preguntarlo al entrar
export const abiertas = async () => { const l = await pedir(sb.rpc('juegos_salas_abiertas')); for (const s of l) deQue.set(s.id, s.juego); return l; };
export const juegoDe = async (id) => deQue.get(id) ?? pedir(sb.rpc('juegos_sala_juego', { s: id }));
export const crear = async (tonos, jugadores, anonima) => { const id = await pedir(sb.rpc('juegos_sala_crear', { tonos, jugadores, anonima })); deQue.set(id, 'probable'); return id; };
export const entrar = ({ id = null, codigo = null }) => pedir(sb.rpc('juegos_sala_entrar', { s: id, codigo }));
export const salir = (s) => pedir(sb.rpc('juegos_sala_salir', { s }));

// Los juegos nuevos: una sola funcion para jugar y otra para lo mio (que trae tambien la sala si ha cambiado).
export const listas = () => pedir(sb.rpc('juegos_listas'));
export const visto = (j) => pedir(sb.rpc('juegos_visto', { j }));
export const abrir = async (j, jugadores) => { const id = await pedir(sb.rpc('juegos_sala_abrir', { j, jugadores })); deQue.set(id, j); return id; };
export const jugar = (s, accion, d = {}, r = null) => corta(sb.rpc('juegos_sala_jugar', { s, accion, d, r }));
export const mio = (s, va = -1, m = null) => corta(sb.rpc('juegos_sala_mio', { s, va, m }));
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
    if (si && !cortar) { cortar = difusion('salas', pronto, (va) => va && pronto()); r = setInterval(f, 20e3); }
    if (!si) { cortar?.(); cortar = null; clearInterval(r); clearTimeout(t); }
  };
  plano(enPrimerPlano());
  const baja = alCambiarPlano(plano);
  return () => { baja(); plano(false); };
}
