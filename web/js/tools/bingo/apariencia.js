// De noche por defecto; el claro se elige dentro de la herramienta y se guarda en este movil.
import * as tema from '../../core/tema.js';

export const claro = () => { try { return localStorage.getItem('bingo-claro') === '1'; } catch { return false; } };
export function vestir() {
  document.documentElement.dataset.bingo = claro() ? 'claro' : 'oscuro';
  tema.aplicar(claro() ? { id: 'bingo', rueda: '#E2483D', propio: '#F6F1E4' } : { id: 'bingo', rueda: '#FF3D7F', oscura: '#0F1115' });
}
export function desvestir() { delete document.documentElement.dataset.bingo; }
export function cambiarTema() {
  try { localStorage.setItem('bingo-claro', claro() ? '0' : '1'); } catch { /* sin almacenamiento */ }
  vestir();
}
