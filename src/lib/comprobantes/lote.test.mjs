import assert from "node:assert/strict";
import test from "node:test";

import { armarLote } from "./lote.mjs";

function comprobante(overrides = {}) {
  return {
    codigo: "FEA",
    numero: 97213,
    cliente_codigo: "10001",
    cuit: "30712345678",
    razon_social: "AUSTRAL TECH S.A.",
    fecha: "2026-11-20",
    fecha_vencimiento: "2026-12-20",
    fecha_pago: null,
    fecha_anulacion: null,
    estado: "PEN",
    condicion_venta: "30 dias",
    letra: "A",
    moneda: "PES",
    total: 31169.98,
    saldo: 31169.98,
    es_nota_credito: false,
    notificable: true,
    motivo_no_notificable: null,
    ...overrides,
  };
}

function archivo(overrides = {}) {
  return {
    archivo: "comprobante.pdf",
    codigo: "FEA",
    numero: 97213,
    storage_path: "FEA/97213.pdf",
    identificado: true,
    motivo: null,
    ...overrides,
  };
}

test("agrupa los comprobantes de un mismo cliente en un paquete", () => {
  const lote = armarLote({
    validas: [
      comprobante({ codigo: "FEA", numero: 1, saldo: 100 }),
      comprobante({ codigo: "CEA", numero: 2, saldo: -30, es_nota_credito: true }),
    ],
    archivos: [
      archivo({ codigo: "FEA", numero: 1, storage_path: "FEA/1.pdf" }),
      archivo({ codigo: "CEA", numero: 2, storage_path: "CEA/2.pdf" }),
    ],
  });

  assert.equal(lote.paquetes.length, 1);
  assert.equal(lote.paquetes[0].cliente_codigo, "10001");
  assert.equal(lote.paquetes[0].comprobantes.length, 2);
  assert.equal(lote.paquetes[0].saldo, 70);
  assert.equal(lote.paquetes[0].completo, true);
});

test("separa clientes distintos en paquetes distintos", () => {
  const lote = armarLote({
    validas: [
      comprobante({ cliente_codigo: "10001", numero: 1 }),
      comprobante({ cliente_codigo: "10002", numero: 2, razon_social: "OTRO CLIENTE" }),
    ],
  });

  assert.equal(lote.paquetes.length, 2);
  assert.deepEqual(
    lote.paquetes.map((p) => p.cliente_codigo),
    ["10001", "10002"],
  );
});

test("adjunta el PDF por identidad de codigo y numero", () => {
  const lote = armarLote({
    validas: [comprobante({ codigo: "CEA", numero: 14068 })],
    archivos: [archivo({ codigo: "CEA", numero: 14068, storage_path: "CEA/14068.pdf" })],
  });

  assert.equal(lote.paquetes[0].comprobantes[0].pdf, "CEA/14068.pdf");
  assert.equal(lote.paquetes[0].completo, true);
});

test("compara el numero como entero, no como texto", () => {
  const lote = armarLote({
    validas: [comprobante({ codigo: "FEA", numero: 42 })],
    archivos: [archivo({ codigo: "FEA", numero: "00042", storage_path: "FEA/42.pdf" })],
  });

  assert.equal(lote.paquetes[0].comprobantes[0].pdf, "FEA/42.pdf");
  assert.equal(lote.resumen.sinPdf, 0);
});

test("un comprobante sin PDF se reporta y el paquete queda incompleto", () => {
  const lote = armarLote({ validas: [comprobante()], archivos: [] });

  assert.equal(lote.paquetes[0].comprobantes[0].pdf, null);
  assert.equal(lote.paquetes[0].completo, false);
  assert.equal(lote.resumen.sinPdf, 1);
  assert.deepEqual(lote.sinPdf, [
    {
      codigo: "FEA",
      numero: 97213,
      cliente_codigo: "10001",
      razon_social: "AUSTRAL TECH S.A.",
      motivo: "sin_archivo",
    },
  ]);
});

