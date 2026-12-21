// Modo rapido de Cartas: borradores en IndexedDB, validacion (las mismas reglas que el servidor), recorte de la foto,
// subidas en segundo plano con progreso e importacion de hojas CSV o JSON.
import { reducir, subir } from '../../core/imagenes.js';
import * as datos from './datos.js';
import { RAREZAS } from './carta.js';

export const ORDEN_RAREZAS = Object.keys(RAREZAS); // comun, rara, epica, legendaria, mitica (teclas 1 a 5)
export const RAZON = 3 / 2; // la foto de la carta es apaisada, 3:2
const LADO_FINAL = 1600, LADO_GUARDADO = 2000, LADO_MINI = 160;

// ---------------------------------------------------------------- IndexedDB
let bd;
function abrir() {
  bd ??= new Promise((ok, mal) => {
    const p = indexedDB.open('putedex-cartas-rapido', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('borradores', { keyPath: 'id' });
    p.onsuccess = () => ok(p.result);
    p.onerror = () => mal(p.error);
  });
  return bd;
}
async function op(modo, f) {
  const t = (await abrir()).transaction('borradores', modo).objectStore('borradores');
  return new Promise((ok, mal) => { const p = f(t); p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error); });
}
// Lo que vive solo en memoria (URLs locales, progreso) no se guarda.
const SOLO_MEMORIA = ['_url', '_urlDe', '_vista', '_subida', '_img', '_listo'];
export async function leerTodos() {
  const l = (await op('readonly', (a) => a.getAll())) ?? [];
  return l.sort((a, b) => a.orden - b.orden);
}
export function guardar(b) {
  const copia = { ...b };
  for (const k of SOLO_MEMORIA) delete copia[k];
  return op('readwrite', (a) => a.put(copia)).catch((e) => console.warn('borrador', e));
}
export const quitar = (id) => op('readwrite', (a) => a.delete(id)).catch((e) => console.warn('borrador', e));

// ---------------------------------------------------------------- Borradores
export function nuevo(orden, campos = {}) {
  return {
    id: crypto.randomUUID(), orden, creado: Date.now(),
    archivo: null, nombreArchivo: '', ancho: 0, alto: 0, recorte: null,
    nombre: '', descripcion: '', rareza: 'comun', estadisticas: [], claves: [], necesarias: null, comunitaria: false,
    lugar: '', fecha: null, url: null, firmaSubida: null, revisada: false, fila: null, avisosFila: [],
    ...campos,
  };
}
// Reduce la imagen (las de 50 MP no caben en la memoria de muchos moviles) y anota su tamano.
export async function prepararImagen(b, archivo) {
  const [g, mini] = await reducir(archivo, [{ lado: LADO_GUARDADO }, { lado: LADO_MINI }], 0.9);
  b.archivo = g.blob;
  b.mini = mini.blob;
  b.nombreArchivo ||= archivo.name || '';
  b.ancho = g.ancho; b.alto = g.alto;
  b.recorte = recorteInicial(g.ancho, g.alto);
  b.url = null; b.firmaSubida = null;
  return b;
}

// ---------------------------------------------------------------- Recorte
// recorte: { cx, cy } centro (0-1) sobre la imagen ya girada, z >= 1 (1 = la foto justo llena el hueco), giro en cuartos.
export function recorteInicial(w, h) {
  // Centrado; en las fotos verticales, algo por encima del centro, donde suelen estar las caras.
  return { cx: 0.5, cy: h > w * 1.15 ? 0.4 : 0.5, z: 1, giro: 0 };
}
const girada = (b) => (b.recorte.giro % 2 ? [b.alto, b.ancho] : [b.ancho, b.alto]);
// Ajusta el centro para que el encuadre no se salga de la foto.
export function limitar(b) {
  const r = b.recorte, [W, H] = girada(b);
  r.z = Math.min(6, Math.max(1, r.z));
  const s = Math.max(RAZON / W, 1 / H) * r.z; // unidades del encuadre (alto = 1) por pixel
  const mw = RAZON / s / W / 2, mh = 1 / s / H / 2; // medio encuadre, en fraccion de la foto
  r.cx = Math.min(1 - mw, Math.max(mw, r.cx));
  r.cy = Math.min(1 - mh, Math.max(mh, r.cy));
}
export function mover(b, dx, dy) {
  const [W, H] = girada(b), s = Math.max(RAZON / W, 1 / H) * b.recorte.z;
  // dx, dy en fracciones del encuadre
  b.recorte.cx += (dx * RAZON) / s / W;
  b.recorte.cy += dy / s / H;
  limitar(b);
}
export function zoom(b, k) { b.recorte.z *= k; limitar(b); }
export function girar(b) {
  const r = b.recorte;
  r.giro = (r.giro + 1) % 4;
  r.cx = 0.5; r.cy = 0.5; r.z = 1;
  limitar(b);
}
export const firmaRecorte = (b) => (b.archivo ? `${b.archivo.size}:${JSON.stringify(b.recorte)}` : null);

