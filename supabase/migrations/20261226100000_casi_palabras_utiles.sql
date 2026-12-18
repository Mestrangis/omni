-- Casi encontradas: se guardan solo las palabras que contaron para esa carta (las que aciertan alguna de sus
-- claves y los principios utiles), no todo lo buscado. Las que ya habia se recalculan con el mismo criterio.

-- Las palabras de lo escrito que encajan en alguna variante de la carta, en el orden en que se escribieron.
create function public.cartas_palabras_utiles(escrito text[], carta uuid) returns text
language sql stable set search_path = '' as $$
  with m as (
    select coalesce(bit_or(e.mascara), 0) m from public.carta_variantes v
      cross join lateral public.cartas_encajes(escrito, v.palabras) e where v.carta_id = carta
  )
  select string_agg(escrito[i], ' ' order by i) from m, generate_subscripts(escrito, 1) i where m.m & (1 << (i - 1)) <> 0
$$;
revoke execute on function public.cartas_palabras_utiles(text[], uuid) from public, anon, authenticated;

create or replace function public.cartas_revelar(texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  aj public.cartas_ajustes;
  escrito text[] := public.cartas_palabras(left(texto, 300));
  elegida public.cartas; parciales jsonb; nueva boolean := false;
begin
  select * into aj from public.cartas_ajustes;
  if cardinality(escrito) = 0 then raise exception 'Escribe alguna palabra.'; end if;
  if cardinality(escrito) > aj.palabras then raise exception 'Como mucho, % palabras por búsqueda.', aj.palabras; end if;
  perform pg_advisory_xact_lock(73121, hashtext(yo::text)); -- una busqueda a la vez por persona

  create temp table if not exists cartas_aciertos (carta uuid, n integer, hacen_falta integer) on commit delete rows;
  truncate pg_temp.cartas_aciertos;
  insert into pg_temp.cartas_aciertos select * from public.cartas_aciertos_de(yo, escrito);

  select c.* into elegida from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta
    where a.n >= a.hacen_falta order by random() limit 1;
  if elegida.id is not null then
    -- Bloquea la carta: si dos personas la aciertan a la vez, solo una es la primera.
    select * into elegida from public.cartas where id = elegida.id for update;
    if elegida.id is null then raise exception 'Esa carta acaba de desaparecer. Prueba otra vez.'; end if;
    insert into public.carta_coleccion (usuario, carta_id, origen) values (yo, elegida.id, 'descubierta')
      on conflict do nothing;
    if elegida.descubierta_en is null then
      update public.cartas set descubierta_por = yo, descubierta_en = now() where id = elegida.id returning * into elegida;
      if elegida.comunitaria then
        nueva := true;
        insert into public.carta_coleccion (usuario, carta_id, origen, de)
          select id, elegida.id, 'comunitaria', yo from public.usuarios on conflict do nothing;
      end if;
    end if;
    return jsonb_build_object('resultado', 'carta', 'desbloqueada', nueva,
      'carta', public.cartas_ficha(elegida) || jsonb_build_object('origen', 'descubierta', 'de', null, 'conseguida_en', now()));
  end if;

  insert into public.carta_casi as k (usuario, carta_id, aciertos, palabras)
    select yo, carta, n, coalesce(nullif(public.cartas_palabras_utiles(escrito, carta), ''), btrim(left(texto, 300))) from pg_temp.cartas_aciertos
    on conflict (usuario, carta_id) do update
      set aciertos = excluded.aciertos, palabras = excluded.palabras, creado_en = now()
      where excluded.aciertos >= k.aciertos;
  select jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', a.n, 'necesarias', a.hacen_falta)
    order by a.n::numeric / a.hacen_falta desc, c.id) into parciales
    from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta;
  return case when parciales is null then jsonb_build_object('resultado', 'nada')
    else jsonb_build_object('resultado', 'casi', 'parciales', parciales) end;
end $$;

update public.carta_casi k set palabras = u.p
  from (select usuario, carta_id, public.cartas_palabras_utiles(public.cartas_palabras(palabras), carta_id) p from public.carta_casi) u
  where u.usuario = k.usuario and u.carta_id = k.carta_id and coalesce(u.p, '') <> '' and u.p <> k.palabras;