test("un PDF que no corresponde a ningun comprobante se reporta, no se descarta", () => {
  const lote = armarLote({
    validas: [comprobante()],
    archivos: [archivo({ codigo: "FEA", numero: 99999, storage_path: "FEA/99999.pdf" })],
  });

  assert.equal(lote.resumen.archivosSinComprobante, 1);
  assert.equal(lote.archivosSinComprobante[0].storage_path, "FEA/99999.pdf");
});

test("dos PDFs para la misma identidad no se resuelven al azar", () => {
  const lote = armarLote({
    validas: [comprobante()],
    archivos: [
      archivo({ archivo: "a.pdf", storage_path: "FEA/97213.pdf" }),
      archivo({ archivo: "b.pdf", storage_path: "tmp/FEA/97213.pdf" }),
    ],
  });

  assert.equal(lote.paquetes[0].comprobantes[0].pdf, null);
  assert.equal(lote.resumen.archivosDuplicados, 1);
  assert.equal(lote.sinPdf[0].motivo, "archivo_ambiguo");
});

test("un archivo sin identidad se reporta aparte", () => {
  const lote = armarLote({
    validas: [comprobante()],
    archivos: [
      archivo({
        codigo: null,
        numero: null,
        storage_path: "sin_identificar/comprobante.pdf",
        identificado: false,
        motivo: "sin_identidad",
      }),
    ],
  });

  assert.equal(lote.resumen.archivosSinIdentificar, 1);
  assert.equal(lote.archivosSinIdentificar[0].motivo, "sin_identidad");
});

test("expone las entradas planas que se persisten por lote", () => {
  const lote = armarLote({
    validas: [
      comprobante({ codigo: "FEA", numero: 1, saldo: 100 }),
      comprobante({ codigo: "CEA", numero: 2, saldo: -30, es_nota_credito: true }),
    ],
    archivos: [archivo({ codigo: "FEA", numero: 1, storage_path: "FEA/1.pdf" })],
  });

  assert.equal(lote.resumen.entradas, 2);
  assert.deepEqual(lote.entradas, [
    {
      nro_cliente: 10001,
      razon_social: "AUSTRAL TECH S.A.",
      fecha: "2026-11-20",
      codigo: "FEA",
      numero: 1,
      letra: "A",
      fecha_vencimiento: "2026-12-20",
      pdf_path: "FEA/1.pdf",
    },
    {
      nro_cliente: 10001,
      razon_social: "AUSTRAL TECH S.A.",
      fecha: "2026-11-20",
      codigo: "CEA",
      numero: 2,
      letra: "A",
      fecha_vencimiento: "2026-12-20",
      pdf_path: null,
    },
  ]);
  assert.equal("saldo" in lote.entradas[0], false);
  assert.equal("total" in lote.entradas[0], false);
});

test("las entradas planas excluyen no notificables y duplicadas", () => {
  const lote = armarLote({
    validas: [
      comprobante({ numero: 1 }),
      comprobante({
        numero: 2,
        saldo: 0,
        notificable: false,
        motivo_no_notificable: "saldo_cero",
      }),
      comprobante({ numero: 1, saldo: 999 }),
    ],
  });

  assert.equal(lote.entradas.length, 0);
  assert.equal(lote.resumen.entradas, 0);
});

test("un comprobante no notificable no entra en el paquete", () => {
  const lote = armarLote({
    validas: [
      comprobante(),
      comprobante({
        numero: 2,
        saldo: 0,
        notificable: false,
        motivo_no_notificable: "saldo_cero",
      }),
    ],
  });

  assert.equal(lote.paquetes[0].comprobantes.length, 1);
  assert.equal(lote.resumen.noNotificables, 1);
  assert.equal(lote.noNotificables[0].motivo, "saldo_cero");
});

