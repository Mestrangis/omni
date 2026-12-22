-- Widgets de Android: cartas favoritas, todos sus datos en una sola peticion y el aviso silencioso para que se pongan al dia.

-- Favoritas ------------------------------------------------------------------------------------------------------------
alter table public.carta_coleccion add column favorita boolean not null default false;
create function public.carta_favorita(c uuid, si boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  update public.carta_coleccion k set favorita = si where k.usuario = yo and k.carta_id = c;
  if not found then raise exception 'Esa carta no está en tu colección.'; end if;
end $$;
CREATE OR REPLACE FUNCTION public.cartas_novedades(desde timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare yo uuid := public.cartas_yo(); cta jsonb := public.cartas_cuenta(yo);
begin
  return jsonb_build_object(
    'marca', now() - interval '1 minute',
    'cuenta', cta,
    -- para las apps sin actualizar
    'cuantas', cta -> 'tengo',
    'total', cta -> 'total',
    'maximo', cta -> 'total',
    'rarezas', (select coalesce(jsonb_object_agg(rareza, n), '{}') from (select rareza, count(*) n from public.cartas group by rareza) x),
    'personas', (select count(*) from public.usuarios where activo),
    'reglas', (select to_jsonb(a) - 'id' from public.cartas_ajustes a),
    'castigo', (select jsonb_build_object('hasta', k.hasta, 'motivo', k.motivo) from public.castigo_de(yo, 'cartas') k where k.usuario is not null),
    'cartas', (select coalesce(jsonb_agg(public.cartas_ficha(c) || jsonb_build_object('origen', k.origen, 'de', k.de, 'conseguida_en', k.creado_en)
        order by k.creado_en desc, c.creado_en desc, c.id desc), '[]')
      from public.carta_coleccion k join public.cartas c on c.id = k.carta_id
      where k.usuario = yo and (desde is null or c.cambiado_en > desde or k.creado_en > desde)),
    'favoritas', (select coalesce(jsonb_agg(k.carta_id order by k.carta_id), '[]') from public.carta_coleccion k where k.usuario = yo and k.favorita),
    'casi', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', k.aciertos,
        'necesarias', c.claves_necesarias, 'palabras', k.palabras, 'fecha', k.creado_en) order by k.creado_en desc, c.id), '[]')
      from public.carta_casi k join public.cartas c on c.id = k.carta_id where k.usuario = yo
        and not exists (select 1 from public.carta_coleccion m where m.usuario = yo and m.carta_id = c.id))
  ) || public.cartas_quedan(yo);
end $function$;

-- Que ensena cada movil con widgets --------------------------------------------------------------------------------------
-- dispositivo: la suscripcion de OneSignal (solo quien tiene las notificaciones activadas recibe el aviso silencioso).
create table public.widgets_dispositivos (
  dispositivo uuid primary key references public.push_dispositivos (id) on delete cascade,
  contadores uuid[] not null default '{}' check (cardinality(contadores) <= 60),
  cartas boolean not null default false,
  avisar_en timestamptz,                          -- hay algo nuevo que contarle; null: esta al dia
  avisado_en timestamptz not null default '-infinity'
);
alter table public.widgets_dispositivos enable row level security;
revoke all on public.widgets_dispositivos from anon, authenticated;
grant all on public.widgets_dispositivos to service_role;

