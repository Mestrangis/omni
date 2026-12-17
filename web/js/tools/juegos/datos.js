// Datos de Juegos: botes y salas (todo por funciones de la base de datos).
import { sb, pedir, miId, escuchar } from '../../core/nube.js';

export const TONOS = { suave: 'Suave', picante: 'Picante', negro: 'Negro', verde: 'Verde' };
export const totales = () => pedir(sb.rpc('juegos_totales'));
export const mias = (bote) => pedir(sb.from('juegos_entradas').select('id, texto, tono, creado_en').eq('bote', bote).eq('autor', miId()).order('creado_en', { ascending: false }));
export const todas = (bote) => pedir(sb.from('juegos_entradas').select('id, texto, tono, autor, veces, ultima_vez, creado_en').eq('bote', bote).order('texto'));
export const anadir = (bote, texto, tono = null, forzar = false) => pedir(sb.rpc('juegos_anadir', { b: bote, t: texto, tono, forzar }));
export const quitar = (id) => pedir(sb.rpc('juegos_quitar', { e: id }));
export const fusionar = (queda, quita) => pedir(sb.rpc('juegos_fusionar', { queda, quita }));
export const sacar = (excluir) => pedir(sb.rpc('juegos_sacar', { b: 'palabras', excluir }));

// Salas vivas en las que estoy (las de mas de 6 horas sin moverse ya no cuentan).
const VIVA = 6 * 3600e3;
export const viva = (s) => s && s.estado !== 'cerrada' && Date.now() - new Date(s.actualizada_en) < VIVA;
export async function salas() {
  const l = await pedir(sb.from('juegos_salas').select('*').neq('estado', 'cerrada').order('actualizada_en', { ascending: false }));
  return l.filter(viva);
}
export const invitaciones = async () => (await salas()).filter((s) => !s.dentro.includes(miId()));
export const sala = (id) => pedir(sb.from('juegos_salas').select('*').eq('id', id).maybeSingle());
export const crear = (tonos, jugadores, anonima) => pedir(sb.rpc('juegos_sala_crear', { tonos, jugadores, anonima }));
export const entrar = ({ id = null, codigo = null }) => pedir(sb.rpc('juegos_sala_entrar', { s: id, codigo }));
export const votar = (s, a) => pedir(sb.rpc('juegos_sala_votar', { s, a }));
export const siguiente = (s) => pedir(sb.rpc('juegos_sala_siguiente', { s }));
export const revelar = (s) => pedir(sb.rpc('juegos_sala_revelar', { s }));
export const salir = (s) => pedir(sb.rpc('juegos_sala_salir', { s }));

// Para el inicio: escucha las salas solo mientras esta en pantalla (escuchar cierra el canal en segundo plano).
export const enDirecto = (f) => escuchar('juegos', ['juegos_salas'], f);
// Una sala en directo: solo su fila, solo mientras se esta dentro.
export function enSala(id, f) {
  const canal = sb.channel(`sala:${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'juegos_salas', filter: `id=eq.${id}` }, (c) => f(c.new?.id ? c.new : null))
    .subscribe((estado) => { if (estado === 'SUBSCRIBED') sala(id).then(f).catch(() => {}); });
  return () => sb.removeChannel(canal).catch(() => {});
}