test("una identidad repetida en la planilla se excluye y se reporta", () => {
  const lote = armarLote({
    validas: [comprobante(), comprobante({ saldo: 999 })],
  });

  assert.equal(lote.paquetes.length, 0);
  assert.equal(lote.resumen.duplicadas, 1);
  assert.deepEqual(lote.duplicadas, [{ codigo: "FEA", numero: 97213, cantidad: 2 }]);
});

test("las filas rechazadas se reportan y no entran en el lote", () => {
  const rechazadas = [{ fila: 7, motivo: "numero_invalido", codigo: "FEA", numero: "" }];
  const lote = armarLote({ validas: [comprobante()], rechazadas });

  assert.equal(lote.resumen.rechazadas, 1);
  assert.equal(lote.paquetes[0].comprobantes.length, 1);
});

function contacto(overrides = {}) {
  return {
    razon_social: "AUSTRAL TECH S.A.",
    emails: ["austral@example.com"],
    telefonos: ["5491151022658"],
    ...overrides,
  };
}

test("cada paquete incluye el contacto del cliente", () => {
  const lote = armarLote({
    validas: [comprobante()],
    contactos: { "10001": contacto() },
  });

  assert.deepEqual(lote.paquetes[0].contacto, contacto());
  assert.equal(lote.paquetes[0].tieneContacto, true);
  assert.equal(lote.resumen.paquetesConContacto, 1);
  assert.equal(lote.resumen.sinContacto, 0);
  assert.deepEqual(lote.sinContacto, []);
});

test("un cliente sin contacto se reporta y no frena el paquete", () => {
  const lote = armarLote({ validas: [comprobante()] });

  assert.equal(lote.paquetes.length, 1);
  assert.equal(lote.paquetes[0].contacto, null);
  assert.equal(lote.paquetes[0].tieneContacto, false);
  assert.deepEqual(lote.sinContacto, [
    {
      cliente_codigo: "10001",
      razon_social: "AUSTRAL TECH S.A.",
      comprobantes: 1,
    },
  ]);
  assert.equal(lote.resumen.sinContacto, 1);
});

test("un contacto con solo nombre no alcanza para notificar", () => {
  const lote = armarLote({
    validas: [comprobante()],
    contactos: { "10001": contacto({ emails: [], telefonos: [] }) },
  });

  assert.equal(lote.paquetes[0].tieneContacto, false);
  assert.equal(lote.resumen.sinContacto, 1);
});

test("un contacto con solo teléfono alcanza para notificar", () => {
  const lote = armarLote({
    validas: [comprobante()],
    contactos: { "10001": contacto({ emails: [] }) },
  });

  assert.equal(lote.paquetes[0].tieneContacto, true);
  assert.equal(lote.resumen.sinContacto, 0);
});

test("el contacto también puede venir en un Map", () => {
  const lote = armarLote({
    validas: [comprobante()],
    contactos: new Map([["10001", contacto()]]),
  });

  assert.equal(lote.paquetes[0].tieneContacto, true);
  assert.deepEqual(lote.paquetes[0].contacto, contacto());
});

test("expone los clientes de la planilla que faltan en la cartera", () => {
  const lote = armarLote({
    validas: [
      comprobante({ cliente_codigo: "10001", numero: 1 }),
      comprobante({ cliente_codigo: "10001", numero: 2 }),
      comprobante({
        cliente_codigo: "20002",
        numero: 3,
        razon_social: "CLIENTE NUEVO S.R.L.",
      }),
      comprobante({
        cliente_codigo: "30003",
        numero: 4,
        razon_social: "SOLO COMPROBANTE PAGO",
        saldo: 0,
        notificable: false,
        motivo_no_notificable: "saldo_cero",
      }),
    ],
    contactos: { "10001": contacto() },
  });

  assert.deepEqual(lote.clientesNuevos, [
    { nro_cliente: 20002, razon_social: "CLIENTE NUEVO S.R.L." },
    { nro_cliente: 30003, razon_social: "SOLO COMPROBANTE PAGO" },
  ]);
  assert.equal(lote.resumen.clientesNuevos, 2);
});

