import test from "node:test";
import assert from "node:assert/strict";

import {
  BUCKET,
  nombreArchivoPdf,
  rutaValida,
  urlObjeto,
} from "./rutas.mjs";

test("BUCKET es el bucket privado de comprobantes", () => {
  assert.equal(BUCKET, "facturas_pdf");
});

test("una ruta relativa a un objeto del bucket es válida", () => {
  assert.equal(rutaValida("FEA/97213.pdf"), true);
  assert.equal(rutaValida("sin_identificar/comprobante.pdf"), true);
  assert.equal(rutaValida("con espacios/a b.pdf"), true);
  assert.equal(rutaValida("tmp/FEA/97213.pdf"), true);
});

test("una ruta vacía o no textual se rechaza", () => {
  for (const valor of [null, undefined, "", "   ", 123, {}, []]) {
    assert.equal(rutaValida(valor), false, String(valor));
  }
});

test("una ruta que escapa del bucket se rechaza", () => {
  for (const valor of [
    "/FEA/97213.pdf",
    "../secreto.pdf",
    "FEA/../../secreto.pdf",
    "FEA/./97213.pdf",
    "FEA\\97213.pdf",
    "FEA//97213.pdf",
    "FEA/97213.pdf\0",
    "C:/Windows/win.ini",
    "./FEA/97213.pdf",
    "FEA/97213.pdf ",
  ]) {
    assert.equal(rutaValida(valor), false, valor);
  }
});

test("una ruta absurda de larga se rechaza", () => {
  assert.equal(rutaValida("a/".repeat(400) + "x.pdf"), false);
});

test("urlObjeto arma la URL de Storage y normaliza la barra final", () => {
  assert.equal(
    urlObjeto("https://proyecto.supabase.co/", "FEA/97213.pdf"),
    "https://proyecto.supabase.co/storage/v1/object/facturas_pdf/FEA/97213.pdf",
  );
  assert.equal(
    urlObjeto("https://proyecto.supabase.co", "FEA/97213.pdf"),
    "https://proyecto.supabase.co/storage/v1/object/facturas_pdf/FEA/97213.pdf",
  );
});

test("urlObjeto codifica cada segmento pero no las barras", () => {
  assert.equal(
    urlObjeto("https://x.supabase.co", "con espacios/a b.pdf"),
    "https://x.supabase.co/storage/v1/object/facturas_pdf/con%20espacios/a%20b.pdf",
  );
});

test("urlObjeto rechaza una ruta inválida", () => {
  assert.throws(() => urlObjeto("https://x.supabase.co", "../x.pdf"));
  assert.throws(() => urlObjeto("", "FEA/97213.pdf"));
});

test("nombreArchivoPdf usa código, letra y número", () => {
  assert.equal(
    nombreArchivoPdf({ codigo: "FEA", numero: 97213, letra: "A" }),
    "FEA-A-97213.pdf",
  );
  assert.equal(
    nombreArchivoPdf({ codigo: "CEA", numero: 14068 }),
    "CEA-14068.pdf",
  );
});

test("nombreArchivoPdf limpia caracteres raros", () => {
  assert.equal(
    nombreArchivoPdf({ codigo: "F/E", numero: 1, letra: "A" }),
    "FE-A-1.pdf",
  );
});

test("nombreArchivoPdf cae a un nombre genérico sin identidad", () => {
  assert.equal(nombreArchivoPdf({}), "comprobante.pdf");
  assert.equal(nombreArchivoPdf({ codigo: "FEA" }), "comprobante.pdf");
  assert.equal(nombreArchivoPdf({ numero: 12 }), "comprobante.pdf");
});

test("rechaza traversal codificado, unicode, controles y barras repetidas", () => {
  for (const valor of [
    "FEA/%2e%2e/x.pdf",
    "FEA/%2f..%2fx.pdf",
    "FEA/caf\u00e9.pdf",
    "FEA/x\u007f.pdf",
    "FEA/x.pdf/",
    "FEA/..",
  ]) {
    assert.equal(rutaValida(valor), false, valor);
  }
});

test("acepta el segmento que genera la cuarentena de extract-invoice", () => {
  // 13 dígitos + 8 de uuid + nombre recortado a 120 = 143 caracteres.
  const seguro = `${"b".repeat(116)}.pdf`;
  const segmento = `${"1".repeat(13)}_${"a".repeat(8)}_${seguro}`;

  assert.equal(segmento.length, 143);
  assert.equal(rutaValida(`sin_identificar/${segmento}`), true);
  assert.equal(rutaValida(`${"a".repeat(201)}/x.pdf`), false);
});

test("urlObjeto conserva las barras y no codifica el separador", () => {
  const url = urlObjeto("https://x.supabase.co///", "con espacios/a b.pdf");

  assert.equal(
    url,
    "https://x.supabase.co/storage/v1/object/facturas_pdf/con%20espacios/a%20b.pdf",
  );
  assert.equal(url.includes("%2F"), false);
});

test("nombreArchivoPdf es seguro para el header", () => {
  const nombre = nombreArchivoPdf({
    codigo: 'F\r\nE: A"',
    numero: "1/2",
    letra: '"',
  });

  assert.equal(nombre, "FEA-12.pdf");
  assert.equal(/[\r\n":/\\]/.test(nombre), false);
});
