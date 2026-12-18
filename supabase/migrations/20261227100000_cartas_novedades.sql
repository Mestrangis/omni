-- Coleccion incremental: la app guarda lo que ya tiene y solo pide lo que ha cambiado desde su marca.

-- Cuando cambio por ultima vez lo que se ve de una carta (sus datos o cuantos la tienen).
alter table public.cartas add column cambiado_en timestamptz not null default now();
create index on public.cartas (cambiado_en);
create function public.cartas_marcar() returns trigger
language plpgsql set search_path = '' as $$
begin new.cambiado_en := clock_timestamp(); return new; end $$;
create trigger marcar before insert or update on public.cartas for each row execute function public.cartas_marcar();

-- "tienen" cambia al entrar o salir de una coleccion y al activar o desactivar a alguien.
create function public.cartas_marcar_tienen() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cartas set cambiado_en = clock_timestamp() where id in (select carta_id from tocadas);
  return null;
end $$;
create trigger marcar_entra after insert on public.carta_coleccion referencing new table as tocadas
  for each statement execute function public.cartas_marcar_tienen();
create trigger marcar_sale after delete on public.carta_coleccion referencing old table as tocadas
  for each statement execute function public.cartas_marcar_tienen();
create function public.cartas_marcar_activo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cartas set cambiado_en = clock_timestamp() where id in (select carta_id from public.carta_coleccion where usuario = new.id);
  return null;
end $$;
create trigger cartas_activo after update of activo on public.usuarios for each row
  when (old.activo is distinct from new.activo) execute function public.cartas_marcar_activo();

-- La marca es interna: no forma parte de la carta.
create or replace function public.cartas_ficha(c public.cartas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (to_jsonb(c) - 'cambiado_en') || jsonb_build_object('tienen',
    (select count(*) from public.carta_coleccion k join public.usuarios u on u.id = k.usuario and u.activo where k.carta_id = c.id))
$$;

-- Con "desde" nulo, todo. Si no, en "cartas" solo van las nuevas o cambiadas desde entonces.
-- "cuantas" es el total de la coleccion: como las altas llegan siempre, si a la app le sobran es que se ha
-- borrado alguna y vuelve a pedirlo todo. La marca va un minuto atras por si habia otra operacion a medias.
create function public.cartas_novedades(desde timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  return jsonb_build_object(
    'marca', now() - interval '1 minute',
    'cuantas', (select count(*) from public.carta_coleccion where usuario = yo),
    'total', (select count(*) from public.cartas),
    'maximo', (select coalesce(max(numero), 0) from public.cartas),
    'rarezas', (select coalesce(jsonb_object_agg(rareza, n), '{}') from (select rareza, count(*) n from public.cartas group by rareza) x),
    'personas', (select count(*) from public.usuarios where activo),
    'reglas', (select to_jsonb(a) - 'id' from public.cartas_ajustes a),
    'castigo', (select jsonb_build_object('hasta', hasta, 'palabra', palabra) from public.carta_castigos where usuario = yo and hasta > now()),
    'cartas', (select coalesce(jsonb_agg(public.cartas_ficha(c) || jsonb_build_object('origen', k.origen, 'de', k.de, 'conseguida_en', k.creado_en)
        order by k.creado_en desc, c.numero desc), '[]')
      from public.carta_coleccion k join public.cartas c on c.id = k.carta_id
      where k.usuario = yo and (desde is null or c.cambiado_en > desde or k.creado_en > desde)),
    'casi', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', k.aciertos,
        'necesarias', c.claves_necesarias, 'palabras', k.palabras, 'fecha', k.creado_en) order by k.creado_en desc, c.id), '[]')
      from public.carta_casi k join public.cartas c on c.id = k.carta_id where k.usuario = yo)
  ) || public.cartas_quedan(yo);
end $$;
revoke execute on function public.cartas_novedades(timestamptz) from public, anon;
grant execute on function public.cartas_novedades(timestamptz) to authenticated;
revoke execute on function public.cartas_marcar(), public.cartas_marcar_tienen(), public.cartas_marcar_activo() from public, anon, authenticated;

-- Las versiones anteriores de la app siguen pidiendolo entero.
create or replace function public.cartas_estado() returns jsonb
language sql stable security definer set search_path = '' as $$ select public.cartas_novedades(null) $$;
