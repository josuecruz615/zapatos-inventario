-- =====================================================================
-- ZAPATONGT · Refuerzo de seguridad
--  1. Verificación en dos pasos exigida por la base: si un usuario activó
--     su código (TOTP), la sesión solo cuenta como autorizada después de
--     escribirlo (nivel aal2). Con la contraseña sola no ve ni toca nada.
--     Quien no la ha activado sigue entrando como antes.
--  2. Almacenamiento: solo imágenes y con tamaño máximo.
-- =====================================================================

create or replace function public.es_miembro()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.miembros where user_id = (select auth.uid()))
     and (
       coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
       or not exists (
         select 1 from auth.mfa_factors f
          where f.user_id = (select auth.uid()) and f.status = 'verified'
       )
     );
$$;

revoke execute on function public.es_miembro() from public, anon;
grant execute on function public.es_miembro() to authenticated;

update storage.buckets
   set file_size_limit = 20971520,  -- 20 MB
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif']
 where id = 'zapatongt-imagenes';
