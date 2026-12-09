-- Enlaces para clientas más cortos y legibles: /c/talla-22-k7m4x9qd3h
-- El secreto son los 10 caracteres finales (31^10 ≈ 49 bits, generados por la base);
-- con enlaces que vencen en 6 horas como máximo, adivinar uno no es viable.
-- Los enlaces anteriores de 32 caracteres siguen funcionando hasta vencer.

create or replace function public.catalogos_token()
returns trigger language plpgsql set search_path = '' as $$
declare
  alfa constant text := 'abcdefghjkmnpqrstuvwxyz23456789'; -- sin i, l, o, 0, 1 (se confunden)
  b     bytea;
  azar  text := '';
  pref  text;
begin
  while length(azar) < 10 loop
    b := uuid_send(gen_random_uuid());
    for i in 0..15 loop
      -- Los bytes 6 y 8 de un UUID tienen bits fijos; los >= 248 se descartan para no sesgar.
      if i not in (6, 8) and get_byte(b, i) < 248 and length(azar) < 10 then
        azar := azar || substr(alfa, get_byte(b, i) % 31 + 1, 1);
      end if;
    end loop;
  end loop;
  pref := case when cardinality(new.tallas) <= 3
    then 'talla-' || (select string_agg(trim_scale(t)::text, '-' order by t) from unnest(new.tallas) t)
    else 'tallas' end;
  new.token := pref || '-' || azar; -- nunca se acepta un token enviado por el cliente
  return new;
end;
$$;
revoke all on function public.catalogos_token() from public, anon, authenticated;

drop trigger if exists catalogos_token on public.catalogos;
create trigger catalogos_token before insert on public.catalogos
  for each row execute function public.catalogos_token();

alter table public.catalogos drop constraint catalogos_token_formato;
alter table public.catalogos add constraint catalogos_token_formato
  check (token ~ '^([0-9a-f]{32}|tallas?(-[0-9]{1,2}(\.[0-9])?){0,3}-[a-hjkmnp-z2-9]{10})$');

do $do$
declare def text := pg_get_functiondef('public.catalogo_publico(text)'::regprocedure);
        viejo constant text := $v$p_token !~ '^[0-9a-f]{32}$'$v$;
begin
  if position(viejo in def) = 0 then raise exception 'catalogo_publico no tiene la validación esperada'; end if;
  execute replace(def, viejo, $n$p_token !~ '^([0-9a-f]{32}|tallas?(-[0-9]{1,2}(\.[0-9])?){0,3}-[a-hjkmnp-z2-9]{10})$'$n$);
end $do$;
