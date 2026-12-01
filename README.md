# Auto-Fact

Notifica a los clientes de un estudio contable los comprobantes pendientes.

El flujo es deliberadamente simple:

1. Se sube la planilla de comprobantes pendientes (el export del sistema del
   cliente, en el formato que sea).
2. Se suben los PDFs de esos comprobantes.
3. El sistema cruza ambos por `(código, número)`, arma un paquete por cliente y
   lo cruza con los contactos de `public.clientes`.
4. Devuelve qué se puede notificar, qué PDF falta y qué cliente no tiene contacto.

Solo las filas con estado `PEN` son el lote: los demás estados (`PAR`, `PAG`,
etc.) no son deuda pendiente, se cuentan aparte y no generan paquete, entrada ni
alta de cartera. Los PDFs se identifican primero sin escribir nada; el bucket
`facturas_pdf` recibe únicamente los PDFs que quedan asociados a una entrada
persistida. Un PDF que no cruza con el lote no se guarda.

Cada corrida persiste una **foto de entradas** en `public.entradas` (una fila
por comprobante y por lote) y su log en `public.lotes_carga`. El listado de
entradas devuelve por defecto solo el último lote; los lotes anteriores quedan
disponibles por id. Cada carga es una foto independiente: sus entradas arrancan
en `pendiente`, aunque el comprobante ya se haya notificado antes, para poder
volver a notificar si sigue pendiente de pago.

## Formatos de planilla aceptados

El formato se detecta por el contenido del archivo, nunca por la extensión:

| Familia | Formatos |
| --- | --- |
| Excel moderno | `.xlsx`, `.xlsm`, `.xlsb` |
| Excel 97-2004 y anteriores | `.xls` (BIFF2 a BIFF8) |
| LibreOffice / OpenOffice | `.ods`, `.fods` |
| Texto plano | `.csv`, `.tsv`, `.txt` |
| Apple Numbers | `.numbers` |
| Exports HTML disfrazados de Excel | tablas HTML con extensión `.xls` |

Un PDF, una imagen o un archivo protegido con contraseña se rechazan con un
mensaje explícito.

**La hoja no se busca por nombre, y el nombre no influye en nada.** Se recorren
todas las hojas y se elige la primera cuyos encabezados reconozcan todas las
columnas obligatorias del contrato. Una hoja llamada `Hoja2` con notas no tiene
ninguna prioridad sobre una llamada `cosas raras` con la tabla. El encabezado se
busca entre las primeras 10 filas, así que una hoja puede traer un título, un
logo o notas arriba de la tabla.

No hay campo para forzar una hoja: si dos hojas cumplen el contrato, gana la
primera en orden del libro —nunca "la que reconoce más columnas"— y la respuesta
lista todas en `hojasCandidatas`. Si ninguna cumple, la respuesta es `422` con
una línea por hoja diciendo qué columnas le faltan. El nombre de la hoja leída se
devuelve en `hoja` y queda registrado en `lotes_carga`, solo como dato de
auditoría.

Los números y las fechas de los formatos de texto se leen con formato es-AR:
`31.169,98` y `03/12/2026` se interpretan como corresponde, sin que la librería
adivine a la manera en-US.

## Entradas por lote

`public.entradas` guarda la foto de cada lote de carga:

- Solo las filas `PEN` (deuda pendiente, con saldo y sin anulación) generan
  entrada. Los otros estados no se persisten.
- `lote_id` → `lotes_carga(id)`.
- `nro_cliente`, `razon_social`, `fecha`, `codigo`, `numero`, `letra`,
  `fecha_vencimiento`.
- `estado`: `pendiente` o `notificado`.
- `pdf_path` y `pdf_cargado`: el PDF vive en Storage; `pdf_cargado` se deriva
  del path. Si el lote no trae el PDF, se hereda el último path conocido del
  mismo `(codigo, numero)`.
- Sin columnas de saldo ni total.

Cada lote es una foto independiente: no hay upsert global y sus entradas
arrancan en `pendiente`. El contador de pendientes por cliente se calcula sobre
la foto consultada (por defecto la última) agrupando por `nro_cliente`; no se
almacena.

## Stack

- Next.js 16 (App Router, Turbopack)
- Supabase (Postgres + Storage + edge function `extract-invoice`)
- Auth.js v5 con Google, restringido por `ADMIN_EMAILS`

## Comandos

```bash
npm run dev
npm test
npm run lint
npm run build
```

Tests de la edge function:

```bash
deno test supabase/functions/extract-invoice/
```

## Variables de entorno

Copiar `.env.example` a `.env.local` y completar:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` — server-only, bypassa RLS. Nunca `NEXT_PUBLIC_*`.
- `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
- `ADMIN_EMAILS`
- `INTERNAL_FUNCTION_SECRET` — el mismo valor configurado en la edge function.

## API

- `GET /api/clientes` — listado paginado de contactos. Acepta `q` (busca por
  razón social y, si es numérico, por número de cliente), `limit` (1-200,
  default 50) y `offset`. Devuelve `{ total, limit, offset, clientes }`.
- `POST /api/clientes` — alta individual sin planilla. Cuerpo
  `{ nro_cliente, razon_social?, emails?, telefonos? }`; responde `201` con el
  cliente y `409` si ese número ya existe. El alta no pisa datos: editar es
  `PATCH`. Alcanza con un dato además del número (razón social, email o
  teléfono).
