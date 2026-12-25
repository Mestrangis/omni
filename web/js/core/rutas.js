// Historial de la app: la pila de rutas que hay detras de "atras", y formas de moverse sin estropearla.
// - reemplazar: cambia la ruta sin apilar (pestanas hermanas, redirecciones).
// - volver / atras: vuelve a donde se vino si se puede; si no, reemplaza por la ruta de siempre.
// - irAPestana: desde cualquier punto de una herramienta, vuelve a su pestana (sin dejar detalles detras).
export const pila = [];
let reemplazo = false, pendiente = null;

// Lo llama el enrutador en cada cambio de ruta. Devuelve false si la ruta es solo de paso.
export function anotar(hash) {
  if (reemplazo) { reemplazo = false; pila[Math.max(0, pila.length - 1)] = hash; }
  else if (pila.at(-2) === hash) pila.pop();
  else if (pila.at(-1) !== hash) pila.push(hash);
  if (pendiente) {
    const h = pendiente;
    pendiente = null;
    if (h !== hash) { reemplazar(h); return false; }
  }
  return true;
}

export function reemplazar(hash) {
  if ((location.hash || '#/') === hash) return;
  reemplazo = true;
  location.replace(hash);
}

// La direccion de lo que ya se esta viendo (una pestana de la misma pantalla): sin apilar ni volver a montar nada.
export function apuntar(hash) {
  if ((location.hash || '#/') === hash) return;
  history.replaceState(history.state, '', hash);
  pila[Math.max(0, pila.length - 1)] = hash;
}

export function volver(destino) {
  if (pila.length > 1 && pila.at(-2) === destino) history.back();
  else reemplazar(destino);
}

const dentro = (h, base) => h === base || h?.startsWith(`${base}/`);
// La pantalla de la que se viene, si es de la misma herramienta.
export const anterior = (base) => (pila.length > 1 && dentro(pila.at(-2), base) ? pila.at(-2) : null);
// Atras desde un detalle: a lo que habia antes si es de la misma herramienta (la pestana de la que viniste).
export function atras(base, defecto) {
  if (anterior(base)) history.back();
  else reemplazar(defecto);
}

// Va a una pestana de la herramienta "base" (o a otra herramienta) quitando del historial los detalles abiertos
// desde ella: atras desde la pestana sale de la herramienta, a lo que habia debajo.
export function irAPestana(hash, base) {
  let i = pila.length - 1;
  if (i < 0 || !dentro(pila[i], base)) return reemplazar(hash);
  while (i > 0 && dentro(pila[i - 1], base)) i--;
  if (i > 0 && pila[i - 1] === hash) i--; // ya estaba justo debajo: se vuelve a ella
  const saltos = pila.length - 1 - i;
  if (!saltos) return reemplazar(hash);
  pila.length = i + 1;
  pendiente = hash;
  history.go(-saltos);
}

// Enlaces: data-pestana="<base>" cambia de pestana sin apilar; data-atras es un "volver"; y un enlace a la
// pantalla de la que se viene vuelve a ella en vez de apilarla otra vez.
addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const hash = a.getAttribute('href'), base = a.dataset.pestana;
  if (base) { e.preventDefault(); irAPestana(hash, base); }
  else if ('atras' in a.dataset || (pila.length > 1 && pila.at(-2) === hash)) { e.preventDefault(); volver(hash); }
});
