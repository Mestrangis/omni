// Registro de herramientas. Para anadir una: crea su carpeta y anade aqui una entrada.
//
// El modulo de "cargar" exporta:
//   montar(raiz, partes) -> funcion de limpieza   (partes = trozos de la ruta tras la de la herramienta)
//   resumen()   -> { texto, novedad }             (opcional: lo que dice su ficha en el inicio)
//   actividad() -> [{ id, autor, texto, fecha, enlace }]   (opcional: lo que aporta al feed)
//   montarAdmin(el) -> funcion de limpieza                (opcional: su parte del panel de admin)
//   escucharCambios(f) -> funcion para dejar de escuchar   (opcional: refresca el inicio en directo)
// "oscura": true (negro) o un color de fondo para herramientas de pantallas oscuras.
import { trazo } from '../core/iconos.js';

export const HERRAMIENTAS = [
  {
    id: 'contadores',
    nombre: 'Contadores',
    icono: trazo('contador'),
    color: '#0A0A0B',
    ruta: 'contadores',
    oscura: true,
    cargar: () => import('./contadores/index.js'),
  },
  {
    id: 'cartas',
    nombre: 'Cartas',
    icono: trazo('cartas'),
    color: '#3C4048',
    ruta: 'cartas',
    cargar: () => import('./cartas/index.js'),
  },
  {
    id: 'azar',
    nombre: 'Azar',
    // Dado: los puntos giran al reves que el contorno para que queden huecos con nonzero.
    icono: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm2 3.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2z',
    color: '#0F2E27',
    ruta: 'azar',
    // Pantallas oscuras con el tono del tapete (barra de estado y fondo).
    oscura: '#0F2E27',
    cargar: () => import('./azar/index.js'),
  },
  {
    id: 'porras',
    nombre: 'Porras',
    // Boleto con muescas.
    icono: 'M3 5h18v4.2a2.8 2.8 0 0 0 0 5.6V19H3v-4.2a2.8 2.8 0 0 0 0-5.6z',
    color: '#1F2A44',
    ruta: 'porras',
    cargar: () => import('./porras/index.js'),
  },
  {
    id: 'juegos',
    nombre: 'Juegos',
    // Bocadillo de conversacion.
    icono: 'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8.2L6 22v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    color: '#5B2338',
    ruta: 'juegos',
    oscura: '#0F2E27',
    cargar: () => import('./juegos/index.js'),
  },
];