// Pinta el encuadre en un lienzo de ancho w (alto w / RAZON).
export function pintarRecorte(lienzo, b, img, w) {
  const h = Math.round(w / RAZON);
  if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
  const x = lienzo.getContext('2d'), r = b.recorte, [W, H] = girada(b);
  const s = Math.max(w / W, h / H) * r.z;
  x.save();
  x.fillStyle = '#fff';
  x.fillRect(0, 0, w, h);
  x.imageSmoothingQuality = 'high';
  x.translate(w / 2, h / 2);
  x.scale(s, s);
  x.translate(-r.cx * W, -r.cy * H);
  x.translate(W / 2, H / 2);
  x.rotate((r.giro * Math.PI) / 2);
  x.drawImage(img, -b.ancho / 2, -b.alto / 2);
  x.restore();
}
// La foto abierta del borrador que se esta editando. Solo hay una a la vez: cada una ocupa decenas de megas.
let abierta = null, pedida = null;
export function soltarImagen(b) {
  if (!abierta || (b && abierta !== b)) return;
  abierta._img?.bmp.close?.();
  abierta._img = null;
  abierta = null;
}
export async function imagenDe(b) {
  if (!b.archivo) return null;
  if (b._img?.blob === b.archivo) return b._img.bmp;
  pedida = b;
  const blob = b.archivo, bmp = await createImageBitmap(blob);
  if (pedida !== b) { bmp.close(); return null; } // ya se ha pasado a otro
  soltarImagen();
  abierta = b;
  b._img = { blob, bmp };
  return bmp;
}
export async function recorteFinal(b) {
  const suya = b._img?.blob === b.archivo ? b._img.bmp : null, img = suya ?? await createImageBitmap(b.archivo), c = document.createElement('canvas');
  const [W, H] = girada(b), visible = Math.min(W, (H * RAZON)) / b.recorte.z; // ancho del encuadre en pixeles de la foto
  pintarRecorte(c, b, img, Math.max(300, Math.min(LADO_FINAL, Math.round(visible))));
  if (!suya) img.close();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  c.width = c.height = 0;
  if (!blob) throw new Error('No se ha podido preparar la imagen.');
  return blob;
}

// ---------------------------------------------------------------- Subidas en segundo plano
// Cola: como mucho dos a la vez. alCambiar(b) se llama con cada avance.
export function crearCola(alCambiar) {
  const pendientes = [];
  let activas = 0;
  const siguiente = () => {
    while (activas < 2 && pendientes.length) {
      const b = pendientes.shift(), firma = firmaRecorte(b);
      if (!firma || b.firmaSubida === firma) { b._subida = null; alCambiar(b); continue; }
      activas++;
      b._subida = { progreso: 0, firma };
      alCambiar(b);
      recorteFinal(b).then((blob) => subir(blob, (p) => { if (b._subida) { b._subida.progreso = p; alCambiar(b); } }))
        .then((url) => {
          // Si mientras subia se ha cambiado el recorte, esta subida ya no vale.
          if (firmaRecorte(b) === firma) { b.url = url; b.firmaSubida = firma; guardar(b); }
          b._subida = null;
        })
        .catch((e) => { b._subida = { error: e.message }; })
        .finally(() => { activas--; alCambiar(b); if (b.firmaSubida !== firmaRecorte(b) && !b._subida?.error) poner(b); siguiente(); });
    }
  };
  const poner = (b) => {
    if (!b.archivo || pendientes.includes(b)) return;
    if (b._subida && !b._subida.error && b._subida.firma === firmaRecorte(b)) return; // ya se esta subiendo esa misma
    if (b._subida?.firma && !b._subida.error) return; // al acabar la que va, se vuelve a poner
    pendientes.push(b);
    siguiente();
  };
  return {
    poner,
    get ocupada() { return activas > 0 || pendientes.length > 0; },
    resumen(lista) {
      const con = lista.filter((b) => b.archivo);
      const hechas = con.filter((b) => b.firmaSubida && b.firmaSubida === firmaRecorte(b)).length;
      const prog = con.reduce((a, b) => a + (b._subida?.progreso ?? 0), 0);
      return { total: con.length, hechas, fraccion: con.length ? (hechas + prog) / con.length : 1, errores: con.filter((b) => b._subida?.error).length };
    },
  };
}

