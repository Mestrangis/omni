// Registro de herramientas. Para anadir una: crea su carpeta y anade aqui una entrada.
//
// El modulo de "cargar" exporta:
//   montar(raiz, partes) -> funcion de limpieza   (partes = trozos de la ruta tras la de la herramienta)
//   montarAdmin(el) -> funcion de limpieza                (opcional: su parte del panel de admin)
// "oscura": true (negro) o un color de fondo para herramientas de pantallas oscuras.
// "propio" (color de fondo): la herramienta tiene su estilo y no lleva el modo oscuro general.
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
    propio: '#E5D9C2', // papel y boletos sobre carton: no lleva el modo oscuro general
    nombre: 'Porras',
    // Boleto con muescas.
    icono: 'M3 5h18v4.2a2.8 2.8 0 0 0 0 5.6V19H3v-4.2a2.8 2.8 0 0 0 0-5.6z',
    color: '#1F2A44',
    ruta: 'porras',
    cargar: () => import('./porras/index.js'),
  },
  {
    id: 'cuentas',
    nombre: 'Cuentas',
    // Ticket de caja.
    icono: 'M5 2l2.300 1.800L9.700 2 12 3.800 14.300 2l2.400 1.800L19 2v20l-2.300-1.800L14.300 22 12 20.200 9.700 22l-2.400-1.800L5 22zm3 5v1.900h8V7zm0 4v1.900h8V11zm0 4v1.900h4.500V15z',
    color: '#1F2A44',
    ruta: 'cuentas',
    propio: '#E5D9C2', // el mismo papel que Porras
    cargar: () => import('./cuentas/index.js'),
  },
  {
    id: 'tierlists',
    nombre: 'Tier lists',
    // Tres tiers con su letra y sus elementos.
    icono: 'M3 4h4.500v4.500H3zm6 0h12v4.500H9zM3 9.800h4.500v4.500H3zm6 0h8.500v4.500H9zM3 15.500h4.500V20H3zm6 0h5V20H9z',
    color: '#3A3D44',
    ruta: 'tierlists',
    cargar: () => import('./tierlists/index.js'),
  },
  {
    id: 'juegos',
    nombre: 'Juegos',
    // Bocadillo de conversacion.
    icono: 'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8.2L6 22v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    color: '#EFE8DA',
    ruta: 'juegos',
    propio: '#EFE8DA', // carton, tinta y mostaza: no lleva el modo oscuro general
    cargar: () => import('./juegos/index.js'),
  },
];
