import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert@1";
import pdf from "pdf-parse";

import {
  analizarComprobante,
  extraerCliente,
  extraerIdentidad,
  extraerPuntoVenta,
  numeroDeNombre,
} from "./identidad.ts";

/**
 * Estos tests NO inventan texto: leen los PDFs reales de `example_pdf/` y
 * ejecutan `pdf-parse` sobre ellos, igual que la Edge Function en producción.
 *
 * El test viejo construía strings a mano con "CODIGO / NRO: FEA 97213". Ese
 * texto nunca existe en un PDF real: `pdf-parse` emite `FEA97213` pegado y en
 * otra línea. Por eso el test pasaba en verde mientras el producto fallaba con
 * todos los comprobantes.
 *
 * Regla: si las muestras no están, el test falla con un mensaje claro en vez de
 * pasar sin probar nada.
 */

const DIR_MUESTRAS = new URL("../../../example_pdf/", import.meta.url);

type Muestra = {
  nombre: string;
  texto: string;
};

async function cargarMuestras(): Promise<Muestra[]> {
  const muestras: Muestra[] = [];

  for await (const entrada of Deno.readDir(DIR_MUESTRAS)) {
    if (!entrada.isFile || !entrada.name.toLowerCase().endsWith(".pdf")) continue;

    const bytes = await Deno.readFile(new URL(entrada.name, DIR_MUESTRAS));
    const { text } = await pdf(bytes);
    muestras.push({ nombre: entrada.name, texto: text });
  }

  if (muestras.length === 0) {
    throw new Error(
      `No hay PDFs en ${DIR_MUESTRAS.pathname}. Las muestras reales son ` +
        `obligatorias para validar la extracción: sin ellas este test no ` +
        `prueba nada y no debe pasar en verde.`,
    );
  }

  return muestras.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

const muestras = await cargarMuestras();

/** Códigos AFIP que el producto reconoce, en el orden en que se declaran. */
const CODIGOS = ["FEA", "FEB", "FCE", "FCN", "CEA", "CEB", "CNN", "ANT", "ANN"];
const PATRON_CODIGO = new RegExp(`\\b(${CODIGOS.join("|")})\\d{1,8}\\b`, "i");

Deno.test(`hay muestras reales para probar (${muestras.length})`, () => {
  assert(muestras.length > 0);
});

for (const { nombre, texto } of muestras) {
  Deno.test(`${nombre}: la identidad coincide con el nombre del archivo`, () => {
    const identidad = extraerIdentidad(texto);
    assertNotEquals(identidad, null, `no se pudo leer la identidad de ${nombre}`);

    const delNombre = numeroDeNombre(nombre);
    assertNotEquals(delNombre, null, `el nombre ${nombre} no tiene número`);
    assertEquals(
      identidad!.numero,
      delNombre,
      `el PDF dice ${identidad!.numero} y el nombre dice ${delNombre}`,
    );
  });

  Deno.test(`${nombre}: el código concuerda con el tipo de comprobante`, () => {
    const identidad = extraerIdentidad(texto);
    assertNotEquals(identidad, null);

    // Fuente independiente: el título impreso en el documento.
    if (/NOTA DE CREDITO/i.test(texto)) {
      assert(
        identidad!.codigo.startsWith("C"),
        `el documento dice NOTA DE CREDITO pero el código es ${identidad!.codigo}`,
      );
    } else if (/FACTURA/i.test(texto)) {
      assert(
        identidad!.codigo.startsWith("F"),
        `el documento dice FACTURA pero el código es ${identidad!.codigo}`,
      );
    }

    assert(
      CODIGOS.includes(identidad!.codigo),
      `código fuera de la lista cerrada: ${identidad!.codigo}`,
    );
  });

  Deno.test(`${nombre}: el resto del documento no produce una identidad falsa`, () => {
    // Quitamos la única ocurrencia real de "CODIGO + número" y dejamos intacto
    // todo el ruido del documento (CAE, hexadecimales, CUIT, importes). Si la
    // extracción devuelve algo acá, está adivinando.
    const limpio = texto.replace(PATRON_CODIGO, "SIN_IDENTIDAD");
    assert(PATRON_CODIGO.test(texto), `no se encontró identidad para neutralizar en ${nombre}`);
    assertEquals(extraerIdentidad(limpio), null, `${nombre} produjo una identidad falsa`);
  });

  // Pin de regresión sobre el encabezado real (`Nro:00007-00097213`). No es un
  // oráculo independiente: usa la misma forma que producción. Lo que garantiza
  // es que un cambio futuro no rompa estos layouts ni invente un punto de venta
  // cuando el documento no lo imprime (Factura Int.).
  Deno.test(`${nombre}: el punto de venta aparece si y solo si el PDF lo imprime`, () => {
    const impreso = /Nro:\s*(\d{4,5})-\d{1,8}/i.exec(texto);
    const esperado = impreso ? Number(impreso[1]) : null;

    assertEquals(extraerPuntoVenta(texto), esperado);
  });

  Deno.test(`${nombre}: el cliente se lee solo si el PDF lo imprime`, () => {
    const cliente = extraerCliente(texto);

    if (!/Cliente:/i.test(texto)) {
      assertEquals(cliente, null, "el layout no imprime 'Cliente:'");
      return;
    }

    assertNotEquals(cliente, null, `el PDF imprime 'Cliente:' pero no se leyó en ${nombre}`);
    assert(cliente!.length > 0);
    assert(
      !/\b\p{L}(?: \p{L}){3,}\b/u.test(cliente!),
      `el nombre quedó con espaciado letra por letra: ${cliente}`,
    );
    assertEquals(cliente, cliente!.replace(/\s+/g, " ").trim());
  });

  Deno.test(`${nombre}: con el nombre correcto queda identificado y sin motivo`, () => {
    const analisis = analizarComprobante(texto, nombre);

    assertEquals(analisis.estado, "identificado");
    assertEquals(analisis.motivo, null);
    assertEquals(analisis.identidad?.numero, numeroDeNombre(nombre));
  });

  Deno.test(`${nombre}: si el nombre contradice, manda el contenido y se advierte`, () => {
    const identidad = extraerIdentidad(texto);
    assertNotEquals(identidad, null);

    // Nombre derivado del número real, corrido uno: nunca coincide por azar.
    // Es el caso de un archivo renombrado o descargado como `factura (1).pdf`:
    // el nombre no puede dejar el comprobante en revisión para siempre.
    const nombreMentiroso = `comprobante_${identidad!.numero + 1}.pdf`;
    const analisis = analizarComprobante(texto, nombreMentiroso);

    assertEquals(analisis.estado, "identificado");
    assertEquals(analisis.identidad?.numero, identidad!.numero);
    assert(analisis.motivo?.startsWith("advertencia_identidad:") ?? false);
  });

  Deno.test(`${nombre}: sin identidad en el texto no se inventa una`, () => {
    const analisis = analizarComprobante(
      texto.replace(PATRON_CODIGO, "SIN_IDENTIDAD"),
      nombre,
    );

    assertEquals(analisis.estado, "sin_identidad");
    assertEquals(analisis.identidad, null);
  });
}
