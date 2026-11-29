# Auto-Fact

Notifica a los clientes de un estudio contable los comprobantes pendientes.

El flujo es deliberadamente simple:

1. Se sube el Excel de comprobantes pendientes (export `Hoja2`, solo `.xlsx`).
2. Se suben los PDFs de esos comprobantes.
3. El sistema cruza ambos por `(código, número)`, arma un paquete por cliente y
   lo cruza con los contactos de `public.clientes`.
4. Devuelve qué se puede notificar, qué PDF falta y qué cliente no tiene contacto.

Los comprobantes **no se persisten**: el Excel es una foto del momento. Solo se
guardan los contactos de los clientes y los PDFs en Storage. Así el cliente no
tiene que avisar cuándo una factura se salda: vuelve a exportar el Excel.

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
- `GET /api/clientes/[nroCliente]` — detalle de un cliente. `404` si no existe.
- `PATCH /api/clientes/[nroCliente]` — edición parcial de `razon_social`,
  `emails` y `telefonos`. Un campo ausente no se toca; `null` limpia la lista.
- `GET /api/lotes` — historial paginado de corridas del lote de carga.
- `POST /api/extract` — sube PDFs y devuelve su identidad.
- `POST /api/clientes/import` — importa el Excel de contactos a `public.clientes`.
- `POST /api/comprobantes/lote` — cruza el Excel de comprobantes con los PDFs y
  los contactos persistidos. Cada corrida deja un registro en `public.lotes_carga`.

Los contactos se guardan como listas (`emails`, `telefonos`); el primero es el
principal. El import es aditivo: suma contactos, nunca borra. Para borrar uno,
se usa `PATCH`.

Todas las rutas exigen sesión de admin. El envío de notificaciones todavía no
está implementado.
