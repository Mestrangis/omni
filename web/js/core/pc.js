// Pantallas anchas: a partir de aqui algunas herramientas se reparten en columnas. Por debajo, todo como en el movil.
export const pc = matchMedia('(min-width: 1024px)');
// Monta una pantalla y la vuelve a montar si se pasa de ancho a estrecho (o al reves). Devuelve su limpieza.
export function segunAncho(raiz, montar) {
  let fin = montar(pc.matches);
  const cambia = () => { fin?.(); raiz.replaceChildren(); fin = montar(pc.matches); };
  pc.addEventListener('change', cambia);
  return () => { pc.removeEventListener('change', cambia); fin?.(); };
}
// Si una tecla es para la pantalla: ni se esta escribiendo, ni hay nada abierto encima, ni es un atajo del navegador.
export const teclaLibre = (e) => !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing
  && !e.target.closest?.('input, textarea, select, [contenteditable]') && !document.querySelector('.velo, .tl-velo-globo, .crt-escena, .tut');
