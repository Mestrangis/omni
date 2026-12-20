// Pantallas que se descargan al abrirlas: el inicio solo necesita la entrada de cada herramienta, no sus pantallas.
import { pintar } from './html.js';
import { esqueleto, fallo, LIMITE } from './espera.js';

// abrir(m) monta la pantalla con el modulo ya cargado y devuelve su limpieza. Devuelve la limpieza al momento.
// Hasta que la pantalla pinta algo (descarga o datos) se ve un esqueleto.
export function diferido(raiz, cargar, abrir) {
  let fin = null, vivo = true, fallado = false;
  const esq = esqueleto(), ojo = new MutationObserver(() => { if (raiz.childElementCount > 1 || !esq.isConnected) { esq.remove(); ojo.disconnect(); } });
  raiz.append(esq);
  const mal = (e) => { console.warn(e); if (vivo) { fallado = true; pintar(raiz, fallo()); } };
  const t = setTimeout(() => mal(new Error('La pantalla tarda demasiado')), LIMITE);
  cargar().then((m) => {
    clearTimeout(t);
    if (!vivo) return;
    if (fallado) raiz.replaceChildren(); else esq.remove();
    fin = abrir(m) ?? null;
    if (vivo && !raiz.childElementCount) { raiz.append(esq); ojo.observe(raiz, { childList: true }); }
  }).catch((e) => { clearTimeout(t); mal(e); });
  return () => { vivo = false; clearTimeout(t); ojo.disconnect(); fin?.(); };
}
