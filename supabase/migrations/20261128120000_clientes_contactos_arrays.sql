-- Contactos como listas: un cliente puede tener varios emails y teléfonos.
--
-- Backfill desde las columnas escalares y drop de las viejas. Es idempotente:
-- si el backfill ya corrió, no vuelve a tocar los arrays.
--
-- RLS sigue habilitado sin políticas: solo la secret key server-side lee y
-- escribe. La publishable key no ve nada.

alter table public.clientes
  add column if not exists emails text[] not null default '{}',
  add column if not exists telefonos text[] not null default '{}';

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'clientes'
      and column_name = 'email'
  ) then
    execute $backfill$
      update public.clientes
      set emails = coalesce((
        select array_agg(distinct lower(btrim(e)))
        from unnest(array[email, email_2]) as e
        where e is not null and btrim(e) <> ''
      ), '{}')
      where emails = '{}'
    $backfill$;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'clientes'
      and column_name = 'telefono'
  ) then
    execute $backfill$
      update public.clientes
      set telefonos = coalesce((
        select array_agg(distinct regexp_replace(btrim(t), '\D', '', 'g'))
        from unnest(array[telefono]) as t
        where t is not null and btrim(t) <> ''
      ), '{}')
      where telefonos = '{}'
    $backfill$;
  end if;
end $$;

alter table public.clientes
  drop column if exists email,
  drop column if exists email_2,
  drop column if exists telefono;

comment on column public.clientes.emails is
  'Emails del cliente, normalizados a minúsculas. El primero es el principal.';
comment on column public.clientes.telefonos is
  'Teléfonos del cliente en dígitos (E.164 sin +). El primero es el principal.';
