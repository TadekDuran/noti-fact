-- Corrige el identificador con guion ("razon-social") que quedó en la base.
--
-- En SQL conviene `razon_social`: no requiere comillas y coincide con el código.
-- Idempotente: si la columna ya está bien, no hace nada.

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'clientes'
      and column_name = 'razon-social'
  ) then
    execute 'alter table public.clientes rename column "razon-social" to razon_social';
  end if;
end $$;