- `GET /api/clientes/[nroCliente]` — detalle de un cliente. `404` si no existe.
- `PATCH /api/clientes/[nroCliente]` — edición parcial de `razon_social`,
  `emails` y `telefonos`. Un campo ausente no se toca; `null` limpia la lista.
- `DELETE /api/clientes/[nroCliente]` — borra el cliente y devuelve la fila
  borrada. `404` si no existe. Para quitar un email o un teléfono puntual se
  usa `PATCH` con `null`; el `DELETE` es para el cliente entero.
- `GET /api/lotes` — historial paginado de corridas del lote de carga.
- `GET /api/entradas` — foto de entradas del último lote. Acepta `lote` (id o
  `ultimo`, default) y devuelve `{ lote, total, entradas }`. Cada entrada trae
  `id`, `nro_cliente`, `razon_social`, `email`, `telefonos`, `fecha`, `codigo`,
  `numero`, `letra`, `fecha_vencimiento`, `lote_id`, `estado`, `pdf_cargado`,
  `pdf_path`, `notificado_at` y `created_at`. Sin saldos ni totales.
- `GET /api/entradas/resumen` — contador por cliente sobre la foto consultada
  (`lote` opcional). Devuelve `{ lote, total, pendientes, notificadas,
  porCliente }`; `porCliente` trae `nro_cliente`, `razon_social`, `email`,
  `telefonos`, `entradas`, `pendientes` y `notificadas`.
- `PATCH /api/entradas` — cambia el estado de una lista de entradas. Cuerpo
  `{ ids: number[], estado: "pendiente" | "notificado" }`; responde
  `{ actualizadas }`. No envía nada: el envío real es `POST /api/notificaciones`.
- `POST /api/extract` — extrae la identidad de los PDFs. Con `?identificar=1`
  no escribe nada en Storage: devuelve `codigo` y `numero` sin subir el archivo
  ni mandar a cuarentena. Es la primera pasada de la carga.
- `POST /api/clientes/import` — importa la planilla de contactos a
  `public.clientes`. Acepta cualquier formato de la tabla de arriba y detecta la
  hoja por sus encabezados. Con `?preview=1` lee el archivo y cuenta
  `nuevos`, `actualizados` y `sinCambios` sin escribir nada: la vista lo usa para
  pedir confirmación antes de importar.
- `POST /api/comprobantes/lote` — solo con las filas `PEN` de la planilla: cruza
  con los PDFs y los contactos, persiste la foto en `public.entradas` y el log en
  `public.lotes_carga` de forma atómica, y devuelve el lote con `loteId`. Acepta
  cualquier formato y detecta la hoja por sus encabezados. Con `?preview=1`
  cruza y devuelve el lote —incluido `pdfsRequeridos`— sin crear clientes ni
  registrar nada: es la pasada que decide qué PDFs se suben a Storage. Los
  estados que no son `PEN` se cuentan en `resumen.omitidasNoPendientes` y no
  forman parte de ninguna otra lista.
- `POST /api/notificaciones` — envía de verdad. Cuerpo
  `{ lote_id, canal, clientes }` con `canal` en `email`, `telefono` o `ambos`.
  Manda un correo por cliente con los PDFs de sus comprobantes pendientes del
  lote y registra el envío en `public.notificaciones`. Responde
  `{ lote, canal, resumen, resultados, actualizadas, error_registro }`.

Ambas rutas devuelven `hoja` (la que se leyó), `formato` (el detectado) y
`filaEncabezado` (dónde estaba la fila de títulos). Si ninguna hoja cumple el
contrato de columnas, responden `422` con `detalle`: una línea por hoja con las
columnas que le faltan.

Los contactos se guardan como listas (`emails`, `telefonos`); el primero es el
principal. El import reemplaza los contactos que trae el archivo: un correo nuevo
saca al viejo. Un campo vacío, en cambio, no borra lo que estaba, así un export
incompleto no vacía contactos. Solo se escriben las filas que cambian algo: un
cliente que llega idéntico no se actualiza ni se reporta como actualizado. Para
quitar un contacto puntual se usa `PATCH` con `null`; para dar de baja al cliente
entero, `DELETE`.

Todas las rutas exigen sesión de admin.

## Notificaciones

Cada envío es por cliente, no por comprobante: un correo con todos sus PDFs
pendientes del lote. El registro vive en `public.notificaciones` con unique
`(lote_id, nro_cliente, canal)`, que es la llave de idempotencia: el mismo lote
no se manda dos veces y un lote nuevo habilita volver a notificar.

Antes de llamar al proveedor la fila nace en `en_curso`; al terminar pasa a
`enviado` (con el id del proveedor) o `error` (con el mensaje tal cual lo
devolvió Resend). Un `en_curso` abandonado por más de 15 minutos se puede
retomar, para que un proceso muerto no deje a un cliente sin notificar nunca.

Solo se marcan `notificado` las entradas que viajaron adjuntas y cuyo correo el
proveedor aceptó. Una entrada sin PDF no se inventa: el cliente queda `omitido`
con motivo `sin_pdf` y sigue `pendiente` para la próxima carga.

### Canales

- `email` — Resend. Requiere `RESEND_API_KEY` y `RESEND_FROM_EMAIL` en el servidor;
  sin ellas la ruta responde `503` y no escribe nada.
- `telefono` — WhatsApp. Todavía no está implementado: Meta exige una plantilla
  aprobada y codificar un nombre adivinado sería un error silencioso. La ruta
  responde `409` con `motivo: "whatsapp_no_configurado"`.
- `ambos` — manda el correo y reporta WhatsApp como omitido, sin fingir que
  salió.

