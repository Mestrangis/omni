-- Inicio de cada persona: en que orden van sus tarjetas y cuales oculta. null = como viene de serie.
-- { "orden": ["herramientas", "toca", ...], "ocultos": ["pista", ...] }
alter table public.herramientas_orden add column inicio jsonb
  check (inicio is null or (jsonb_typeof(inicio) = 'object' and jsonb_typeof(inicio -> 'orden') = 'array'
    and jsonb_typeof(inicio -> 'ocultos') = 'array' and length(inicio::text) < 1000));

create function public.inicio_guardar(nuevo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  insert into public.herramientas_orden as h (usuario, inicio) values (auth.uid(), nuevo)
    on conflict (usuario) do update set inicio = excluded.inicio;
end $$;
revoke execute on function public.inicio_guardar(jsonb) from public, anon, authenticated;
grant execute on function public.inicio_guardar(jsonb) to authenticated;
