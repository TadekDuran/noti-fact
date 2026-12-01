import assert from "node:assert/strict";
import test from "node:test";

import {
  CANALES_CLIENTE,
  CANALES_NOTIFICACION,
  ESTADOS_CLIENTE,
  alternarSeleccionCliente,
  alternarSeleccionTodos,
  combinarPendientes,
  filtrarClientes,
  indexarResumenPorCliente,
  listarPendientesFueraDirectorio,
  mapearCliente,
  resumirClientes,
  resumirSeleccionNotificacion,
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
    pdfsPendientes: 2,
  });

  assert.equal(combinado.nroCliente, 4345);
  assert.equal(combinado.pendientes, 3);
  assert.equal(combinado.entradas, 5);
  assert.equal(combinado.notificadas, 2);
  assert.equal(combinado.pdfsPendientes, 2);
});

test("combinarPendientes sin conteo deja el contador en cero", () => {
  const combinado = combinarPendientes(mapearCliente(fila()), null);

  assert.equal(combinado.pendientes, 0);
  assert.equal(combinado.entradas, 0);
  assert.equal(combinado.notificadas, 0);
  assert.equal(combinado.pdfsPendientes, 0);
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

test("filtrarClientes filtra por estado de pendientes", () => {
  const clientes = [
    combinarPendientes(mapearCliente(fila({ nro_cliente: 1 })), {
      entradas: 3,
      pendientes: 3,
      notificadas: 0,
    }),
    combinarPendientes(mapearCliente(fila({ nro_cliente: 2 })), {
      entradas: 2,
      pendientes: 0,
      notificadas: 2,
    }),
  ];

  assert.deepEqual(ESTADOS_CLIENTE, ["Todos", "Con pendientes", "Al día"]);
  assert.equal(filtrarClientes(clientes, { estado: "Todos" }).length, 2);
  assert.deepEqual(
    filtrarClientes(clientes, { estado: "Con pendientes" }).map(
      (c) => c.nroCliente,
    ),
    [1],
  );
  assert.deepEqual(
    filtrarClientes(clientes, { estado: "Al día" }).map((c) => c.nroCliente),
    [2],
  );
  assert.equal(filtrarClientes(clientes).length, 2);
});

test("filtrarClientes combina el estado con la búsqueda y el canal", () => {
  const clientes = [
    combinarPendientes(
      mapearCliente(
        fila({
          nro_cliente: 91,
          razon_social: "AUSTRAL TECH S.A.",
          emails: [],
          telefonos: ["5491162500623"],
        }),
      ),
      { entradas: 6, pendientes: 6, notificadas: 0 },
    ),
    combinarPendientes(
      mapearCliente(
        fila({
          nro_cliente: 4345,
          razon_social: "OXIMETAL SACFEI",
          emails: ["contaduria@oximetal.com.ar"],
          telefonos: [],
        }),
      ),
      { entradas: 1, pendientes: 1, notificadas: 0 },
    ),
    combinarPendientes(
      mapearCliente(
        fila({
          nro_cliente: 602,
          razon_social: "AUSTRAL SUR S.A.",
          emails: [],
          telefonos: ["5491100000000"],
        }),
      ),
      { entradas: 2, pendientes: 0, notificadas: 2 },
    ),
  ];

  assert.deepEqual(
    filtrarClientes(clientes, {
      estado: "Con pendientes",
      busqueda: "austral",
    }).map((c) => c.nroCliente),
    [91],
  );
  assert.deepEqual(
    filtrarClientes(clientes, {
      estado: "Con pendientes",
      canal: "Con correo",
    }).map((c) => c.nroCliente),
    [4345],
  );
  assert.deepEqual(
    filtrarClientes(clientes, { estado: "Al día", canal: "Con teléfono" }).map(
      (c) => c.nroCliente,
    ),
    [602],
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

test("alternarSeleccionCliente selecciona y deselecciona un cliente individual", () => {
  const s1 = alternarSeleccionCliente([], 91);
  assert.deepEqual(s1, [91]);

  const s2 = alternarSeleccionCliente(s1, 4345);
  assert.deepEqual(s2, [91, 4345]);

  const s3 = alternarSeleccionCliente(s2, 91);
  assert.deepEqual(s3, [4345]);

  const s4 = alternarSeleccionCliente(s3, null);
  assert.deepEqual(s4, [4345]);
});

test("alternarSeleccionTodos marca todos los visibles o los desmarca conservando otros", () => {
  const visibles = [
    mapearCliente(fila({ nro_cliente: 91 })),
    mapearCliente(fila({ nro_cliente: 4345 })),
  ];

  // Si ninguno o solo algunos están marcados, agrega los que faltan
  assert.deepEqual(alternarSeleccionTodos([], visibles), [91, 4345]);
  assert.deepEqual(alternarSeleccionTodos([91], visibles), [91, 4345]);
  assert.deepEqual(alternarSeleccionTodos([602, 91], visibles), [602, 91, 4345]);

  // Si todos los visibles ya están marcados, desmarca solo los visibles
  assert.deepEqual(alternarSeleccionTodos([91, 4345], visibles), []);
  assert.deepEqual(alternarSeleccionTodos([602, 91, 4345], visibles), [602]);
});

test("resumirSeleccionNotificacion calcula cobertura por canal elegido", () => {
  const clientes = [
    combinarPendientes(
      mapearCliente(
        fila({ nro_cliente: 1, emails: ["a@b.com"], telefonos: [] }),
      ),
      { entradas: 2, pendientes: 2, notificadas: 0 },
    ),
    combinarPendientes(
      mapearCliente(
        fila({ nro_cliente: 2, emails: [], telefonos: ["54911"] }),
      ),
      { entradas: 1, pendientes: 1, notificadas: 0 },
    ),
    combinarPendientes(
      mapearCliente(fila({ nro_cliente: 3, emails: [], telefonos: [] })),
      { entradas: 0, pendientes: 0, notificadas: 0 },
    ),
  ];

  assert.equal(CANALES_NOTIFICACION.length, 3);

  assert.deepEqual(resumirSeleccionNotificacion(clientes, "ambos"), {
    total: 3,
    conEmail: 1,
    conTelefono: 1,
    alcanzables: 2,
    sinCanalElegido: 1,
    pendientes: 3,
  });

  assert.deepEqual(resumirSeleccionNotificacion(clientes, "email"), {
    total: 3,
    conEmail: 1,
    conTelefono: 1,
    alcanzables: 1,
    sinCanalElegido: 2,
    pendientes: 3,
  });

  assert.deepEqual(resumirSeleccionNotificacion(clientes, "telefono"), {
    total: 3,
    conEmail: 1,
    conTelefono: 1,
    alcanzables: 1,
    sinCanalElegido: 2,
    pendientes: 3,
  });
});
