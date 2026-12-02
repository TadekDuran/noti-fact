import assert from "node:assert/strict";
import test from "node:test";

import { MOTIVO, notificarClientes } from "./envio.mjs";

function bytesDe(texto) {
  const codificado = new TextEncoder().encode(texto);
  return codificado.buffer.slice(
    codificado.byteOffset,
    codificado.byteOffset + codificado.byteLength,
  );
}

function puertoFalso(opciones = {}) {
  const enviados = [];
  const reclamos = [];
  const cierres = [];
  const descargas = [];
  const archivos = opciones.archivos ?? {};

  return {
    enviados,
    reclamos,
    cierres,
    descargas,
    puerto: {
      async descargarPdf(ruta) {
        descargas.push(ruta);
        if (!(ruta in archivos)) return null;
        return { datos: bytesDe(archivos[ruta]) };
      },
      async enviarEmail(correo) {
        enviados.push(correo);
        if (opciones.fallaEnvio) throw new Error(opciones.fallaEnvio);
        return { id: `re_${enviados.length}` };
      },
      async reclamarEnvio(clave) {
        reclamos.push(clave);
        if (opciones.reclamo) return opciones.reclamo;
        return { reclamada: true, id: reclamos.length };
      },
      async cerrarEnvio(cierre) {
        cierres.push(cierre);
        if (opciones.fallaCierre) throw new Error(opciones.fallaCierre);
      },
    },
  };
}

function entrada(overrides = {}) {
  return {
    id: 11,
    nro_cliente: 4345,
    codigo: "FEA",
    numero: 97213,
    letra: "A",
    fecha_vencimiento: "2026-12-10",
    pdf_path: "FEA/97213.pdf",
    ...overrides,
  };
}

function cliente(overrides = {}) {
  return {
    nroCliente: 4345,
    razonSocial: "AUSTRAL TECH S.A.",
    emails: ["contacto@austral.com"],
    entradas: [entrada()],
    ...overrides,
  };
}

const correo = { apiKey: "re_test", from: "Noti Fact <no-reply@tudominio.com>" };

function ejecutar(clientes, falso, extra = {}) {
  return notificarClientes(clientes, {
    loteId: 7,
    canal: "email",
    correo,
    puerto: falso.puerto,
    ...extra,
  });
}

test("manda un correo por cliente con sus PDFs y devuelve las entradas incluidas", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  const resultado = await ejecutar([cliente()], falso);

  assert.equal(falso.enviados.length, 1);
  assert.deepEqual(falso.enviados[0].to, ["contacto@austral.com"]);
  assert.deepEqual(
    falso.enviados[0].attachments.map((adjunto) => adjunto.filename),
    ["FEA-97213.pdf"],
  );
  assert.match(falso.enviados[0].subject, /Comprobante pendiente de pago/);
  assert.deepEqual(resultado.entradas, [11]);
  assert.equal(resultado.resultados[0].estado, "enviado");
  assert.equal(resultado.resultados[0].comprobantes, 1);
  assert.equal(resultado.resumen.enviados, 1);
});

test("reclama el envío con lote, cliente, canal y destino", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  await ejecutar([cliente()], falso);

  assert.deepEqual(falso.reclamos[0], {
    loteId: 7,
    nroCliente: 4345,
    canal: "email",
    destino: "contacto@austral.com",
    entradas: 1,
  });
});

test("cierra el registro como enviado con el id del proveedor", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  await ejecutar([cliente()], falso);

  assert.equal(falso.cierres.length, 1);
  assert.equal(falso.cierres[0].estado, "enviado");
  assert.equal(falso.cierres[0].proveedorId, "re_1");
  assert.equal(falso.cierres[0].entradas, 1);
  assert.equal(falso.cierres[0].error, null);
});

