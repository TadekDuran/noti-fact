import assert from "node:assert/strict";
import test from "node:test";

import { ErrorResend, enviarEmail } from "./resend.mjs";

function respuesta(cuerpo, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return cuerpo;
    },
  };
}

function fetchFalso(resultado) {
  const llamadas = [];

  return {
    llamadas,
    async fetch(url, opciones) {
      llamadas.push({ url, opciones });
      return resultado;
    },
  };
}

const correo = {
  apiKey: "re_test",
  from: "Noti Fact <notificaciones@tudominio.com>",
  to: ["cliente@empresa.com"],
  subject: "Comprobante pendiente de pago",
  text: "Hola",
  html: "<p>Hola</p>",
  attachments: [{ filename: "FEA-1.pdf", content: "aG9sYQ==" }],
  idempotencyKey: "lote-7/4345/email",
};

test("manda el correo a la API de Resend con la API key", async () => {
  const falso = fetchFalso(respuesta({ id: "re_123" }));

  await enviarEmail(correo, { fetchImpl: falso.fetch });

  assert.equal(falso.llamadas.length, 1);
  const [{ url, opciones }] = falso.llamadas;
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(opciones.method, "POST");
  assert.equal(opciones.headers.Authorization, "Bearer re_test");
  assert.equal(opciones.headers["Content-Type"], "application/json");
});

test("incluye el idempotency key que le pasan", async () => {
  const falso = fetchFalso(respuesta({ id: "re_123" }));

  await enviarEmail(correo, { fetchImpl: falso.fetch });

  assert.equal(
    falso.llamadas[0].opciones.headers["Idempotency-Key"],
    "lote-7/4345/email",
  );
});

test("no manda el header si no hay idempotency key", async () => {
  const falso = fetchFalso(respuesta({ id: "re_123" }));

  await enviarEmail({ ...correo, idempotencyKey: null }, { fetchImpl: falso.fetch });

  assert.equal(
    falso.llamadas[0].opciones.headers["Idempotency-Key"],
    undefined,
  );
});

test("el cuerpo lleva destinatarios, asunto, texto, HTML y adjuntos", async () => {
  const falso = fetchFalso(respuesta({ id: "re_123" }));

  await enviarEmail(correo, { fetchImpl: falso.fetch });

  const cuerpo = JSON.parse(falso.llamadas[0].opciones.body);
  assert.deepEqual(cuerpo.to, ["cliente@empresa.com"]);
  assert.equal(cuerpo.from, correo.from);
  assert.equal(cuerpo.subject, correo.subject);
  assert.equal(cuerpo.text, correo.text);
  assert.equal(cuerpo.html, correo.html);
  assert.deepEqual(cuerpo.attachments, correo.attachments);
});

test("devuelve el id que responde el proveedor", async () => {
  const falso = fetchFalso(respuesta({ id: "re_123" }));

  const resultado = await enviarEmail(correo, { fetchImpl: falso.fetch });

  assert.deepEqual(resultado, { id: "re_123" });
});

test("un 4xx se convierte en un error con el mensaje del proveedor", async () => {
  const falso = fetchFalso(
    respuesta({ message: "The domain is not verified" }, 403),
  );

  await assert.rejects(
    () => enviarEmail(correo, { fetchImpl: falso.fetch }),
    (error) => {
      assert.ok(error instanceof ErrorResend);
      assert.equal(error.status, 403);
      assert.match(error.message, /not verified/);
      return true;
    },
  );
});

test("un 5xx también se reporta con su status", async () => {
  const falso = fetchFalso(respuesta({ message: "boom" }, 500));

  await assert.rejects(
    () => enviarEmail(correo, { fetchImpl: falso.fetch }),
    (error) => {
      assert.equal(error.status, 500);
      return true;
    },
  );
});

test("un error sin cuerpo JSON no rompe: se reporta el status", async () => {
  const falso = fetchFalso({
    ok: false,
    status: 502,
    async json() {
      throw new Error("no es JSON");
    },
  });

  await assert.rejects(
    () => enviarEmail(correo, { fetchImpl: falso.fetch }),
    /502/,
  );
});

test("si el proveedor acepta sin id, devuelve null en vez de inventar uno", async () => {
  const falso = fetchFalso(respuesta({}, 200));

  const resultado = await enviarEmail(correo, { fetchImpl: falso.fetch });

  assert.deepEqual(resultado, { id: null });
});

test("incluye X-Entity-Ref-ID en el cuerpo para evitar que Gmail agrupe y recorte el correo", async () => {
  const falso = fetchFalso(respuesta({ id: "re_123" }));

  await enviarEmail(correo, { fetchImpl: falso.fetch });

  const cuerpo = JSON.parse(falso.llamadas[0].opciones.body);
  assert.equal(cuerpo.headers?.["X-Entity-Ref-ID"], "lote-7/4345/email");
});

test("sin API key falla antes de salir a la red", async () => {
  const falso = fetchFalso(respuesta({ id: "re_123" }));

  await assert.rejects(
    () => enviarEmail({ ...correo, apiKey: "" }, { fetchImpl: falso.fetch }),
    /RESEND_API_KEY/,
  );
  assert.equal(falso.llamadas.length, 0);
});