test("un cliente ya guardado no se vuelve a proponer ni se pisa su razón social", () => {
  const lote = armarLote({
    validas: [comprobante({ razon_social: "RAZÓN DE LA PLANILLA" })],
    contactos: {
      "10001": { razon_social: "RAZÓN GUARDADA", emails: [], telefonos: [] },
    },
  });

  assert.deepEqual(lote.clientesNuevos, []);
  assert.equal(lote.resumen.clientesNuevos, 0);
  assert.equal(lote.paquetes[0].contacto.razon_social, "RAZÓN GUARDADA");
});

test("el consumidor final no se da de alta en la cartera", () => {
  const lote = armarLote({
    validas: [
      comprobante({ cliente_codigo: "10000", razon_social: "CONSUMIDOR FINAL" }),
      comprobante({
        cliente_codigo: "20002",
        numero: 2,
        razon_social: "CLIENTE REAL S.A.",
      }),
    ],
  });

  assert.deepEqual(lote.clientesNuevos, [
    { nro_cliente: 20002, razon_social: "CLIENTE REAL S.A." },
  ]);
  assert.equal(lote.resumen.clientesNuevos, 1);
});

test("el consumidor final se ignora entero: sin paquete, entrada ni alta", () => {
  const lote = armarLote({
    validas: [
      comprobante({ cliente_codigo: "10000", razon_social: "CONSUMIDOR FINAL" }),
      comprobante({
        cliente_codigo: "20002",
        numero: 2,
        razon_social: "CLIENTE REAL S.A.",
      }),
    ],
    archivos: [archivo({ numero: 2, storage_path: "FEA/2.pdf" })],
  });

  assert.equal(lote.resumen.consumidorFinal, 1);
  assert.equal(lote.resumen.comprobantes, 1);
  assert.equal(lote.resumen.entradas, 1);
  assert.deepEqual(
    lote.paquetes.map((paquete) => paquete.cliente_codigo),
    ["20002"],
  );
  assert.deepEqual(
    lote.entradas.map((entrada) => entrada.nro_cliente),
    [20002],
  );
  assert.deepEqual(lote.clientesNuevos, [
    { nro_cliente: 20002, razon_social: "CLIENTE REAL S.A." },
  ]);
});

test("un consumidor final guardado en la cartera no se reporta como contacto sin comprobante", () => {
  const lote = armarLote({
    validas: [comprobante({ cliente_codigo: "20002", numero: 2 })],
    contactos: {
      "10000": { razon_social: "CONSUMIDOR FINAL", emails: [], telefonos: [] },
    },
  });

  assert.deepEqual(lote.contactosSinComprobante, []);
  assert.equal(lote.resumen.contactosSinComprobante, 0);
});

test("los clientes nuevos no llevan contactos: el lote solo aporta código y razón social", () => {
  const lote = armarLote({ validas: [comprobante()] });

  assert.deepEqual(lote.clientesNuevos, [
    { nro_cliente: 10001, razon_social: "AUSTRAL TECH S.A." },
  ]);
  assert.equal("emails" in lote.clientesNuevos[0], false);
  assert.equal("telefonos" in lote.clientesNuevos[0], false);
});

test("un contacto que no aparece en la planilla se reporta, no se descarta", () => {
  const lote = armarLote({
    validas: [comprobante()],
    contactos: {
      "10001": contacto(),
      "99999": { razon_social: "SIN COMPROBANTES", emails: [], telefonos: [] },
    },
  });

  assert.deepEqual(lote.contactosSinComprobante, [
    { nro_cliente: 99999, razon_social: "SIN COMPROBANTES" },
  ]);
  assert.equal(lote.resumen.contactosSinComprobante, 1);
});

