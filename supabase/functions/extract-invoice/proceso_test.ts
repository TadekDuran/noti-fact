import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert@1";
import pdf from "pdf-parse";

import { numeroDeNombre } from "./identidad.ts";
import { procesarArchivo, resumirLote, type Subidores } from "./proceso.ts";

/**
 * Recorre la cadena completa de `procesarArchivo` con los PDFs reales de
 * `example_pdf/`. Lo único falso son los subidores: registran qué se habría
 * subido, en vez de escribir en el bucket.
 *
 * Sin muestras reales el test falla: no hay nada honesto que probar.
 */

const DIR_MUESTRAS = new URL("../../../example_pdf/", import.meta.url);

type Subida = { tipo: "identificado" | "cuarentena"; path: string; sha256: string };

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function subidoresQueRegistran(subidas: Subida[], yaExiste = false): Subidores {
  return {
    yaExisteConOtroContenido: async () => yaExiste,
    identificado: async (bytes, identidad) => {
      const path = `${identidad.codigo}/${identidad.numero}.pdf`;
      subidas.push({ tipo: "identificado", path, sha256: await sha256(bytes) });
      return path;
    },
    cuarentena: async (bytes, nombre) => {
      const path = `sin_identificar/${nombre}`;
      subidas.push({ tipo: "cuarentena", path, sha256: await sha256(bytes) });
      return path;
    },
  };
}

async function cargarMuestras(): Promise<
  { nombre: string; bytes: Uint8Array<ArrayBuffer>; texto: string }[]
