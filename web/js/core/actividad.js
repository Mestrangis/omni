// Las peticiones que hay en marcha. Las apuntan nube.js (todas las de la base y las funciones) e imagenes.js (las subidas); las mira
// core/rueda.js para ensenar que la app esta cargando. Aqui no se pinta nada.
//
// Cada una es { nombre, tipo, desde, cortar }. Tipos:
//   lee     trae datos: indicador de arriba, o el boton que se acaba de pulsar
//   hace    cambia algo: rueda en el boton que se ha pulsado
//   refresca  la puesta al dia de siempre (copias, inicio): solo el indicador de arriba
//   callada no se ensena: lo que ya se ve hecho al momento (los +1, los votos) o lo que la app manda por su cuenta
const CALLADAS = new Set(['latido', 'avisos_ver', 'avisos_presentado', 'push_registrar', 'push_olvidar', 'push_app', 'tutorial_visto', 'novedades', 'novedades_entrar',
  'contador_sumar', 'encuesta_votar', 'tier_version_guardar', 'herramientas_ordenar', 'juegos_visto', 'juegos_partidas_ver', 'caza_foto',
  'juegos_sala_llegar', 'juegos_sala_juego', 'juegos_sala_mio', 'juegos_sala_jugar', 'juegos_sala_avisar']); // las salas las lleva conexion.js
const REFRESCAN = new Set(['copias', 'inicio_todo', 'juegos_lote']);
const LEEN = new Set(['encuestas_lista', 'encuesta_ver', 'contador_estadisticas', 'competiciones_estado', 'enlaces_todos', 'enlaces_mios', 'juegos_listas', 'juegos_apartadas', 'ajustes_app', 'ia_opciones', 'inicio_guardar']);

export function clase(url, metodo = 'GET') {
  const m = /\/rest\/v1\/(rpc\/)?([a-z0-9_]+)/.exec(String(url));
  if (!m) return { nombre: '', tipo: 'callada' }; // la sesion
  const nombre = m[2];
  if (!m[1]) {
    // Los +1 y las correcciones de los contadores se ven al momento; la nota de uno ya apuntado, no.
    if (nombre === 'contador_entradas' && /POST|DELETE/.test(metodo)) return { nombre, tipo: 'callada' };
    return { nombre, tipo: /GET|HEAD/.test(metodo) ? 'lee' : 'hace' };
  }
  return { nombre, tipo: CALLADAS.has(nombre) ? 'callada' : REFRESCAN.has(nombre) ? 'refresca' : LEEN.has(nombre) || /_(ver|lista|listas|estado|mias|totales)$/.test(nombre) ? 'lee' : 'hace' };
}

export const vivas = new Set();
const oyentes = new Set();
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export function apuntar(x) {
  const y = { ...x, desde: Date.now() };
  vivas.add(y);
  oyentes.forEach((f) => f(y, true));
  return () => { if (vivas.delete(y)) oyentes.forEach((f) => f(y, false)); };
}
// Una promesa que se ensena arriba mientras dura (o, con tipo "hace", en el boton pulsado).
export function seguir(promesa, nombre = '', tipo = 'refresca') {
  const fin = apuntar({ nombre, tipo });
  promesa.then(fin, fin);
  return promesa;
}
// Corta lo que se estaba leyendo y no contesta, para pedirlo otra vez. Lo que cambia algo no se corta: no se sabria si ha llegado.
export const cortarLecturas = () => [...vivas].forEach((x) => { if (x.tipo !== 'hace') x.cortar?.(); });
