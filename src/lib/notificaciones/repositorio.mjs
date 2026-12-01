import "server-only";

import { pedir } from "../supabase/rest.mjs";
import {
  CAMPOS,
  MINUTOS_EN_CURSO,
  RECLAMO,
  cerrarEnvio as cerrarEnvioCrudo,
  reclamarEnvio as reclamarEnvioCrudo,
} from "./reclamo.mjs";

/**
 * Acceso a `public.notificaciones` por PostgREST.
 *
 * La tabla es el registro de envíos reales. El unique
 * `(lote_id, nro_cliente, canal)` es la llave de idempotencia: el mismo lote no
 * se manda dos veces y un lote nuevo habilita volver a notificar.
 *
 * El protocolo (reclamar → mandar → cerrar) y sus carreras viven en
 * `reclamo.mjs`, que se testea sin red. Acá solo se ata al `pedir` real.
 */

export { CAMPOS, MINUTOS_EN_CURSO, RECLAMO };

export function reclamarEnvio(datos, opciones = {}) {
  return reclamarEnvioCrudo(datos, { pedir, ...opciones });
}

export function cerrarEnvio(datos, opciones = {}) {
  return cerrarEnvioCrudo(datos, { pedir, ...opciones });
}
