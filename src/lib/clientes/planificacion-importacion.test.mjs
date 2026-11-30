import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";

/**
 * El preview de la importación no puede escribir, y la importación real tiene
 * que conservar los conteos y el upsert de siempre.
 *
 * `repositorio.mjs` importa `server-only`, que solo se deja importar con la
 * condición `react-server`; el runner del suite no la pasa, así que la prueba
 * corre en un proceso hijo con esa condición y un `fetch` simulado.
 */
test("el preview solo lee y la importación conserva los conteos", () => {
  const guion = `
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fake.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-key";

    const assert = (await import("node:assert/strict")).default;
    const { planificarContactos, guardarContactos } = await import(
      process.env.REPO_URL
    );

    let calls = [];
    let filasDb = [];

    globalThis.fetch = async (url, opciones = {}) => {
      calls.push({
        url: String(url),
        method: opciones.method ?? "GET",
        headers: opciones.headers ?? {},
        body: opciones.body ?? null,
      });

      return new Response(JSON.stringify(filasDb), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const contactos = [
      { nro_cliente: 1, razon_social: "Uno", email: "a@x.com" },
      { nro_cliente: 2, razon_social: "Dos SA", email: "b@x.com" },
      { nro_cliente: 3, razon_social: "Tres", email: "c@x.com" },
    ];

    filasDb = [
      { nro_cliente: 1, razon_social: "Uno", emails: ["a@x.com"], telefonos: [] },
      { nro_cliente: 2, razon_social: "Dos", emails: ["b@x.com"], telefonos: [] },
    ];
    calls = [];

    const plan = await planificarContactos(contactos);
    assert.deepEqual(
      {
        nuevos: plan.nuevos,
        actualizados: plan.actualizados,
        sinCambios: plan.sinCambios,
      },
      { nuevos: 1, actualizados: 1, sinCambios: 1 },
    );
    assert.deepEqual(calls.map((call) => call.method), ["GET"], "el preview solo lee");

    calls = [];
    await guardarContactos(contactos);

    const escrituras = calls.filter((call) => call.method !== "GET");
    assert.equal(escrituras.length, 1, "un solo upsert");
    assert.equal(escrituras[0].method, "POST");
    assert.match(escrituras[0].url, /on_conflict=nro_cliente/);
    assert.equal(
      escrituras[0].headers.Prefer,
      "resolution=merge-duplicates,return=minimal",
    );
    assert.equal(JSON.parse(escrituras[0].body).length, 2);

    calls = [];
    assert.deepEqual(await planificarContactos([]), {
      filas: [],
      nuevos: 0,
      actualizados: 0,
      sinCambios: 0,
    });
    assert.equal(calls.length, 0);

    console.log("OK");
  `;

  const salida = execFileSync(
    process.execPath,
    ["--conditions=react-server", "--input-type=module", "-e", guion],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        REPO_URL: new URL("./repositorio.mjs", import.meta.url).href,
      },
    },
  );

  assert.match(salida, /OK/);
});
