import { assertEquals } from "jsr:@std/assert@1"

import {
  extraerIdentidad,
  extraerPuntoVenta,
  extraerCliente,
  numeroDeNombre,
} from "./identidad.ts"

// Mismos casos que src/lib/comprobantes/pdf-texto.test.mjs. Si una de las dos
// copias cambia sin la otra, uno de los dos tests falla.
// Datos ficticios con la forma del texto real: las muestras del cliente no se
// commitean.

const FACTURA_A = [
  "A",
  "Cod.",
  "18/11/2026Fecha:",
  "Nro: 00007-00097213",
  "FACTURA",
  "Cliente: AUSTRAL TECH S.A.",
  "CUIT:",
  "Total : $31,169.98",
  "CODIGO / NRO: FEA 97213",
  "ORIGINAL",
].join("\n")

const NOTA_CREDITO_A = [
  "A",
  "Nro: 00007-00014068",
  "NOTA DE CREDITO",
  "Cliente: AUSTRAL TECH S.A.",
  "CODIGO / NRO: CEA 14068",
].join("\n")

const FACTURA_INT = [
  "JORGE LEDESMA int",
  "Cliente",
  "CODIGO / NRO: 281555",
  "FECHA: 26/11/2026",
  "21430 FCN",
  "USUARIO: sa",
  "CODIGO / NRO:",
  "USUARIO: ",
  "FCN 281555",
  "sa",
  "Total",
  "984,000.00",
].join("\n")

Deno.test("lee la identidad del formato estándar", () => {
  assertEquals(extraerIdentidad(FACTURA_A), { codigo: "FEA", numero: 97213 })
  assertEquals(extraerIdentidad(NOTA_CREDITO_A), { codigo: "CEA", numero: 14068 })
})

Deno.test("lee la identidad del layout de Factura Int.", () => {
  assertEquals(extraerIdentidad(FACTURA_INT), { codigo: "FCN", numero: 281555 })
})

Deno.test("el código sale del contenido, no del nombre del archivo", () => {
  assertEquals(extraerIdentidad(NOTA_CREDITO_A), { codigo: "CEA", numero: 14068 })
})

Deno.test("devuelve null cuando no hay identidad reconocible", () => {
  for (const texto of ["", "   ", "TOTAL 1000", "CODIGO / NRO:", null, undefined]) {
    assertEquals(extraerIdentidad(texto), null, String(texto))
  }
})

Deno.test("el CAE y los hexadecimales no se confunden con un código", () => {
  const texto = [
    "CODIGO / NRO:",
    "86463306010141CAE:",
    "F8BBB8F0B4DBCE4FE9EF8458CF3169DB5083476FF0241E93D7C93D3960F8BBB8F",
  ].join("\n")

  assertEquals(extraerIdentidad(texto), null)
})

Deno.test("extrae el punto de venta cuando el layout lo trae", () => {
  assertEquals(extraerPuntoVenta(FACTURA_A), 7)
  assertEquals(extraerPuntoVenta(NOTA_CREDITO_A), 7)
  assertEquals(extraerPuntoVenta(FACTURA_INT), null)
})

Deno.test("extrae la razón social impresa", () => {
  assertEquals(extraerCliente(FACTURA_A), "AUSTRAL TECH S.A.")
  assertEquals(extraerCliente(FACTURA_INT), null)
})

Deno.test("el número del nombre del archivo es el último grupo numérico", () => {
  assertEquals(numeroDeNombre("FacturaAElectronica_97371.pdf"), 97371)
  assertEquals(numeroDeNombre("N.C.AElectronica_14088.pdf"), 14088)
  assertEquals(numeroDeNombre("FacturaInt._281555.pdf"), 281555)
  assertEquals(numeroDeNombre("14068.pdf"), 14068)
  assertEquals(numeroDeNombre("1680000000000_ab12cd34_factura_97213.pdf"), 97213)
  assertEquals(numeroDeNombre("comprobante.pdf"), null)
})
