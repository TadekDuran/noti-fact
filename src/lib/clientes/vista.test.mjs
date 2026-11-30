import assert from "node:assert/strict";
import test from "node:test";

import {
  CANALES_CLIENTE,
  combinarPendientes,
  filtrarClientes,
  indexarResumenPorCliente,
  listarPendientesFueraDirectorio,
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

test("combinarPendientes agrega el contador del último lote", () => {
  const combinado = combinarPendientes(mapearCliente(fila()), {
    entradas: 5,
    pendientes: 3,
    notificadas: 2,
  });

  assert.equal(combinado.nroCliente, 4345);
  assert.equal(combinado.pendientes, 3);
  assert.equal(combinado.entradas, 5);
  assert.equal(combinado.notificadas, 2);
});

test("combinarPendientes sin conteo deja el contador en cero", () => {
  const combinado = combinarPendientes(mapearCliente(fila()), null);

  assert.equal(combinado.pendientes, 0);
  assert.equal(combinado.entradas, 0);
  assert.equal(combinado.notificadas, 0);
});

test("indexarResumenPorCliente indexa por nro_cliente", () => {
  const indice = indexarResumenPorCliente([
    { nro_cliente: 91, pendientes: 2 },
    { nro_cliente: 4345, pendientes: 0 },
  ]);

  assert.equal(indice.size, 2);
  assert.equal(indice.get("91").pendientes, 2);
  assert.equal(indice.get("4345").pendientes, 0);
  assert.deepEqual(indexarResumenPorCliente([]).size, 0);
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

test("listarPendientesFueraDirectorio devuelve quiénes tienen pendientes y no están en el directorio", () => {
  const clientes = [
    mapearCliente(fila({ nro_cliente: 91, razon_social: "AUSTRAL TECH S.A." })),
  ];
  const porCliente = [
    { nro_cliente: 91, razon_social: "AUSTRAL TECH S.A.", pendientes: 2 },
    { nro_cliente: 320, razon_social: "METALURGICA SUR S.R.L.", pendientes: 3 },
    { nro_cliente: 512, razon_social: "AL DIA S.A.", pendientes: 0 },
  ];

  assert.deepEqual(listarPendientesFueraDirectorio(clientes, porCliente), [
    {
      nroCliente: 320,
      codigo: "#320",
      razonSocial: "METALURGICA SUR S.R.L.",
      pendientes: 3,
    },
  ]);
  assert.deepEqual(listarPendientesFueraDirectorio(clientes, []), []);
});
