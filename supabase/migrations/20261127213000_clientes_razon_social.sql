-- Alinea la columna con el encabezado "Razón social" del Excel de contactos.
--
-- Es idempotente: si la columna ya se llama `razon_social`, no hace nada.

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'clientes'
      and column_name = 'nombre'
  ) then
    execute 'alter table public.clientes rename column nombre to razon_social';
  end if;
end $$;
