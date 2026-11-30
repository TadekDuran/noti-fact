/**
 * Posicionamiento de un menú flotante junto al botón que lo abre.
 *
 * Puro: recibe el rectángulo del botón y el tamaño de la ventana, y devuelve
 * coordenadas fijas que nunca dejan el menú fuera de la vista. Abre debajo del
 * botón; si no hay lugar, arriba. Se alinea a la derecha del botón y se corre
 * hacia adentro en los bordes.
 */

const SEPARACION = 4;
const MARGEN = 8;

export function posicionMenu(rect, opciones = {}) {
  const {
    ancho = 184,
    alto = 84,
    margen = MARGEN,
    anchoVentana = 0,
    altoVentana = 0,
  } = opciones;

  const abreAbajo = rect.bottom + SEPARACION + alto <= altoVentana;
  const top = abreAbajo
    ? rect.bottom + SEPARACION
    : rect.top - alto - SEPARACION;

  const derecha = Math.max(margen, anchoVentana - ancho - margen);
  const left = Math.min(Math.max(rect.right - ancho, margen), derecha);

  return { top: Math.max(margen, top), left };
}
