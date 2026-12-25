-- La caza a medida: cuatro cierres como minimo (el que coincide con el final no cuenta).
do $$
declare f text := pg_get_functiondef('public.juegos_opciones(text,jsonb,uuid[])'::regprocedure);
  a text := 'least(90, greatest(10, coalesce((o ->> ''min'')::integer, 30))) / 2)'; b text := '(least(90, greatest(10, coalesce((o ->> ''min'')::integer, 30))) - 1) / 4)';
begin
  if strpos(f, a) = 0 then raise exception 'juegos_opciones ha cambiado'; end if;
  execute replace(f, a, b);
end $$;

-- ABRIR LA APP. Lo que mas costaba de inicio_todo:
-- 1. Fuera de su horario, una competicion buscaba su ultima noche hacia atras, de 5 en 5 minutos, un dia entero. Sale de una cuenta.
create or replace function public.competicion_actual(modo text, inicio integer, fin integer, zona text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare clave date; en_curso boolean := true; aqui timestamp := now() at time zone zona;
begin
  if modo = 'ninguno' then return null; end if;
  clave := public.competicion_periodo(modo, inicio, fin, zona, now());
  if clave is null then
    en_curso := false;
    -- Si es de las que caben en un dia y la de hoy ya ha acabado, hoy; si no, la que empezo ayer.
    clave := aqui::date - case when inicio < fin and aqui::time >= make_time(0, 0, 0) + make_interval(mins => fin) then 0 else 1 end;
  end if;
  return jsonb_build_object('clave', clave, 'en_curso', en_curso,
    'desde', public.competicion_inicio(modo, inicio, zona, clave),
    'hasta', public.competicion_fin(modo, inicio, fin, zona, clave));
end $$;

-- Estas tres son solo cuentas (nada de tablas): sin "set", Postgres las mete dentro de la consulta en vez de llamarlas fila a fila.
alter function public.competicion_periodo(text, integer, integer, text, timestamptz) reset search_path;
alter function public.competicion_inicio(text, integer, text, date) reset search_path;
alter function public.competicion_fin(text, integer, integer, text, date) reset search_path;

-- En "sql" se planean enteras cada vez que se llaman; en plpgsql, solo la primera de cada conexion.
do $$
declare f regprocedure; d text; cuerpo text;
begin
  foreach f in array array['public.competiciones_estado(uuid[])', 'public.contadores_todo()', 'public.porras_todo()', 'public.encuestas_lista(integer)']::regprocedure[] loop
    d := pg_get_functiondef(f); cuerpo := (select prosrc from pg_proc where oid = f);
    if d !~ 'LANGUAGE sql' then raise exception '% ha cambiado', f; end if;
    execute replace(replace(d, cuerpo, E'\nbegin return (' || rtrim(cuerpo, E' \n;') || E');\nend '), 'LANGUAGE sql', 'LANGUAGE plpgsql');
  end loop;
end $$;

-- 2. Los permisos se miran una vez por consulta, no una por fila (y la de las porras, una lista entera por cada porra).
create or replace function public.contadores_mios() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k.id), '{}') from public.contadores k where (select public.es_miembro())
    and (k.creador = (select auth.uid()) or k.visibilidad = 'grupo'
      or (k.visibilidad = 'personas' and k.id in (select m.contador_id from public.contador_miembros m where m.usuario_id = (select auth.uid())))) $$;
create or replace function public.porras_mias() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k.id), '{}') from public.porras k where (select public.es_miembro()) and (k.visibilidad = 'grupo' or k.creador = (select auth.uid())
    or k.id in (select m.porra_id from public.porra_miembros m where m.usuario_id = (select auth.uid()))) $$;
create or replace function public.porras_destapadas() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k.id), '{}') from public.porras k where k.id = any ((select public.porras_mias())::uuid[]) and (k.estado <> 'abierta' or k.cierre <= now()) $$;

-- 3. Las tareas del reloj no empiezan todas en el mismo minuto. La de las capsulas se queda en punto: abren a su hora.
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
  perform cron.schedule('cartas-pistas', '2-59/5 * * * *', 'select public.cartas_publicar_pistas()');
  perform cron.schedule('juegos-salas', '1-59/2 * * * *', 'select public.juegos_salas_cerrar()');
end if; end $$;