// ---------------------------------------------------------------- Validacion (mismas reglas que cartas_guardar)
const simple = (t) => datos.palabrasDe(t).join(' ');
const letras = (t) => simple(t).replace(/[^a-z]/g, '').length;
export function leerEstadistica(t) {
  const m = String(t).trim().replace(/\s+/g, ' ').match(/^(.*?)[\s:=]+(\d{1,3})$/);
  return m ? { nombre: m[1].trim(), valor: +m[2] } : { nombre: String(t).trim(), valor: null };
}
export const palabrasMax = () => datos.todo()?.reglas?.palabras ?? 6;
export function problemas(b) {
  const p = [];
  if (!b.archivo && !b.url) p.push(b.imagenFila ? `Falta la imagen «${b.imagenFila}».` : 'Falta la imagen.');
  if (!b.nombre.trim()) p.push('Falta el nombre.');
  else if (b.nombre.trim().length > 40) p.push('El nombre pasa de 40 caracteres.');
  if (b.descripcion.length > 180) p.push('La descripción pasa de 180 caracteres.');
  if (!RAREZAS[b.rareza]) p.push('Rareza desconocida.');
  if (b.estadisticas.length > 4) p.push('Como mucho, 4 estadísticas.');
  b.estadisticas.forEach((e, i) => {
    if (!e.nombre || e.nombre.length > 12 || e.valor === null || e.valor > 100) p.push(`Estadística ${i + 1}: nombre de hasta 12 letras y valor de 0 a 100.`);
  });
  const claves = b.claves.filter((v) => v.length);
  if (!claves.length) p.push('Falta al menos una clave.');
  if (claves.length > 8) p.push('Como mucho, 8 claves.');
  const vistas = new Set();
  claves.forEach((v, i) => {
    if (v.length > 12) p.push(`La clave ${i + 1} tiene más de 12 variantes.`);
    for (const t of v) {
      if (letras(t) < 3) p.push(`«${t}» necesita al menos 3 letras.`);
      if (t.length > 40) p.push(`«${t.slice(0, 20)}…» es demasiado larga.`);
      if (datos.palabrasDe(t).length > palabrasMax()) p.push(`«${t}» pasa de ${palabrasMax()} palabras.`);
      if (vistas.has(simple(t))) p.push(`«${t}» está repetida.`);
      vistas.add(simple(t));
    }
  });
  const nec = b.necesarias ?? claves.length;
  if (claves.length && (nec < 1 || nec > claves.length)) p.push(`El mínimo de claves debe ir de 1 a ${claves.length}.`);
  if (claves.length) {
    const minimos = claves.map((v) => Math.min(...v.map((t) => datos.palabrasDe(t).length))).sort((a, c) => a - c);
    const suma = minimos.slice(0, nec).reduce((a, c) => a + c, 0);
    if (suma > palabrasMax()) p.push(`Hacen falta ${suma} palabras para acertarla y el buscador admite ${palabrasMax()}.`);
  }
  return p;
}
// La carta tal y como se ve (para la vista previa) y como se envia al servidor.
export const fichaVista = (b) => ({
  nombre: b.nombre.trim() || 'Sin nombre', descripcion: b.descripcion, rareza: RAREZAS[b.rareza] ? b.rareza : 'comun',
  foto_url: b._vista || null, comunitaria: b.comunitaria, fecha: b.fecha ?? new Date().toISOString(), lugar: b.lugar, numero: '··',
  estadisticas: b.estadisticas.filter((e) => e.nombre).map((e) => ({ nombre: e.nombre, valor: e.valor ?? '?' })),
});
export function paraServidor(b) {
  const claves = b.claves.filter((v) => v.length);
  return {
    id: b.id, nombre: b.nombre.trim(), descripcion: b.descripcion.trim(), foto_url: b.url, rareza: b.rareza, fecha: b.fecha ?? new Date().toISOString(),
    lugar: b.lugar.trim(), comunitaria: b.comunitaria, claves, claves_necesarias: b.necesarias ?? claves.length,
    estadisticas: b.estadisticas.map((e) => ({ nombre: e.nombre, valor: e.valor })),
  };
}

