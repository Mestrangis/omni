// Registro de herramientas. Para anadir una: crea su carpeta y anade aqui una entrada.
//
// El modulo de "cargar" exporta:
//   montar(raiz, partes) -> funcion de limpieza   (partes = trozos de la ruta tras la de la herramienta)
//   resumen()   -> { texto, novedad }             (opcional: lo que dice su ficha en el inicio)
//   actividad() -> [{ id, autor, texto, fecha, enlace }]   (opcional: lo que aporta al feed)
//   montarAdmin(el) -> funcion de limpieza                (opcional: su parte del panel de admin)
//   escucharCambios(f) -> funcion para dejar de escuchar   (opcional: refresca el inicio en directo)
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
];