test("solo las filas PEN entran al lote; el resto se cuenta y se ignora", () => {
  const lote = armarLote({
    validas: [
      comprobante({ numero: 1 }),
      comprobante({
        numero: 2,
        estado: "PAR",
        saldo: 1000,
        notificable: false,
        motivo_no_notificable: "estado_no_pendiente",
      }),
      comprobante({
        numero: 3,
        estado: "PAG",
        saldo: 0,
        notificable: false,
        motivo_no_notificable: "estado_no_pendiente",
      }),
    ],
    archivos: [
      archivo({ numero: 1, storage_path: "FEA/1.pdf" }),
      archivo({ numero: 2, storage_path: "FEA/2.pdf" }),
    ],
  });

  assert.equal(lote.resumen.comprobantes, 1);
  assert.equal(lote.resumen.omitidasNoPendientes, 2);
  assert.equal(lote.resumen.entradas, 1);
  assert.deepEqual(lote.entradas.map((entrada) => entrada.numero), [1]);
  assert.equal(lote.resumen.notificables, 1);
  assert.equal(lote.resumen.noNotificables, 0);
  assert.deepEqual(lote.noNotificables, []);
  assert.deepEqual(
    lote.paquetes.flatMap((paquete) => paquete.comprobantes.map((c) => c.numero)),
    [1],
  );
  assert.deepEqual(lote.clientesNuevos, [
    { nro_cliente: 10001, razon_social: "AUSTRAL TECH S.A." },
  ]);
});

test("el PDF de una fila no pendiente se reporta aparte y no entra al lote", () => {
  const lote = armarLote({
    validas: [
      comprobante({ numero: 1 }),
      comprobante({
        numero: 2,
        estado: "PAG",
        saldo: 0,
        notificable: false,
        motivo_no_notificable: "estado_no_pendiente",
      }),
    ],
    archivos: [
      archivo({ numero: 1, storage_path: "FEA/1.pdf" }),
      archivo({ numero: 2, storage_path: "FEA/2.pdf" }),
      archivo({ numero: 99999, storage_path: "FEA/99999.pdf" }),
    ],
  });

  assert.deepEqual(lote.archivosNoPendientes.map((a) => a.numero), [2]);
  assert.deepEqual(lote.archivosSinComprobante.map((a) => a.numero), [99999]);
  assert.equal(lote.resumen.archivosNoPendientes, 1);
  assert.equal(lote.resumen.archivosSinComprobante, 1);
  assert.deepEqual(
    lote.entradas.map((entrada) => entrada.pdf_path),
    ["FEA/1.pdf"],
  );
});

test("una identidad repetida fuera de PEN no se cuenta como duplicada", () => {
  const lote = armarLote({
    validas: [
      comprobante({ numero: 1 }),
      comprobante({ numero: 2, estado: "PAR", notificable: false }),
      comprobante({ numero: 2, estado: "PAR", notificable: false }),
    ],
  });

  assert.equal(lote.resumen.duplicadas, 0);
  assert.deepEqual(lote.duplicadas, []);
  assert.equal(lote.resumen.omitidasNoPendientes, 2);
});

test("pdfsRequeridos expone solo notificables con un unico PDF", () => {
  const lote = armarLote({
    validas: [
      comprobante({ numero: 1 }),
      comprobante({ numero: 2 }),
      comprobante({ numero: 3 }),
      comprobante({
        numero: 4,
        saldo: 0,
        notificable: false,
        motivo_no_notificable: "saldo_cero",
      }),
    ],
    archivos: [
      archivo({ numero: 1 }),
      archivo({ numero: 2, archivo: "a.pdf" }),
      archivo({ numero: 2, archivo: "b.pdf" }),
      // El 3 no tiene PDF.
      archivo({ numero: 4 }),
    ],
  });

  assert.deepEqual(lote.pdfsRequeridos, [{ codigo: "FEA", numero: 1 }]);
});

test("un archivo identificado sin path de Storage se reporta como sin archivo", () => {
  const lote = armarLote({
    validas: [comprobante()],
    archivos: [archivo({ storage_path: null })],
  });

  assert.equal(lote.resumen.sinPdf, 1);
  assert.equal(lote.sinPdf[0].motivo, "sin_archivo");
});
