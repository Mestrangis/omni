// Listas largas y trozos de pantalla que no se vuelven a crear si no cambian.
import { pintar, crear } from './html.js';

// Un hueco de la pantalla: solo se repinta si su HTML es distinto del anterior. Devuelve si ha cambiado.
export function hueco(el) {
  let antes = null;
  return (plantilla) => {
    const s = String(plantilla || '');
    if (s === antes) return false;
    antes = s;
    pintar(el, s);
    return true;
  };
}

// Lista por lotes: pone los primeros (lote) y anade mas, de pocos en pocos (paso), al acercarse al final. Cada elemento tiene su clave;
// al volver a poner la lista solo se crean los nuevos o los que han cambiado, y el resto se mueve de sitio.
//   plantilla(x): su HTML (un solo elemento raiz). clave(x): su identificador.
//   alCrear(nodos): los que se acaban de poner en la pagina (para ajustar textos).
//   alCrecer(siguientes): se llama al anadir un lote con los que vendran despues (para precargar sus fotos).
export function porLotes(el, { plantilla, clave = (x) => x.id, lote = 12, paso = 4, margen = 1200, alCrecer, alCrear } = {}) {
  const hechos = new Map(); // clave -> { nodo, molde }
  const fin = crear('<i class="lote-fin" aria-hidden="true"></i>');
  let lista = [], n = lote;
  const vista = new IntersectionObserver(([e]) => { if (e.isIntersecting) crecer(); }, { rootMargin: `0px 0px ${margen}px 0px` });

  function crecer() {
    if (n >= lista.length) return;
    n += paso;
    dibujar();
    alCrecer?.(lista.slice(n, n + lote));
    // El aviso solo llega al entrar: si el final sigue cerca, se vuelve a mirar.
    vista.unobserve(fin); vista.observe(fin);
  }
  function dibujar() {
    const ver = lista.slice(0, n), quedan = new Set(ver.map(clave)), nuevos = [];
    for (const [k, h] of hechos) if (!quedan.has(k)) { h.nodo.remove(); hechos.delete(k); }
    let sitio = el.firstChild;
    for (const x of ver) {
      const k = clave(x), molde = String(plantilla(x));
      let h = hechos.get(k);
      if (!h) { hechos.set(k, h = { nodo: crear(molde), molde }); nuevos.push(h.nodo); }
      else if (h.molde !== molde) {
        const nodo = crear(molde);
        if (sitio === h.nodo) sitio = nodo;
        h.nodo.replaceWith(nodo); h.nodo = nodo; h.molde = molde; nuevos.push(nodo);
      }
      if (h.nodo === sitio) sitio = sitio.nextSibling; else el.insertBefore(h.nodo, sitio);
    }
    if (n < lista.length) { if (el.lastChild !== fin) el.append(fin); } else fin.remove();
    if (nuevos.length) alCrear?.(nuevos);
  }
  return {
    // desdeArriba: la lista es otra (filtro u orden nuevos) y se empieza por el primer lote.
    poner(l, desdeArriba = false) { lista = l; if (desdeArriba) n = lote; dibujar(); vista.unobserve(fin); if (fin.isConnected) vista.observe(fin); },
    fin() { vista.disconnect(); hechos.clear(); },
  };
}

// Pide fotos por adelantado, sin prisa y sin repetir. Con el ahorro de datos puesto, no.
const pedidas = new Set();
export function precargar(urls) {
  if (navigator.connection?.saveData) return;
  for (const u of urls) {
    if (!u || pedidas.has(u)) continue;
    pedidas.add(u);
    const i = new Image();
    i.decoding = 'async'; i.fetchPriority = 'low'; i.src = u;
  }
}
// Cuando la interfaz este libre.
export const enCalma = (f) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 400));