> {
  const muestras: { nombre: string; bytes: Uint8Array<ArrayBuffer>; texto: string }[] = [];

  for await (const entrada of Deno.readDir(DIR_MUESTRAS)) {
    if (!entrada.isFile || !entrada.name.toLowerCase().endsWith(".pdf")) continue;

    const bytes = await Deno.readFile(new URL(entrada.name, DIR_MUESTRAS));
    const { text } = await pdf(bytes);
    muestras.push({ nombre: entrada.name, bytes, texto: text });
  }

  if (muestras.length === 0) {
    throw new Error(
      `No hay PDFs en ${DIR_MUESTRAS.pathname}. Sin muestras reales este test ` +
        `no prueba nada y no debe pasar en verde.`,
    );
  }

  return muestras.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

const muestras = await cargarMuestras();

Deno.test(`la cadena completa identifica las ${muestras.length} muestras reales`, async () => {
  const subidas: Subida[] = [];
  const resultados = [];

  for (const { nombre, bytes } of muestras) {
    const file = new File([bytes], nombre, { type: "application/pdf" });
    resultados.push(await procesarArchivo(file, subidoresQueRegistran(subidas)));
  }

  // 1) Ningún archivo falló ni quedó sin identificar.
  for (const [i, r] of resultados.entries()) {
    assertEquals(r.error, null, `${r.original_filename}: ${r.error}`);
    assertEquals(r.motivo, null, `${r.original_filename}: ${r.motivo}`);
    assertEquals(r.identificado, true, `${r.original_filename} no quedó identificado`);
    assertEquals(r.numero, numeroDeNombre(r.original_filename));
    assertNotEquals(r.codigo, null);
    // El cliente solo puede existir si el documento imprime la etiqueta.
    if (/Cliente:/i.test(muestras[i].texto)) {
      assertNotEquals(r.cliente, null, `${r.original_filename} imprime 'Cliente:' y no se leyó`);
    } else {
      assertEquals(r.cliente, null, `${r.original_filename} no imprime 'Cliente:'`);
    }
    // 2) El path es determinista y coincide con lo que se subió.
    assertEquals(r.storage_path, `${r.codigo}/${r.numero}.pdf`);
    assertEquals(subidas[i].path, r.storage_path);
    assertEquals(subidas[i].tipo, "identificado");
    // 3) Los bytes subidos son los del PDF original: nada de recodificar.
    assertEquals(subidas[i].sha256, await sha256(muestras[i].bytes));
  }

  // 4) La respuesta del lote completo es un éxito limpio.
  const { cuerpo, status } = resumirLote(resultados);
  assertEquals(status, 200);
  assertEquals(cuerpo.success, true);
  assertEquals(cuerpo.resumen, {
    total: muestras.length,
    exitosos: muestras.length,
    fallidos: 0,
    identificados: muestras.length,
    sinIdentificar: 0,
  });
});

Deno.test("si el nombre contradice al PDF, manda el contenido y se advierte", async () => {
  const { nombre, bytes } = muestras[0];
  const identidadEsperada = numeroDeNombre(nombre)!;

  // Nombre derivado del número real, corrido uno: no coincide por azar.
  // El documento es el mismo; el nombre no puede bloquear el cruce.
  const nombreMentiroso = `comprobante_${identidadEsperada + 1}.pdf`;
  const subidas: Subida[] = [];
  const resultado = await procesarArchivo(
    new File([bytes], nombreMentiroso, { type: "application/pdf" }),
    subidoresQueRegistran(subidas),
  );

  assertEquals(resultado.identificado, true);
  assertEquals(resultado.numero, identidadEsperada);
  assert(resultado.motivo?.startsWith("advertencia_identidad:") ?? false, String(resultado.motivo));
  assertEquals(subidas.length, 1);
  assertEquals(subidas[0].tipo, "identificado");
  assertEquals(subidas[0].path, `${resultado.codigo}/${identidadEsperada}.pdf`);
  assertEquals(subidas[0].sha256, await sha256(bytes));
  assertEquals(resumirLote([resultado]).cuerpo.success, true);
});

Deno.test("si el path ya existe con otro contenido, no se sobrescribe", async () => {
  const { nombre, bytes } = muestras[0];
  const subidas: Subida[] = [];
  const resultado = await procesarArchivo(
    new File([bytes], nombre, { type: "application/pdf" }),
    subidoresQueRegistran(subidas, /* yaExiste */ true),
  );

  assertEquals(resultado.identificado, false);
  assert(
    resultado.motivo?.startsWith("conflicto_almacenamiento:") ?? false,
    String(resultado.motivo),
  );
  assertEquals(subidas.length, 1);
  assertEquals(subidas[0].tipo, "cuarentena");
  assertEquals(subidas[0].sha256, await sha256(bytes));
});

Deno.test("un archivo que no es PDF se rechaza sin subir nada", async () => {
  const subidas: Subida[] = [];
  const resultado = await procesarArchivo(
    new File([new Uint8Array([1, 2, 3])], "nota.txt", { type: "text/plain" }),
    subidoresQueRegistran(subidas),
  );

  assertEquals(resultado.error, "El archivo no es un PDF");
  assertEquals(resultado.identificado, false);
  assertEquals(subidas.length, 0);
});

Deno.test("un PDF ilegible reporta el error y no rompe el lote", async () => {
  const subidas: Subida[] = [];
  const resultado = await procesarArchivo(
    new File([new TextEncoder().encode("esto no es un pdf")], "roto.pdf", {
      type: "application/pdf",
    }),
    subidoresQueRegistran(subidas),
  );

  assertNotEquals(resultado.error, null);
  assertEquals(resultado.identificado, false);
  assertEquals(subidas.length, 0);
  assertEquals(resumirLote([resultado]).status, 400);
});

function subidoresQueNoDebenLlamarse(llamadas: {
  yaExiste: number;
  identificado: number;
  cuarentena: number;
}): Subidores {
  return {
    yaExisteConOtroContenido: async () => {
      llamadas.yaExiste++;
      throw new Error("Storage no debe tocarse en modo identificar");
    },
    identificado: async () => {
      llamadas.identificado++;
      throw new Error("Storage no debe tocarse en modo identificar");
    },
    cuarentena: async () => {
      llamadas.cuarentena++;
      throw new Error("Storage no debe tocarse en modo identificar");
    },
  };
}

Deno.test("en modo identificar no toca Storage en ninguna muestra", async () => {
  for (const { nombre, bytes } of muestras) {
    const llamadas = { yaExiste: 0, identificado: 0, cuarentena: 0 };

    const resultado = await procesarArchivo(
      new File([bytes], nombre, { type: "application/pdf" }),
      subidoresQueNoDebenLlamarse(llamadas),
      { almacenar: false },
    );

    assertEquals(resultado.error, null, nombre);
    assertEquals(resultado.identificado, true, nombre);
    assertEquals(resultado.storage_path, null, nombre);
    assertEquals(llamadas, { yaExiste: 0, identificado: 0, cuarentena: 0 }, nombre);
  }
});

Deno.test("en modo identificar un PDF sin identidad no va a cuarentena", async () => {
  const cuerpo = [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    "4 0 obj << /Length 43 >> stream",
    "BT /F1 12 Tf 100 100 Td (Hola mundo) Tj ET",
    "endstream endobj",
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    "trailer << /Root 1 0 R >>",
    "%%EOF",
  ].join("\n");

  const llamadas = { yaExiste: 0, identificado: 0, cuarentena: 0 };

  const resultado = await procesarArchivo(
    new File([new TextEncoder().encode(cuerpo)], "sindatos.pdf", {
      type: "application/pdf",
    }),
    subidoresQueNoDebenLlamarse(llamadas),
    { almacenar: false },
  );

  assertEquals(resultado.identificado, false);
  assertEquals(resultado.storage_path, null);
  assertEquals(llamadas, { yaExiste: 0, identificado: 0, cuarentena: 0 });
});
