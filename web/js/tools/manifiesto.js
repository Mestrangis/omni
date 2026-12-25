// Registro de herramientas. Para anadir una: crea su carpeta y anade aqui una entrada.
//
// El modulo de "cargar" exporta:
//   montar(raiz, partes) -> funcion de limpieza   (partes = trozos de la ruta tras la de la herramienta)
//   montarAdmin(el) -> funcion de limpieza                (opcional: su parte del panel de admin)
// "oscura": true (negro) o un color de fondo para herramientas de pantallas oscuras.
// "rueda": color de la rueda de carga (o el de claro y el de noche).
// "propio" (color de fondo): la herramienta tiene su estilo y no lleva el modo oscuro general.
//
// Hay otro tipo, la "herramienta enlace": { id, nombre, icono_url, color, url }. Abre otra web y no tiene carpeta ni ruta.
// Esas no se escriben aqui: las crea el admin desde su panel (core/enlaces.js) y herramientas() las junta con estas.
import { trazo } from '../core/iconos.js';
import { enlaces } from '../core/enlaces.js';

export const HERRAMIENTAS = [
  {
    id: 'contadores',
    nombre: 'Contadores',
    icono: trazo('contador'),
    color: '#0A0A0B',
    ruta: 'contadores',
    rueda: '#F5F2EA',
    oscura: true,
    cargar: () => import('./contadores/index.js'),
  },
  {
    id: 'cartas',
    nombre: 'Cartas',
    icono: trazo('cartas'),
    color: '#3C4048',
    ruta: 'cartas',
    rueda: ['#3C4048', '#C9CDD6'],
    cargar: () => import('./cartas/index.js'),
  },
  {
    id: 'azar',
    nombre: 'Azar',
    // Dado: los puntos giran al reves que el contorno para que queden huecos con nonzero.
    icono: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm2 3.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm-4 4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2zm8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2z',
    color: '#0F2E27',
    ruta: 'azar',
    rueda: '#E8CF94',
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
    rueda: ['#3366FF', '#7C9BFF'],
    cargar: () => import('./porras/index.js'),
  },
  {
    id: 'cuentas',
    nombre: 'Cuentas',
    // Dos flechas: lo que te deben y lo que debes.
    icono: 'M3 6h12.500V2.500L21.500 8l-6 5.500V10H3zM21 14H8.500v-3.500L2.500 16l6 5.500V18H21z',
    color: '#141518',
    ruta: 'cuentas',
    rueda: ['#141518', '#F2F2EF'],
    cargar: () => import('./cuentas/index.js'),
  },
  {
    id: 'tierlists',
    nombre: 'Tier lists',
    // Tres tiers con su letra y sus elementos.
    icono: 'M3 4h4.500v4.500H3zm6 0h12v4.500H9zM3 9.800h4.500v4.500H3zm6 0h8.500v4.500H9zM3 15.500h4.500V20H3zm6 0h5V20H9z',
    color: '#151515',
    ruta: 'tierlists',
    rueda: ['#E5322D', '#FF6A60'],
    cargar: () => import('./tierlists/index.js'),
  },
  {
    id: 'juegos',
    nombre: 'Juegos',
    // Bocadillo de conversacion.
    icono: 'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8.2L6 22v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    color: '#EFE8DA',
    ruta: 'juegos',
    rueda: '#B98E0E',
    propio: '#EFE8DA', // carton, tinta y mostaza: no lleva el modo oscuro general
    cargar: () => import('./juegos/index.js'),
  },
  {
    id: 'bingo',
    nombre: 'Bingo',
    // Carton de 3x3 con la diagonal marcada.
    icono: 'M3 3h5v5H3zm6.500 0h5v5h-5zM16 3h5v5h-5zM3 9.500h5v5H3zm6.500 0h5v5h-5zm6.500 0h5v5h-5zM3 16h5v5H3zm6.500 0h5v5h-5zm6.500 0h5v5h-5z',
    color: '#0F1115',
    ruta: 'bingo',
    rueda: '#FF3D7F',
    oscura: '#0F1115', // de noche por defecto; el claro se elige dentro (bingo/index.js)
    cargar: () => import('./bingo/index.js'),
  },
  {
    id: 'piques',
    nombre: 'Piques',
    // Rayo entre dos mitades.
    icono: 'M2 4h9L7.500 12H11L8.500 20H2zM15.500 4H22v16H12.500L17 9.500h-3.500z',
    color: '#0B0D12',
    ruta: 'piques',
    rueda: ['#E8262B', '#FF3B3B'],
    cargar: () => import('./piques/index.js'),
  },
  {
    id: 'capsulas',
    nombre: 'Cápsulas',
    // Reloj de arena.
    icono: 'M5 2h14v2.500h-1.500c0 4-2 5.800-3.700 7.500 1.700 1.700 3.700 3.500 3.700 7.500H19V22H5v-2.500h1.500c0-4 2-5.800 3.700-7.500-1.700-1.700-3.700-3.500-3.700-7.500H5z',
    color: '#FF8A5B',
    ruta: 'capsulas',
    rueda: '#FF8A5B',
    cargar: () => import('./capsulas/index.js'),
  },
  {
    id: 'encuestas',
    nombre: 'Encuestas',
    // Pegatina con cara y la esquina levantada.
    icono: 'M12 2a10 10 0 0 1 9.8 12H17a3 3 0 0 0-3 3v4.8A10 10 0 1 1 12 2zM8.6 8a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zm6.8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM7.4 13.4a4.8 4.8 0 0 0 7.2 2.4l-1-1.6a2.9 2.9 0 0 1-4.4-1.5zM15.8 21.6V17a1.2 1.2 0 0 1 1.2-1.2h4.6a10 10 0 0 1-5.8 5.8z',
    color: '#FF5E7E',
    ruta: 'encuestas',
    rueda: '#FF5E7E',
    cargar: () => import('./encuestas/index.js'),
  },
];

// Todo lo que sale en el lanzador de quien tiene la sesion abierta.
export const herramientas = () => [...HERRAMIENTAS, ...enlaces()];
