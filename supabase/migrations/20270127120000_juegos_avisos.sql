-- Los avisos de quien esta listo, nunca mas de dos por segundo: quien se queda sin avisar lo vuelve a intentar (devuelve si sigue pendiente).
create or replace function public.juegos_difunde(s uuid, forzar boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; a public.juegos_avisadas; f text; li text; n integer; seg timestamptz := date_trunc('second', clock_timestamp()); hay boolean := to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null;
begin
  select * into x from public.juegos_salas where id = s;
  if not found then return false; end if;
  select * into a from public.juegos_avisadas where sala = s;
  if a.v >= x.v then return false; end if;
  f := md5(((to_jsonb(x) - array['v', 'actualizada_en', 'votaron', 'usadas']) || jsonb_build_object('datos', x.datos - 'listos'))::text);
  if a.firma = f and a.en > clock_timestamp() - interval '500 milliseconds' then return true; end if;
  li := md5(x.estado || x.dentro::text);
  if hay then
    if a.v is not null then execute 'select realtime.send($1, $2, $3, true)' using jsonb_build_object('sala', to_jsonb(x) - 'usadas', 't', floor(extract(epoch from clock_timestamp()) * 1000)), 'cambio', 'sala:' || s; end if;
    if a.lista is distinct from li then execute 'select realtime.send($1, $2, $3, true)' using '{}'::jsonb, 'cambio', 'salas'; end if;
  end if;
  n := 1 + cardinality(x.dentro);
  insert into public.juegos_avisadas values (s, x.v, f, li, clock_timestamp(), seg, n)
    on conflict (sala) do update set v = excluded.v, firma = excluded.firma, lista = excluded.lista, en = excluded.en, segundo = excluded.segundo,
      cuantos = case when juegos_avisadas.segundo = excluded.segundo then juegos_avisadas.cuantos else 0 end + excluded.cuantos
    returning cuantos into n;
  if x.estado not in ('esperando', 'cerrada') then
    update public.juegos_partidas p set avisos = p.avisos + 1 + cardinality(x.dentro), pico = greatest(p.pico, n) where p.sala = s and p.acabo is null;
  end if;
  return false;
end $$;
drop function public.juegos_sala_avisar(uuid);
create function public.juegos_sala_avisar(s uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_miembro() or not exists (select 1 from public.juegos_salas x where x.id = s and auth.uid() = any (x.dentro) for update) then return false; end if;
  return public.juegos_difunde(s);
end $$;
revoke execute on function public.juegos_sala_avisar(uuid) from public, anon;
grant execute on function public.juegos_sala_avisar(uuid) to authenticated;
-- Lo que un movil todavia no ha medido se queda vacio.
create or replace function public.juegos_sala_mio(s uuid, va integer default -1, m jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare q uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if m is not null and jsonb_typeof(m) = 'object' then
    select p.id into q from public.juegos_partidas p join public.juegos_salas x on x.id = p.sala and auth.uid() = any (x.dentro) where p.sala = s order by p.empezo desc limit 1;
    if q is not null then
      insert into public.juegos_partidas_gente values (q, auth.uid(), left(coalesce(m ->> 'movil', ''), 20), least((m ->> 'jugadas')::numeric, 99999)::integer, case when m ->> 'retraso' is not null then least((m ->> 'retraso')::numeric, 999999)::integer end,
          case when m ->> 'peor' is not null then least((m ->> 'peor')::numeric, 999999)::integer end, case when m ->> 'llegada' is not null then greatest(0, least((m ->> 'llegada')::numeric, 999999))::integer end, least((m ->> 'reconexiones')::numeric, 99999)::integer, least((m ->> 'errores')::numeric, 99999)::integer)
        on conflict (partida, usuario) do update set movil = excluded.movil, jugadas = excluded.jugadas, retraso = excluded.retraso, peor = excluded.peor, llegada = excluded.llegada,
          reconexiones = greatest(juegos_partidas_gente.reconexiones, excluded.reconexiones), errores = greatest(juegos_partidas_gente.errores, excluded.errores);
    end if;
  end if;
  return public.juegos_estado(s, va);
end $$;