test("un cliente sin email queda omitido y no reclama nada", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  const resultado = await ejecutar(
    [cliente({ emails: [] })],
    falso,
  );

  assert.equal(falso.reclamos.length, 0);
  assert.equal(falso.enviados.length, 0);
  assert.equal(resultado.resultados[0].estado, "omitido");
  assert.equal(resultado.resultados[0].motivo, MOTIVO.SIN_EMAIL);
  assert.deepEqual(resultado.entradas, []);
});

test("normaliza y deduplica los emails del cliente", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  await ejecutar(
    [
      cliente({
        emails: ["  Contacto@Austral.com ", "contacto@austral.com", "", null],
      }),
    ],
    falso,
  );

  assert.deepEqual(falso.enviados[0].to, ["contacto@austral.com"]);
});

test("si ninguna pendiente tiene PDF, no manda un correo vacío", async () => {
  const falso = puertoFalso({ archivos: {} });

  const resultado = await ejecutar(
    [cliente({ entradas: [entrada({ pdf_path: null })] })],
    falso,
  );

  assert.equal(falso.reclamos.length, 0);
  assert.equal(falso.enviados.length, 0);
  assert.equal(resultado.resultados[0].motivo, MOTIVO.SIN_PDF);
});

test("si el PDF ya no está en Storage, también queda sin PDF", async () => {
  const falso = puertoFalso({ archivos: {} });

  const resultado = await ejecutar([cliente()], falso);

  assert.equal(resultado.resultados[0].motivo, MOTIVO.SIN_PDF);
  assert.equal(falso.enviados.length, 0);
});

test("adjunta y lista solo los comprobantes que tienen PDF", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  const resultado = await ejecutar(
    [
      cliente({
        entradas: [
          entrada({ id: 11 }),
          entrada({ id: 12, codigo: "CEA", numero: 14068, letra: null, pdf_path: null }),
        ],
      }),
    ],
    falso,
  );

  assert.equal(falso.enviados[0].attachments.length, 1);
  assert.match(falso.enviados[0].subject, /Comprobante pendiente de pago/);
  assert.doesNotMatch(falso.enviados[0].text, /CEA/);
  assert.deepEqual(resultado.entradas, [11]);
  assert.equal(resultado.resultados[0].sin_pdf, 1);
});

test("no vuelve a mandar lo que ya se notificó en el mismo lote", async () => {
  const falso = puertoFalso({
    archivos: { "FEA/97213.pdf": "hola" },
    reclamo: { reclamada: false, motivo: MOTIVO.YA_NOTIFICADO },
  });

  const resultado = await ejecutar([cliente()], falso);

  assert.equal(falso.enviados.length, 0);
  assert.equal(resultado.resultados[0].motivo, MOTIVO.YA_NOTIFICADO);
  assert.deepEqual(resultado.entradas, []);
});

test("no manda si otro request ya tiene el envío en curso", async () => {
  const falso = puertoFalso({
    archivos: { "FEA/97213.pdf": "hola" },
    reclamo: { reclamada: false, motivo: MOTIVO.EN_CURSO },
  });

  const resultado = await ejecutar([cliente()], falso);

  assert.equal(falso.enviados.length, 0);
  assert.equal(resultado.resultados[0].motivo, MOTIVO.EN_CURSO);
});

test("un error del proveedor deja la entrada pendiente y no aborta la tanda", async () => {
  const falso = puertoFalso({
    archivos: { "FEA/97213.pdf": "hola" },
    fallaEnvio: "El dominio no está verificado",
  });

  const resultado = await ejecutar(
    [
      cliente(),
      cliente({ nroCliente: 100, razonSocial: "OTRO", emails: ["otro@empresa.com"] }),
    ],
    falso,
  );

  assert.equal(resultado.resultados[0].estado, "error");
  assert.equal(resultado.resultados[0].motivo, MOTIVO.PROVEEDOR);
  assert.match(resultado.resultados[0].error, /no está verificado/);
  assert.deepEqual(resultado.entradas, []);

  // El cliente sin falla igual se intentó: el error no corta el bucle.
  assert.equal(falso.enviados.length, 2);
  assert.equal(resultado.resumen.errores, 2);
  assert.equal(resultado.resumen.enviados, 0);
});

