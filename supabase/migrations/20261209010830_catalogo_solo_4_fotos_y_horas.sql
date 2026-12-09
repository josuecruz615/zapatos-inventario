-- =====================================================================
-- ZAPATONGT · Catálogo para clientes, más estricto
--  1. La clienta solo ve modelos que tienen sus 4 fotos de catálogo
--     (ya no se usa la foto principal del inventario como respaldo).
--  2. Los enlaces duran horas, no días: 6 horas como máximo.
--  3. Limpieza: las tablas y la función del sistema anterior quedan sin
--     ningún permiso para la API.
-- =====================================================================

-- 1 y 2 ---------------------------------------------------------------
alter table public.catalogos alter column expira_at set default (now() + interval '2 hours');
alter table public.catalogos drop constraint catalogos_vigencia_maxima;
alter table public.catalogos add constraint catalogos_vigencia_maxima
  check (expira_at <= created_at + interval '6 hours 5 minutes');

create or replace function public.catalogo_publico(p_token text)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  c           public.catalogos;
  v_productos jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;

  select * into c from public.catalogos
   where token = p_token and revocado_at is null and expira_at > now();
  if not found then
    return null;
  end if;

  -- Las vistas de la dueña (con sesión) no se cuentan.
  if not public.es_miembro() then
    update public.catalogos set vistas = vistas + 1, ultima_vista_at = now() where id = c.id;
  end if;

  select coalesce(jsonb_agg(x.j order by x.marca, x.nombre, x.id), '[]'::jsonb) into v_productos
  from (
    select p.id, m.nombre as marca, p.nombre,
      jsonb_strip_nulls(jsonb_build_object(
        'ref', p.id,
        'tallas', d.tallas,
        'precio', case when c.mostrar_precio then p.precio end,
        'fotos', f.fotos
      )) as j
    from public.productos p
    join public.marcas m on m.id = p.marca_id
    join lateral (
      select jsonb_agg(t.talla order by t.talla) as tallas
        from public.producto_tallas t
       where t.producto_id = p.id and t.existencia > 0 and t.talla = any (c.tallas)
    ) d on d.tallas is not null
    -- Solo modelos con las 4 fotos (portada, izquierdo, derecho, abajo).
    join lateral (
      select jsonb_agg(pf.url order by pf.orden) as fotos, count(*) as n
        from public.producto_fotos pf
       where pf.producto_id = p.id and pf.orden between 1 and 4
    ) f on f.n = 4
    where p.activo
  ) x;

  return jsonb_build_object(
    'tallas', to_jsonb(c.tallas),
    'mostrar_precio', c.mostrar_precio,
    'expira', c.expira_at,
    'productos', v_productos
  );
end;
$$;

revoke all on function public.catalogo_publico(text) from public;
grant execute on function public.catalogo_publico(text) to anon, authenticated;

-- 3 -------------------------------------------------------------------
-- Tablas del sistema anterior (vacías; el respaldo está en respaldo_20261126).
revoke all on public."INVENTARIO", public."CLIENTE", public."VENTAS", public."DETALLE_VENTAS" from anon, authenticated;
-- Función de trigger vieja: nadie la llama por la API.
revoke all on function public.enforce_uppercase_nombre() from public, anon, authenticated;
alter function public.enforce_uppercase_nombre() set search_path = '';
