import assert from "node:assert/strict";
import test from "node:test";

import {
  CANALES_CLIENTE,
  filtrarClientes,
  mapearCliente,
  resumirClientes,
} from "./vista.mjs";

function fila(overrides = {}) {
  return {
    nro_cliente: 4345,
    razon_social: "OXIMETAL SACFEI",
    emails: ["contaduria@oximetal.com.ar", "monica.romeo@oximetal.com.ar"],
    telefonos: ["5491162500623"],
    ...overrides,
  };
}

test("una fila de clientes se traduce a la forma de la vista", () => {
  const cliente = mapearCliente(fila());

  assert.deepEqual(cliente, {
    nroCliente: 4345,
    codigo: "#4345",
    razonSocial: "OXIMETAL SACFEI",
    emails: ["contaduria@oximetal.com.ar", "monica.romeo@oximetal.com.ar"],
    telefonos: ["5491162500623"],
    tieneEmail: true,
    tieneTelefono: true,
    tieneContacto: true,
  });
});

test("una fila sin razón social o con listas nulas usa valores seguros", () => {
  const cliente = mapearCliente(
    fila({
      nro_cliente: 91,
      razon_social: "   ",
      emails: null,
      telefonos: undefined,
    }),
  );

  assert.deepEqual(cliente, {
    nroCliente: 91,
    codigo: "#91",
    razonSocial: "Sin razón social",
    emails: [],
    telefonos: [],
    tieneEmail: false,
    tieneTelefono: false,
    tieneContacto: false,
  });
});

test("resumirClientes cuenta cobertura por canal y faltantes", () => {
  const clientes = [
    mapearCliente(fila({ nro_cliente: 1, emails: ["a@b.com"], telefonos: [] })),
    mapearCliente(fila({ nro_cliente: 2, emails: [], telefonos: ["54911"] })),
    mapearCliente(
      fila({ nro_cliente: 3, emails: ["c@d.com"], telefonos: ["54911"] }),
    ),
    mapearCliente(fila({ nro_cliente: 4, emails: [], telefonos: [] })),
  ];

  assert.deepEqual(resumirClientes(clientes, 17), {
    total: 17,
    conEmail: 2,
    conTelefono: 2,
    sinContacto: 1,
  });
});

test("filtrarClientes busca por código, razón social, correo y teléfono", () => {
  const clientes = [
    mapearCliente(
      fila({
        nro_cliente: 91,
        razon_social: "AUSTRAL TECH S.A.",
        emails: [],
        telefonos: ["5491162500623"],
      }),
    ),
    mapearCliente(
      fila({
        nro_cliente: 4345,
        razon_social: "OXIMETAL SACFEI",
        emails: ["contaduria@oximetal.com.ar", "monica.romeo@oximetal.com.ar"],
        telefonos: [],
      }),
    ),
  ];

  assert.equal(filtrarClientes(clientes, { busqueda: "91" }).length, 1);
  assert.equal(filtrarClientes(clientes, { busqueda: "#4345" }).length, 1);
  assert.equal(filtrarClientes(clientes, { busqueda: "austral" }).length, 1);
  assert.equal(filtrarClientes(clientes, { busqueda: "monica.romeo" }).length, 1);
  assert.equal(filtrarClientes(clientes, { busqueda: "62500623" }).length, 1);
  assert.equal(filtrarClientes(clientes, { busqueda: "inexistente" }).length, 0);
});

test("filtrarClientes filtra por canal de contacto", () => {
  const clientes = [
    mapearCliente(fila({ nro_cliente: 1, emails: ["a@b.com"], telefonos: [] })),
    mapearCliente(fila({ nro_cliente: 2, emails: [], telefonos: ["54911"] })),
    mapearCliente(fila({ nro_cliente: 3, emails: [], telefonos: [] })),
  ];

  assert.deepEqual(CANALES_CLIENTE, [
    "Todos",
    "Con correo",
    "Con teléfono",
    "Sin contacto",
  ]);
  assert.equal(filtrarClientes(clientes, { canal: "Todos" }).length, 3);
  assert.deepEqual(
    filtrarClientes(clientes, { canal: "Con correo" }).map((c) => c.nroCliente),
    [1],
  );
  assert.deepEqual(
    filtrarClientes(clientes, { canal: "Con teléfono" }).map((c) => c.nroCliente),
    [2],
  );
  assert.deepEqual(
    filtrarClientes(clientes, { canal: "Sin contacto" }).map((c) => c.nroCliente),
    [3],
  );
});
