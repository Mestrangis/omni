// Saca un nombre corto del texto que acompana a una imagen copiada de una web (alt, title y direccion), sin IA.
// Solo texto: se prueba en tests/nombres.test.mjs.
const MAX = 40;
const DOMINIO = /\b(?:https?:\/\/)?(?:[\w-]+\.)+(?:com|es|net|org|info|tv|io|co|mx|ar|cl|cat|eu|uk|fr|it|de|pt|me|app|dev|gg|blog|news|shop|store|online)(?:\/\S*)?(?![\w.])/gi;
const MES = '(?:ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)[a-z]*';
const SOBRA = [
  /\.(?:jpe?g|png|webp|gif|avif|bmp|svg|heic)\b/gi,
  /\(?\b\d{2,5}\s?[x×]\s?\d{2,5}(?:\s?px)?\b\)?/gi, // 1200x800
  /\b(?:\d{3,4}p|[248]k|u?hd|full ?hd|hq|\d{2,5}\s?px)\b/gi,
  new RegExp(`\\b\\d{1,2}(?:\\s+de)?\\s+${MES}(?:(?:\\s+de)?\\s+\\d{4})?\\b`, 'gi'), // 12 de marzo de 2024
  /\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b/g,
  /[([]\s*(?:19|20)\d{2}\s*[)\]]/g, // (2023); un ano suelto puede ser parte del nombre (Blade Runner 2049)
];
const PREFIJO = /^(?:resultados? de (?:im[aá]gene?s?|b[uú]squeda) (?:para|de)|(?:[\d.,]+ )?(?:im[aá]gen(?:es)?|fotos?|fotograf[ií]as?|retratos?|p[oó]ster(?:es)?|car[aá]tulas?|portadas?|capturas?|fondos? de pantalla|logo(?:tipo)?)(?: de archivo| de alta resoluci[oó]n| oficial(?:es)?)? (?:del|de la|de los|de las|de)|(?:image|photo|picture|portrait|poster|cover|logo|screenshot)s? (?:of|for))\s+/i;
// Lo que dicen muchas webs cuando no dicen nada.
const VACIO = /^(?:im[aá]gen(?:es)?|images?|fotos?|photos?|pictures?|pics?|thumb(?:nail)?s?|miniaturas?|portadas?|cover|logo|icono?|avatar|banner|default|unnamed|untitled|sin t[ií]tulo|descargas?|downloads?|maxresdefault|hqdefault|screenshot|captura|original|large|small|medium|blob|file|img|ver|true|false|null|undefined)(?:[\s\d]*)$/i;

function recortar(t) {
  const l = [...t];
  if (l.length <= MAX) return t;
  const c = l.slice(0, MAX + 1).join(''), k = c.lastIndexOf(' ');
  return (k > 10 ? c.slice(0, k) : l.slice(0, MAX).join('')).trim();
}
// Un titular que empieza por un nombre propio ("Margot Robbie deslumbra en la gala...") se queda en el nombre.
const ENLACE = /^(?:de|del|la|las|los|el|y|e|of|the|and|in|to|von|van|di|da|&|vs\.?|contra)$/i;
function delTitular(t) {
  const l = t.split(' ');
  if (l.length < 6) return t;
  let n = 0;
  while (n < l.length && /^(?:\p{Lu}|\d)/u.test(l[n])) { n++; if (/[:,;.!?]$/.test(l[n - 1])) break; }
  if (n < 2 || n > 4 || ENLACE.test(l[0])) return t;
  const corte = /[:,;]$/.test(l[n - 1]);
  return corte || (l[n] && !ENLACE.test(l[n])) ? l.slice(0, n).join(' ').replace(/[:,;]$/, '') : t;
}
export function limpiarTexto(t) {
  let trozos = String(t ?? '').replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, ' ').replace(/[\s_]+/g, ' ').replace(DOMINIO, ' ').split(/\s+[-\u2013\u2014|\u00b7\u2022\u00bb>]+(?:\s+|$)|^\s*[-\u2013\u2014|\u00b7\u2022\u00bb>]+\s+|\s*[|\u00bb]\s*/);
  for (let x of trozos) {
    for (const r of SOBRA) x = x.replace(r, ' ');
    x = x.replace(/\s+/g, ' ').replace(/[([]\s*[)\]]/g, '').trim();
    for (let antes = ''; antes !== x;) { antes = x; x = x.replace(PREFIJO, ''); }
    x = x.replace(/^[\s,.;:"'\u201c\u201d\u00ab\u00bb()[\]_-]+|[\s,;:"'\u201c\u201d\u00ab\u00bb([\]_.-]+$/g, '');
    if (/\p{L}/u.test(x) && [...x].length > 1 && !VACIO.test(x)) return recortar(delTitular(x).charAt(0).toLocaleUpperCase('es') + delTitular(x).slice(1));
  }
  return '';
}
// El nombre del archivo de la direccion, solo si parece escrito por alguien y no un codigo.
export function textoDeUrl(u) {
  let t;
  try { t = decodeURIComponent(new URL(u).pathname.split('/').filter(Boolean).pop() ?? ''); } catch { return ''; }
  if (!/\.[a-z0-9]{2,5}$/i.test(t)) return '';
  const palabras = t.replace(/\.[a-z0-9]{2,5}$/i, '').split(/[-_+\s.]+/).filter((p) => /^\p{L}{2,}$/u.test(p) || /^\d{1,4}$/.test(p));
  const letras = palabras.filter((p) => /\p{L}/u.test(p));
  if (!letras.some((p) => p.length > 2 && /[aeiou\u00e1\u00e9\u00ed\u00f3\u00fay]/i.test(p))) return '';
  // Sin el numero de version o de tamano del final: gato-negro-2.jpg
  while (palabras.length > 1 && /^\d+$/.test(palabras.at(-1))) palabras.pop();
  return palabras.join(' ');
}
export const limpiar = ({ alt, titulo, url } = {}) => limpiarTexto(alt) || limpiarTexto(titulo) || limpiarTexto(textoDeUrl(url));