test("un cliente que falla no impide que el siguiente se envíe", async () => {
  const falso = puertoFalso({
    archivos: { "FEA/97213.pdf": "hola" },
    fallaEnvio: null,
  });

  const resultado = await ejecutar(
    [cliente(), cliente({ nroCliente: 100, razonSocial: "OTRO" })],
    falso,
  );

  assert.equal(resultado.resumen.enviados, 2);
  assert.equal(falso.cierres.length, 2);
});

test("cierra el registro como error cuando falla el proveedor", async () => {
  const falso = puertoFalso({
    archivos: { "FEA/97213.pdf": "hola" },
    fallaEnvio: "boom",
  });

  await ejecutar([cliente()], falso);

  assert.equal(falso.cierres.length, 1);
  assert.equal(falso.cierres[0].estado, "error");
  assert.equal(falso.cierres[0].motivo, MOTIVO.PROVEEDOR);
  assert.match(falso.cierres[0].error, /boom/);
});

test("si los adjuntos pasan el tope, no reclama ni manda", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "demasiado" } });

  const resultado = await ejecutar([cliente()], falso, { maxBytes: 4 });

  assert.equal(falso.reclamos.length, 0);
  assert.equal(falso.enviados.length, 0);
  assert.equal(resultado.resultados[0].motivo, MOTIVO.ADJUNTOS_GRANDES);
});

test("con canal ambos manda el correo e informa WhatsApp como no configurado", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  const resultado = await ejecutar([cliente()], falso, { canal: "ambos" });

  assert.equal(falso.enviados.length, 1);
  assert.deepEqual(
    resultado.resultados[0].canales.map((canal) => [canal.canal, canal.estado]),
    [
      ["email", "enviado"],
      ["whatsapp", "omitido"],
    ],
  );
  assert.equal(
    resultado.resultados[0].canales[1].motivo,
    MOTIVO.WHATSAPP_NO_CONFIGURADO,
  );
  assert.equal(resultado.resumen.whatsapp_no_configurado, true);
});

test("sin pendientes no manda ni reclama", async () => {
  const falso = puertoFalso({ archivos: {} });

  const resultado = await ejecutar([cliente({ entradas: [] })], falso);

  assert.equal(falso.reclamos.length, 0);
  assert.equal(resultado.resultados[0].motivo, MOTIVO.SIN_PENDIENTES);
});

test("si falla el cierre del registro, el envío no se pierde", async () => {
  const falso = puertoFalso({
    archivos: { "FEA/97213.pdf": "hola" },
    fallaCierre: "base caída",
  });

  const resultado = await ejecutar([cliente()], falso);

  assert.equal(resultado.resultados[0].estado, "enviado");
  assert.deepEqual(resultado.entradas, [11]);
  assert.equal(resultado.resultados[0].registro, false);
});

test("el resumen cuenta comprobantes adjuntados", async () => {
  const falso = puertoFalso({
    archivos: { "FEA/97213.pdf": "hola", "CEA/14068.pdf": "chau" },
  });

  const resultado = await ejecutar(
    [
      cliente({
        entradas: [
          entrada({ id: 11 }),
          entrada({ id: 12, codigo: "CEA", numero: 14068, letra: null, pdf_path: "CEA/14068.pdf" }),
        ],
      }),
    ],
    falso,
  );

  assert.equal(resultado.resumen.comprobantes, 2);
  assert.equal(falso.enviados[0].attachments.length, 2);
});

test("pasa la api key y el remitente al cliente de Resend", async () => {
  const falso = puertoFalso({ archivos: { "FEA/97213.pdf": "hola" } });

  await ejecutar([cliente()], falso);

  assert.equal(falso.enviados[0].apiKey, "re_test");
  assert.equal(falso.enviados[0].from, correo.from);
});
