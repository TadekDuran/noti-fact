/**
 * Resumen humano de una importación de cartera.
 *
 * `POST /api/clientes/import` devuelve conteos y tres listas de problemas
 * (`rechazados`, `duplicados`, `advertencias`). El aviso al usuario tiene que
 * decir la verdad sobre las tres: un import que guardó 4 filas y rechazó 20 no
 * es un éxito limpio, y un import que no guardó nada no es un éxito.
 *
 * `importados` cuenta solo las filas que se escribieron: un cliente que llegó
 * idéntico al que ya estaba no se actualizó, así que no se reporta.
 *
 * Vive aparte del componente porque es lógica pura: se testea con
 * `node --test`, sin navegador ni fetch.
 */

/**
 * @param {{
 *   importados?: number,
 *   nuevos?: number,
 *   actualizados?: number,
 *   sinCambios?: number,
 *   filas?: number,
 *   rechazados?: Array<unknown>,
 *   duplicados?: Array<unknown>,
 *   advertencias?: Array<unknown>,
 * }} resultado
 * @returns {{ mensaje: string, tono: 'positive'|'warning'|'neutral' }}
 */
export function mensajeImportacion(resultado = {}) {
  const importados = numero(resultado.importados);
  const nuevos = numero(resultado.nuevos);
  const actualizados = numero(resultado.actualizados);
  const filas = numero(resultado.filas);
  const sinCambios = numero(resultado.sinCambios);
  const rechazados = cantidad(resultado.rechazados);
  const duplicados = cantidad(resultado.duplicados);
  const advertencias = cantidad(resultado.advertencias);

  const problemas = [];
  if (rechazados > 0) problemas.push(`${rechazados} fila(s) rechazada(s)`);
  if (duplicados > 0) {
    problemas.push(`${duplicados} código(s) duplicado(s) en el archivo`);
  }
  if (advertencias > 0) problemas.push(`${advertencias} advertencia(s)`);

  if (importados === 0) {
    if (rechazados > 0) {
      return {
        mensaje: `No se importó ningún cliente: ${problemas.join(". ")}.`,
        tono: "warning",
      };
    }

    if (filas > 0 || sinCambios > 0) {
      const alDia = sinCambios > 0 ? sinCambios : filas;
      const base = `Sin cambios: ${alDia} cliente(s) ya estaban al día.`;

      return {
        mensaje: problemas.length > 0 ? `${base} ${problemas.join(". ")}.` : base,
        tono: problemas.length > 0 ? "warning" : "neutral",
      };
    }

    return {
      mensaje: "La planilla no traía clientes para importar.",
      tono: "warning",
    };
  }

  return {
    mensaje: `Cartera actualizada: ${nuevos} nuevo(s), ${actualizados} actualizado(s).${
      problemas.length > 0 ? ` ${problemas.join(". ")}.` : ""
    }`,
    tono: problemas.length > 0 ? "warning" : "positive",
  };
}

function numero(valor) {
  return Number.isFinite(valor) ? valor : 0;
}

function cantidad(valor) {
  if (Array.isArray(valor)) return valor.length;
  return Number.isFinite(valor) ? valor : 0;
}

/**
 * Resumen previo a una importación de cartera.
 *
 * `nuevos` y `actualizados` salen del preview (`?preview=1`), que lee el archivo
 * y compara contra la base sin escribir nada. `puedeImportar` es falso cuando la
 * planilla no trae ningún cambio: confirmar solo reescribiría lo mismo.
 *
 * @param {{ nuevos?: number, actualizados?: number, sinCambios?: number }} resumen
 * @returns {{ mensaje: string, puedeImportar: boolean }}
 */
export function mensajeConfirmacionImportacion(resumen = {}) {
  const nuevos = numero(resumen.nuevos);
  const actualizados = numero(resumen.actualizados);

  if (nuevos > 0 && actualizados > 0) {
    return {
      mensaje: `Se van a crear ${nuevos} cliente(s) nuevo(s) y actualizar ${actualizados} existente(s).`,
      puedeImportar: true,
    };
  }

  if (nuevos > 0) {
    return {
      mensaje: `Se van a crear ${nuevos} cliente(s) nuevo(s).`,
      puedeImportar: true,
    };
  }

  if (actualizados > 0) {
    return {
      mensaje: `Se van a actualizar ${actualizados} cliente(s) existente(s).`,
      puedeImportar: true,
    };
  }

  const rechazados = cantidad(resumen.rechazados);
  const sinCambios = numero(resumen.sinCambios);

  // Si no quedó ninguna fila válida, decir "al día" sería mentir: no hay
  // clientes con los que comparar.
  if (rechazados > 0 && sinCambios === 0) {
    return {
      mensaje: `No hay filas válidas para importar: ${rechazados} fila(s) rechazada(s).`,
      puedeImportar: false,
    };
  }

  return {
    mensaje:
      "No hay cambios para aplicar: los clientes del archivo ya están al día.",
    puedeImportar: false,
  };
}
