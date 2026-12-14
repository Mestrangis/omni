-- Los contadores tambien tienen fecha de inicio ("desde"), que se puede ocultar. Las estadisticas parten de ella.
alter table public.contadores add column mostrar_desde boolean not null default true;
grant insert (mostrar_desde), update (mostrar_desde) on public.contadores to authenticated;

create or replace function public.contadores_antes() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.titulo := btrim(new.titulo);
  new.sujeto_texto := nullif(btrim(new.sujeto_texto), '');
  if tg_op = 'INSERT' then
    new.valor := new.valor_inicial;
  elsif new.valor_inicial <> old.valor_inicial then
    new.valor := old.valor + new.valor_inicial - old.valor_inicial;
  end if;
  -- Los contadores siempre tienen fecha de inicio: si no llega (versiones viejas de la app), la que habia o la de creacion.
  if new.tipo = 'contador' and new.desde is null then
    new.desde := case tg_op when 'UPDATE' then coalesce(old.desde, new.creado_en) else new.creado_en end;
  end if;
  new.actualizado_en := now();
  return new;
end $$;

update public.contadores set desde = creado_en where tipo = 'contador' and desde is null;

create or replace function public.guardar_contador(d jsonb, miembros jsonb default '[]') returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid := (d ->> 'id')::uuid;
begin
  if exists (select 1 from public.contadores where id = v_id) then
    update public.contadores set titulo = d ->> 'titulo', sujeto_usuario = (d ->> 'sujeto_usuario')::uuid,
      sujeto_texto = d ->> 'sujeto_texto', valor_inicial = coalesce((d ->> 'valor_inicial')::integer, 0),
      desde = (d ->> 'desde')::timestamptz, hasta = (d ->> 'hasta')::timestamptz, imagen_url = d ->> 'imagen_url',
      color_fondo = d ->> 'color_fondo', color_numero = d ->> 'color_numero', tipografia = d ->> 'tipografia',
      visibilidad = d ->> 'visibilidad', grupo_permiso = d ->> 'grupo_permiso',
      mostrar_desde = coalesce((d ->> 'mostrar_desde')::boolean, mostrar_desde)
    where id = v_id;
    if not found then raise exception 'No puedes editar este marcador'; end if;
  else
    insert into public.contadores (id, titulo, tipo, sujeto_usuario, sujeto_texto, valor_inicial, desde, hasta,
      imagen_url, color_fondo, color_numero, tipografia, visibilidad, grupo_permiso, mostrar_desde)
    values (v_id, d ->> 'titulo', d ->> 'tipo', (d ->> 'sujeto_usuario')::uuid, d ->> 'sujeto_texto',
      coalesce((d ->> 'valor_inicial')::integer, 0), (d ->> 'desde')::timestamptz, (d ->> 'hasta')::timestamptz,
      d ->> 'imagen_url', d ->> 'color_fondo', d ->> 'color_numero', d ->> 'tipografia',
      d ->> 'visibilidad', d ->> 'grupo_permiso', coalesce((d ->> 'mostrar_desde')::boolean, true));
  end if;
  delete from public.contador_miembros where contador_id = v_id;
  insert into public.contador_miembros (contador_id, usuario_id, permiso)
    select v_id, (m ->> 'usuario_id')::uuid, m ->> 'permiso' from jsonb_array_elements(miembros) m;
  return v_id;
end $$;

create or replace function public.contador_estadisticas(c uuid, zona text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with k as (
    -- "antiguo": empieza antes del dia en que se creo, asi que el valor inicial tambien cuenta para la media.
    select valor, coalesce(desde, creado_en) as desde,
      (coalesce(desde, creado_en) at time zone zona)::date < (creado_en at time zone zona)::date as antiguo
    from public.contadores where id = c
  ),
  e as (
    select autor, tipo, case tipo when 'suma' then 1 else -1 end as d, (creado_en at time zone zona) as t
    from public.contador_entradas where contador_id = c and tipo in ('suma', 'resta') and creado_en >= (select desde from k)
  ),
  hoy as (select date_trunc('week', now() at time zone zona) as lunes),
  semanas as (
    select s.i, coalesce(sum(e.d), 0) as n from generate_series(11, 0, -1) as s(i) cross join hoy
    left join e on date_trunc('week', e.t) = hoy.lunes - make_interval(weeks => s.i) group by s.i
  ),
  dias as (select t::date as dia, sum(d) as n from e group by 1 having sum(d) > 0 order by 2 desc, 1 desc limit 1),
  quien as (select autor, count(*) as n from e where tipo = 'suma' and autor is not null
    group by autor order by 2 desc, max(t) desc limit 1)
  select jsonb_build_object(
    'semanas', (select jsonb_agg(greatest(n, 0) order by i desc) from semanas),
    'esta_semana', (select n from semanas where i = 0),
    'media', (select round((case when k.antiguo then k.valor else coalesce((select sum(d) from e), 0) end)::numeric
      / greatest(1, ceil(extract(epoch from now() - k.desde) / 604800)), 1) from k),
    'record_dia', (select jsonb_build_object('n', n, 'dia', dia) from dias),
    'quien', (select jsonb_build_object('usuario', autor, 'n', n) from quien))
$$;
