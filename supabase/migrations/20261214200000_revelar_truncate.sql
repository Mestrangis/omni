-- Supabase rechaza desde la API los DELETE y UPDATE sin WHERE (safeupdate): la tabla temporal se vacia con TRUNCATE.
create or replace function public.cartas_revelar(texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  aj public.cartas_ajustes;
  escrito text[] := public.cartas_palabras(left(texto, 300));
  q jsonb; elegida public.cartas; parciales jsonb; nueva boolean := false;
begin
  select * into aj from public.cartas_ajustes;
  if cardinality(escrito) = 0 then raise exception 'Escribe alguna palabra.'; end if;
  if cardinality(escrito) > aj.palabras then raise exception 'Como mucho, % palabras por búsqueda.', aj.palabras; end if;

  perform pg_advisory_xact_lock(73121, hashtext(yo::text)); -- una busqueda a la vez por persona
  q := public.cartas_quedan(yo);
  if (q ->> 'quedan')::integer = 0 then return jsonb_build_object('resultado', 'limite') || q; end if;
  delete from public.carta_busquedas where usuario = yo and creado_en < now() - interval '1 day';
  insert into public.carta_busquedas (usuario) values (yo);
  q := public.cartas_quedan(yo);

  create temp table if not exists cartas_aciertos (carta uuid, n integer, hacen_falta integer) on commit delete rows;
  truncate pg_temp.cartas_aciertos;
  insert into pg_temp.cartas_aciertos
    select c.id, count(distinct v.clave), c.claves_necesarias
    from public.cartas c join public.carta_variantes v on v.carta_id = c.id
    where not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = yo)
      and public.cartas_contiene(escrito, v.palabras)
    group by c.id;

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
      'carta', public.cartas_ficha(elegida) || jsonb_build_object('origen', 'descubierta', 'de', null, 'conseguida_en', now())) || q;
  end if;

  insert into public.carta_casi as k (usuario, carta_id, aciertos, palabras)
    select yo, carta, n, btrim(left(texto, 300)) from pg_temp.cartas_aciertos
    on conflict (usuario, carta_id) do update
      set aciertos = excluded.aciertos, palabras = excluded.palabras, creado_en = now()
      where excluded.aciertos >= k.aciertos;
  select jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', a.n, 'necesarias', a.hacen_falta)
    order by a.n::numeric / a.hacen_falta desc, c.id) into parciales
    from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta;
  return (case when parciales is null then jsonb_build_object('resultado', 'nada')
    else jsonb_build_object('resultado', 'casi', 'parciales', parciales) end) || q;
end $$;