-- Todo lo que pintan los widgets de quien pregunta. ids: los contadores que tiene puestos (tambien archivados); si alguno
-- no vuelve es que ya no existe o ya no lo ve. De paso queda apuntado que ensena ese movil.
create function public.widgets_datos(ids uuid[] default '{}', con_cartas boolean default false, dispositivo uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare yo uuid := auth.uid(); k uuid[]; comp jsonb;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  ids := coalesce(ids, '{}');
  if dispositivo is not null then
    if ids = '{}' and not con_cartas then
      delete from public.widgets_dispositivos w where w.dispositivo = dispositivo
        and exists (select 1 from public.push_dispositivos d where d.id = dispositivo and d.usuario = yo);
    else
      insert into public.widgets_dispositivos as w (dispositivo, contadores, cartas)
        select d.id, ids[1:60], con_cartas from public.push_dispositivos d where d.id = dispositivo and d.usuario = yo and d.plataforma = 'android'
        on conflict on constraint widgets_dispositivos_pkey do update set contadores = excluded.contadores, cartas = excluded.cartas
          where w.contadores is distinct from excluded.contadores or w.cartas is distinct from excluded.cartas;
    end if;
  end if;
  k := array(select x.id from public.contadores x where (not x.archivado or x.id = any (ids)) and public.contador_ve(x.id));
  comp := public.competiciones_estado(k);
  return jsonb_build_object(
    'yo', yo, 'hora', now(),
    'personas', (select coalesce(jsonb_object_agg(u.id, jsonb_build_object('nombre', u.nombre, 'foto', u.foto_url, 'color', u.color)), '{}') from public.usuarios u),
    'orden', (select to_jsonb(o.orden) from public.contadores_orden o where o.usuario = yo),
    'contadores', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(
        'suma', case x.tipo when 'contador' then public.contador_suma(x.id)
          when 'competicion' then exists (select 1 from public.contador_participantes p where p.contador_id = x.id and p.usuario_id = yo) else false end,
        'actual', comp -> x.id::text -> 'actual', 'participantes', comp -> x.id::text -> 'participantes') order by x.creado_en desc), '[]')
      from public.contadores x where x.id = any (k)),
    'enlaces', public.enlaces_mios(),
    'cartas', case when con_cartas then (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'rareza', c.rareza, 'foto_url', c.foto_url,
        'descripcion', c.descripcion, 'estadisticas', c.estadisticas, 'numero', public.cartas_numero(c), 'lugar', c.lugar, 'fecha', c.fecha, 'comunitaria', c.comunitaria,
        'creador', c.creador, 'descubierta_por', c.descubierta_por, 'cambiado_en', c.cambiado_en,
        'origen', m.origen, 'de', m.de, 'conseguida_en', m.creado_en, 'favorita', m.favorita) order by m.creado_en desc, c.id), '[]')
      from public.carta_coleccion m join public.cartas c on c.id = m.carta_id where m.usuario = yo) end);
end $$;

-- Aviso silencioso ---------------------------------------------------------------------------------------------------------
create function public.widgets_avisar(ids uuid[], personas uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.widgets_dispositivos w set avisar_en = now()
    where w.avisar_en is null and (w.contadores && ids or (w.cartas and personas <> '{}'
      and exists (select 1 from public.push_dispositivos d where d.id = w.dispositivo and d.usuario = any (personas))));
  get diagnostics n = row_count;
  if n > 0 then perform public.push_llamar(); end if;
exception when others then raise warning 'widgets: %', sqlerrm; -- que un widget no estropee nunca una suma
end $$;
create function public.widgets_por_entradas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.widgets_avisar(array(select distinct f.contador_id from filas f)); return null; end $$;
create function public.widgets_por_contadores() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.widgets_avisar(array(select f.id from filas f)); return null; end $$;
create function public.widgets_por_cartas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.widgets_avisar('{}', array(select distinct f.usuario from filas f)); return null; end $$;
create trigger widgets_suma after insert on public.contador_entradas referencing new table as filas for each statement execute function public.widgets_por_entradas();
create trigger widgets_cambia after update on public.contador_entradas referencing new table as filas for each statement execute function public.widgets_por_entradas();
create trigger widgets_quita after delete on public.contador_entradas referencing old table as filas for each statement execute function public.widgets_por_entradas();
create trigger widgets_entra after insert on public.contador_participantes referencing new table as filas for each statement execute function public.widgets_por_entradas();
create trigger widgets_sale after delete on public.contador_participantes referencing old table as filas for each statement execute function public.widgets_por_entradas();
create trigger widgets_contador after update on public.contadores referencing new table as filas for each statement execute function public.widgets_por_contadores();
create trigger widgets_borrado after delete on public.contadores referencing old table as filas for each statement execute function public.widgets_por_contadores();
create trigger widgets_carta after insert on public.carta_coleccion referencing new table as filas for each statement execute function public.widgets_por_cartas();
create trigger widgets_carta_fuera after delete on public.carta_coleccion referencing old table as filas for each statement execute function public.widgets_por_cartas();

-- La funcion que envia: los moviles a los que les toca. Como mucho, uno cada 10 segundos por movil.
create function public.widgets_tomar() returns jsonb
language sql security definer set search_path = '' as $$
  with t as (update public.widgets_dispositivos w set avisar_en = null, avisado_en = now()
    where w.avisar_en is not null and w.avisado_en < now() - interval '10 seconds' returning w.dispositivo)
  select jsonb_build_object('dispositivos', coalesce((select jsonb_agg(t.dispositivo) from t), '[]'),
    'esperan', (select count(*) from public.widgets_dispositivos w where w.avisar_en is not null and w.avisado_en >= now() - interval '10 seconds'))
$$;

revoke execute on function public.carta_favorita(uuid, boolean), public.widgets_datos(uuid[], boolean, uuid), public.widgets_avisar(uuid[], uuid[]), public.widgets_por_entradas(),
  public.widgets_por_contadores(), public.widgets_por_cartas(), public.widgets_tomar() from public, anon, authenticated;
grant execute on function public.carta_favorita(uuid, boolean), public.widgets_datos(uuid[], boolean, uuid) to authenticated;
grant execute on function public.widgets_tomar() to service_role;