// ---------------------------------------------------------------- Fechas
// "hoy", "24/12/2026", "24/12/2026 21:30", "2026-12-24", "2026-12-24T21:30"
export function leerFecha(t) {
  t = String(t ?? '').trim();
  if (!t || /^hoy$/i.test(t)) return { fecha: null };
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ ,T]+(\d{1,2})[:.h](\d{2}))?$/);
  let d;
  if (m) {
    const a = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    d = new Date(a, +m[2] - 1, +m[1], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0);
    if (d.getDate() !== +m[1] || d.getMonth() !== +m[2] - 1) return { error: `«${t}» no es una fecha válida.` };
  } else if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/))) {
    d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0);
  } else return { error: `«${t}» no es una fecha. Usa día/mes/año.` };
  if (Number.isNaN(+d)) return { error: `«${t}» no es una fecha válida.` };
  return { fecha: d.toISOString() };
}
export const fechaTexto = (iso) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');

// ---------------------------------------------------------------- Importar hoja
const normal = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
const COLUMNAS = [
  ['imagen', ['imagen', 'foto', 'archivo', 'image']], ['nombre', ['nombre', 'name']], ['descripcion', ['descripcion', 'lore', 'description']],
  ['rareza', ['rareza', 'rarity']], ['estadisticas', ['estadisticas', 'stats']], ['claves', ['claves', 'keys']],
  ['necesarias', ['minimo', 'necesarias', 'minimodeclaves', 'clavesnecesarias']], ['comunitaria', ['comunitaria', 'community']],
  ['lugar', ['lugar', 'place']], ['fecha', ['fecha', 'date']],
];
const columnaDe = (cab) => { const n = normal(cab); return COLUMNAS.find(([, l]) => l.some((x) => n === x || n.startsWith(x)))?.[0] ?? null; };

export function leerCSV(texto) {
  texto = texto.replace(/^﻿/, '');
  const primera = texto.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].map((s) => [s, primera.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"' && campo === '') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((x) => x.trim())) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((x) => x.trim())) filas.push(fila);
  if (!filas.length) return [];
  const cab = filas[0].map(columnaDe);
  return filas.slice(1).map((f) => Object.fromEntries(cab.map((k, i) => [k, f[i] ?? '']).filter(([k]) => k)));
}
export function leerJSON(texto) {
  let d = JSON.parse(texto);
  if (!Array.isArray(d)) d = d.cartas ?? d.filas ?? [d];
  return d.map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [columnaDe(k), v]).filter(([k]) => k)));
}
const RAREZA_TEXTO = { comun: 'comun', rara: 'rara', raro: 'rara', epica: 'epica', epico: 'epica', legendaria: 'legendaria', legendario: 'legendaria', mitica: 'mitica', mitico: 'mitica',
  common: 'comun', rare: 'rara', epic: 'epica', legendary: 'legendaria', mythic: 'mitica' };

