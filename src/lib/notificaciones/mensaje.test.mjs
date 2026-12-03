import assert from "node:assert/strict";
import test from "node:test";

import { asuntoDelCorreo, cuerpoDelCorreo } from "./mensaje.mjs";

function entrada(overrides = {}) {
  return {
    id: 1,
    codigo: "FEA",
    numero: 97213,
    letra: "A",
    fecha_vencimiento: "2026-12-10",
    ...overrides,
  };
}

test("el asunto dice cuántos comprobantes hay cuando son varios", () => {
  assert.equal(
    asuntoDelCorreo([entrada(), entrada({ id: 2, numero: 2 })]),
    "Comprobantes pendientes (2)",
  );
});

test("el asunto va en singular con un solo comprobante", () => {
  assert.equal(
    asuntoDelCorreo([entrada()]),
    "Comprobante pendiente",
  );
});

test("el asunto no rompe sin comprobantes", () => {
  assert.equal(asuntoDelCorreo([]), "Comprobantes pendientes");
  assert.equal(asuntoDelCorreo(), "Comprobantes pendientes");
});

test("el texto saluda al cliente por su razón social", async () => {
  const { texto } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  assert.match(texto, /AUSTRAL TECH S\.A\./);
});

test("el texto lista cada comprobante sin el vencimiento", async () => {
  const { texto } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada(), entrada({ id: 2, codigo: "CEA", numero: 14068, letra: null, fecha_vencimiento: null })],
  });

  assert.match(texto, /FEA A 00097213/);
  assert.match(texto, /CEA 00014068/);
  assert.doesNotMatch(texto, /vence/);
});

test("el texto avisa que los comprobantes van adjuntos", async () => {
  const { texto } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  assert.match(texto, /adjunt/i);
  assert.match(texto, /PDF/i);
});

test("sin razón social no queda un saludo vacío", async () => {
  const { texto } = await cuerpoDelCorreo({ razonSocial: "  ", entradas: [entrada()] });

  assert.match(texto, /Hola/);
  assert.doesNotMatch(texto, /Hola\s*:/);
});

test("el HTML escapa lo que viene de los datos", async () => {
  const { html } = await cuerpoDelCorreo({
    razonSocial: '<script>alert("x")</script>',
    entradas: [entrada({ codigo: "A<B", numero: 1 })],
  });

  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /A&lt;B/);
});

test("el HTML muestra las etiquetas de los comprobantes", async () => {
  const { html } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  assert.match(html, /FEA A 00097213/);
  assert.doesNotMatch(html, /10\/12\/2026/);
});

test("no muestra el vencimiento en ningún formato", async () => {
  const { html, texto } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada({ fecha_vencimiento: null })],
  });

  assert.doesNotMatch(texto, /vence/);
  assert.doesNotMatch(html, /10\/12\/2026/);
});

test("el HTML titula la tabla con el encabezado de la plantilla", async () => {
  const { html } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  assert.match(html, />Comprobante<\/th>/);
  assert.doesNotMatch(html, />Vencimiento<\/th>/);
});

test("el HTML se renderiza con la estructura y componentes de React Email", async () => {
  const { html } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  assert.match(html, /<!DOCTYPE html/i);
  assert.match(html, /<html[^>]*lang="es"/i);
  assert.match(html, /data-skip-in-text="true"/);
});

test("el HTML evita <hr> para que Gmail no recorte el mensaje", async () => {
  const { html } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  assert.doesNotMatch(html, /<hr\b/i);
});

test("la nota automática viaja en el cuerpo, antes del cierre", async () => {
  const { html, texto } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  for (const cuerpo of [texto, html]) {
    const nota = cuerpo.indexOf("esta casilla no es supervisada");
    const cierre = cuerpo.indexOf("Saludos,");

    assert.ok(nota >= 0, "la nota automática está presente");
    assert.ok(cierre >= 0, "el cierre está presente");
    assert.ok(nota < cierre, "la nota automática va antes del cierre");
  }
});

test("el cierre y la nota son los mismos en el texto plano y en el HTML", async () => {
  const { html, texto } = await cuerpoDelCorreo({
    razonSocial: "AUSTRAL TECH S.A.",
    entradas: [entrada()],
  });

  for (const cuerpo of [texto, html]) {
    assert.match(cuerpo, /Materiales Sanitarios/);
    assert.doesNotMatch(cuerpo, /Aloi Sanitarios/);
    assert.match(cuerpo, /esta casilla no es supervisada/);
    assert.doesNotMatch(cuerpo, /puede ignorar este mensaje/);
    assert.doesNotMatch(cuerpo, /Su estudio contable/);
  }
});
