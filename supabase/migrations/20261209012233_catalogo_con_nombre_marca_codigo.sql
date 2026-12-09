-- =====================================================================
-- ZAPATONGT · El catálogo para clientes muestra nombre, marca y código
-- de cada modelo (en lugar de solo un número de referencia).
-- Sigue sin devolver costo, cantidades, clientes ni ventas.
-- =====================================================================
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
        'nombre', p.nombre,
        'marca', m.nombre,
        'codigo', p.codigo,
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
