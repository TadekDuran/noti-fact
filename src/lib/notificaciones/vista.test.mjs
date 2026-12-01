import assert from "node:assert/strict";
import test from "node:test";

import {
  describirResultado,
  detalleDeResultado,
  textoDeMotivo,
} from "./vista.mjs";

function resumen(overrides = {}) {
  return {
    clientes: 1,
    enviados: 1,
    omitidos: 0,
    errores: 0,
    comprobantes: 1,
    whatsapp_no_configurado: false,
    ...overrides,
  };
}

test("traduce los motivos conocidos", () => {
  assert.equal(textoDeMotivo("sin_email"), "No tiene correo registrado");
  assert.equal(
    textoDeMotivo("adjuntos_demasiado_grandes"),
    "Los adjuntos superan el límite de tamaño",
  );
});

test("un motivo desconocido no muestra el código crudo", () => {
  assert.equal(textoDeMotivo("motivo_nuevo"), "No se envió");
  assert.equal(textoDeMotivo(undefined), "No se envió");
});

test("un envío limpio se cuenta en singular", () => {
  assert.deepEqual(
    describirResultado({ resumen: resumen({ comprobantes: 1 }) }),
    { tono: "positive", mensaje: "Se envió 1 correo con 1 comprobante." },
  );
});

test("varios correos van en plural", () => {
  const { mensaje } = describirResultado({
    resumen: resumen({ enviados: 3, comprobantes: 7 }),
  });

  assert.equal(mensaje, "Se enviaron 3 correos con 7 comprobantes.");
});

test("los omitidos y los errores se informan aparte", () => {
  const { mensaje } = describirResultado({
    resumen: resumen({ enviados: 2, omitidos: 1, errores: 3, comprobantes: 4 }),
  });

  assert.match(mensaje, /2 correos con 4 comprobantes/);
  assert.match(mensaje, /1 cliente omitido/);
  assert.match(mensaje, /3 con error/);
});

test("sin envíos pero sin errores el tono es neutro", () => {
  const { tono, mensaje } = describirResultado({
    resumen: resumen({ enviados: 0, omitidos: 2, comprobantes: 0 }),
  });

  assert.equal(tono, "neutral");
  assert.match(mensaje, /No se envió ningún correo/);
  assert.match(mensaje, /2 clientes omitidos/);
});

test("un error siempre tiñe el resultado de peligro", () => {
  assert.equal(
    describirResultado({ resumen: resumen({ errores: 1 }) }).tono,
    "danger",
  );
});

test("un resultado vacío no rompe el toast", () => {
  assert.deepEqual(describirResultado(), {
    tono: "neutral",
    mensaje: "No se envió ningún correo.",
  });
});

test("el detalle solo trae lo que no salió limpio, con el motivo traducido", () => {
  const detalle = detalleDeResultado([
    { nro_cliente: 1, razon_social: "UNO", estado: "enviado" },
    { nro_cliente: 2, razon_social: "DOS", estado: "omitido", motivo: "sin_email" },
    {
      nro_cliente: 3,
      razon_social: "TRES",
      estado: "error",
      motivo: "proveedor_error",
      error: "El dominio no está verificado",
    },
  ]);

  assert.deepEqual(detalle, [
    {
      nroCliente: 2,
      razonSocial: "DOS",
      estado: "omitido",
      motivo: "No tiene correo registrado",
      error: null,
    },
    {
      nroCliente: 3,
      razonSocial: "TRES",
      estado: "error",
      motivo: "El proveedor rechazó el envío",
      error: "El dominio no está verificado",
    },
  ]);
});