// Convierte una fila en campos de borrador. Devuelve { campos, avisos }.
export function desdeFila(f) {
  const avisos = [], campos = {};
  campos.nombre = String(f.nombre ?? '').trim();
  campos.descripcion = String(f.descripcion ?? '').trim();
  const r = String(f.rareza ?? '').trim();
  if (!r) campos.rareza = 'comun';
  else if (/^[1-5]$/.test(r)) campos.rareza = ORDEN_RAREZAS[+r - 1];
  else if (RAREZA_TEXTO[normal(r)]) campos.rareza = RAREZA_TEXTO[normal(r)];
  else { campos.rareza = 'comun'; avisos.push({ c: 'rareza', t: `Rareza «${r}» desconocida: se pone Común.` }); }
  const st = f.estadisticas;
  if (Array.isArray(st)) campos.estadisticas = st.map((e) => (typeof e === 'string' ? leerEstadistica(e) : { nombre: String(e.nombre ?? '').trim(), valor: Number.isInteger(+e.valor) ? +e.valor : null }));
  else campos.estadisticas = String(st ?? '').split(/[;\n]/).map((t) => t.trim()).filter(Boolean).map(leerEstadistica);
  campos.estadisticas.forEach((e) => { if (e.valor === null) avisos.push({ c: 'estadisticas', t: `Estadística «${e.nombre}» sin valor numérico.` }); });
  const cl = f.claves;
  if (Array.isArray(cl)) campos.claves = cl.map((v) => (Array.isArray(v) ? v : String(v).split('|')).map((t) => String(t).trim().replace(/\s+/g, ' ')).filter(Boolean)).filter((v) => v.length);
  else campos.claves = String(cl ?? '').split(';').map((g) => g.split('|').map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean)).filter((v) => v.length);
  const n = String(f.necesarias ?? '').trim();
  if (n && !/^(todas|all)$/i.test(n)) {
    if (/^\d+$/.test(n)) campos.necesarias = +n;
    else avisos.push({ c: 'necesarias', t: `Claves necesarias «${n}» no es un número: se piden todas.` });
  }
  const c = normal(f.comunitaria);
  campos.comunitaria = ['si', 's', 'yes', 'y', 'true', 'verdadero', 'x'].includes(c) || f.comunitaria === true || c === '1';
  if (c && !campos.comunitaria && !['no', 'n', 'false', 'falso', ''].includes(c) && c !== '0') avisos.push({ c: 'comunitaria', t: `Comunitaria «${f.comunitaria}»: se entiende que no.` });
  campos.lugar = String(f.lugar ?? '').trim().slice(0, 40);
  const fe = leerFecha(f.fecha);
  if (fe.error) avisos.push({ c: 'fecha', t: fe.error + ' Se pone la de hoy.' });
  campos.fecha = fe.fecha ?? null;
  return { campos, avisos, imagen: String(f.imagen ?? '').trim() };
}
// Si pide mas claves que palabras caben en una busqueda, no se podria descubrir nunca: se baja al limite.
export function ajustarNecesarias(campos, avisos) {
  const lim = palabrasMax(), nec = campos.necesarias ?? campos.claves.length;
  if (nec <= lim) return;
  campos.necesarias = lim;
  avisos.push({ c: 'necesarias', t: `Pedía ${nec} claves necesarias y en una búsqueda caben ${lim} palabras: se baja a ${lim}.` });
}
// Busca la imagen de una fila entre los archivos elegidos, sin mirar mayusculas, acentos, carpetas ni la extension
// (1.jpeg vale para 1.JPG). Cada archivo sirve para una sola fila.
const soloNombre = (t) => String(t).split(/[\\/]/).pop().trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const raiz = (t) => soloNombre(t).replace(/\.(jpe?g|jfif|png|webp|gif|heic|heif|avif|bmp)$/, '').replace(/[^a-z0-9]+/g, '');
export function buscarImagen(nombre, archivos, usadas = new Set()) {
  if (!nombre) return null;
  const libres = archivos.filter((a) => !usadas.has(a)), exacto = soloNombre(nombre), base = raiz(nombre);
  return libres.find((a) => soloNombre(a.name) === exacto) ?? (base ? libres.find((a) => raiz(a.name) === base) : null) ?? null;
}

// ---------------------------------------------------------------- Plantilla y formato
export const PLANTILLA = [
  ['imagen', 'nombre', 'descripcion', 'rareza', 'estadisticas', 'claves', 'minimo de claves', 'comunitaria', 'lugar', 'fecha'],
  ['mitchell.jpg', 'Mitchell en llamas', 'La noche que se quemó la paella.', 'legendaria', 'Carisma 87; Peligro 99', 'mitchell|michael|miguel; fuego|on fire|en llamas', '2', 'no', 'Valencia', '24/06/2026'],
  ['ana-playa.png', 'Ana en la playa', '', 'rara', 'Bronceado 40', 'ana|anita; playa|arena', '', 'sí', '', ''],
];
export function plantillaCSV() {
  const q = (t) => (/[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  return '﻿' + PLANTILLA.map((f) => f.map(q).join(',')).join('\r\n') + '\r\n';
}
export const FORMATO = `Hoja para crear cartas de Putedex en masa (CSV separado por comas, o JSON con una lista de objetos con las mismas claves).
Una fila por carta. Columnas:
- imagen: nombre del archivo de la foto (por ejemplo mitchell.jpg). Las fotos se suben a la vez que la hoja.
- nombre: obligatorio, hasta 40 caracteres.
- descripcion: opcional, hasta 180 caracteres.
- rareza: comun, rara, epica, legendaria o mitica (o 1 a 5). Vacío = comun.
- estadisticas: hasta 4, separadas por punto y coma, cada una "Nombre valor" con valor de 0 a 100. Ej.: Carisma 87; Peligro 99
- claves: entre 1 y 8 claves separadas por punto y coma; cada clave admite hasta 12 variantes separadas por barra vertical. Cada variante necesita al menos 3 letras. Ej.: mitchell|michael|miguel; fuego|on fire|en llamas
- minimo de claves: cuántas claves hay que acertar. Vacío = todas.
- comunitaria: sí o no. Vacío = no.
- lugar: opcional, hasta 40 caracteres.
- fecha: día/mes/año (opcionalmente con hora, 24/06/2026 21:30). Vacío = hoy.
Si un campo lleva comas o punto y coma, va entre comillas dobles.`;
