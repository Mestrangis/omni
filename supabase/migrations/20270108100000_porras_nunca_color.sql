-- PORRAS: color de cada una, quien ha apostado (sin decir que), la apuesta "Nunca" y avisos.

alter table public.porras
  add column color text not null default 'azul' constraint porras_color_check
    check (color in ('coral', 'mostaza', 'verde', 'azul', 'rosa', 'turquesa', 'naranja', 'lima')),
  add column resultado_nunca boolean not null default false,
  add column apostadores uuid[] not null default '{}';
alter table public.porra_apuestas add column nunca boolean not null default false;

-- Las que ya habia: un color cualquiera, pero siempre el mismo, y su gente.
update public.porras k set
  color = (array['coral', 'mostaza', 'verde', 'azul', 'rosa', 'turquesa', 'naranja', 'lima'])[1 + abs(hashtext(k.id::text) % 8)],
  apostadores = coalesce((select array_agg(a.usuario_id order by a.creado_en, a.usuario_id) from public.porra_apuestas a where a.porra_id = k.id), '{}');

-- "apostadores" y la cuenta se llevan solos. Lo que aposto cada uno sigue oculto hasta el cierre (RLS de porra_apuestas).
create function public.porra_apuntar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid := case when tg_op = 'DELETE' then old.porra_id else new.porra_id end; l uuid[];
begin
  select coalesce(array_agg(a.usuario_id order by a.creado_en, a.usuario_id), '{}') into l from public.porra_apuestas a where a.porra_id = v;
  update public.porras k set apostadores = l, apuestas = cardinality(l) where k.id = v;
  return null;
end $$;
create trigger apuntar after insert or delete on public.porra_apuestas for each row execute function public.porra_apuntar();

-- NUNCA =====================================================================
-- En las de fecha se puede apostar a que no pasara, y resolver diciendo que no ha pasado.
drop function public.porras_apostar(uuid, numeric, date, integer);
drop function public.porras_resolver(uuid, numeric, date, integer);
drop function public.porra_valor_valido(public.porras, numeric, date, integer);

create function public.porra_valor_valido(k public.porras, numero numeric, fecha date, opcion integer, nunca boolean) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if (k.tipo = 'numero' and (numero is null or abs(numero) >= 1e12))
    or (k.tipo = 'fecha' and (fecha is null) <> coalesce(nunca, false)) -- o una fecha o "nunca", no las dos cosas
    or (k.tipo <> 'fecha' and coalesce(nunca, false))
    or (k.tipo = 'opcion' and (opcion is null or opcion < 0 or opcion >= cardinality(k.opciones))) then
    raise exception 'Esa respuesta no vale para esta porra.';
  end if;
end $$;

create function public.porras_apostar(p uuid, numero numeric default null, fecha date default null, opcion integer default null, nunca boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.porras;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.estado <> 'abierta' or k.cierre <= now() then raise exception 'La porra ya está cerrada.'; end if;
  perform public.porra_valor_valido(k, numero, fecha, opcion, nunca);
  insert into public.porra_apuestas as a (porra_id, usuario_id, numero, fecha, opcion, nunca)
  values (p, auth.uid(), case when k.tipo = 'numero' then numero end, case when k.tipo = 'fecha' then fecha end,
    case when k.tipo = 'opcion' then opcion end, k.tipo = 'fecha' and coalesce(nunca, false))
  on conflict (porra_id, usuario_id) do update
    set numero = excluded.numero, fecha = excluded.fecha, opcion = excluded.opcion, nunca = excluded.nunca, actualizado_en = now();
end $$;

-- Quien puede ver una porra (para avisar).
create function public.porra_gente(p uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(u.id), '{}') from public.usuarios u, public.porras k
  where k.id = p and u.activo and (k.visibilidad = 'grupo' or u.id = k.creador
    or exists (select 1 from public.porra_miembros m where m.porra_id = p and m.usuario_id = u.id))
$$;

create function public.porras_resolver(p uuid, numero numeric default null, fecha date default null, opcion integer default null, nunca boolean default false)
returns uuid[] language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.porras; v_gan uuid[]; v_texto text;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo quien la creó o el admin puede poner el resultado.' using errcode = '42501';
  end if;
  if k.estado <> 'abierta' then raise exception 'Esta porra ya está %.', k.estado; end if;
  perform public.porra_valor_valido(k, numero, fecha, opcion, nunca);
  -- Gana quien acierta la opcion o quien mas se acerca; los empatados ganan todos. En las de fecha, si no ha pasado ganan
  -- solo los de "Nunca"; si ha pasado, "Nunca" pierde siempre (sin distancia no se puede ganar).
  with d as (
    select a.usuario_id, case k.tipo when 'numero' then abs(a.numero - porras_resolver.numero)
      when 'fecha' then case when a.nunca <> coalesce(porras_resolver.nunca, false) then null when a.nunca then 0
        else abs(a.fecha - porras_resolver.fecha)::numeric end
      else case when a.opcion = porras_resolver.opcion then 0 end end as dist
    from public.porra_apuestas a where a.porra_id = p)
  select coalesce(array_agg(usuario_id), '{}') into v_gan from d where dist = (select min(dist) from d);
  update public.porras set estado = 'resuelta', resultado_numero = case when k.tipo = 'numero' then porras_resolver.numero end,
    resultado_fecha = case when k.tipo = 'fecha' then porras_resolver.fecha end,
    resultado_opcion = case when k.tipo = 'opcion' then porras_resolver.opcion end,
    resultado_nunca = k.tipo = 'fecha' and coalesce(porras_resolver.nunca, false),
    ganadores = v_gan, resuelta_en = now(), resuelta_por = auth.uid(), cierre = least(cierre, now())
  where id = p;
  select case cardinality(v_gan) when 0 then 'Ya hay resultado. Esta vez no ha ganado nadie.' when 1 then 'Ya hay resultado. Gana ' || min(u.nombre) || '.'
    else 'Ya hay resultado. Ganan ' || string_agg(u.nombre, ', ' order by u.nombre) || '.' end
    into v_texto from public.usuarios u where u.id = any (v_gan);
  perform public.avisar(public.porra_gente(p), 'porras-resultado', k.pregunta, v_texto, '#/porras/' || p, p);
  return v_gan;
end $$;

-- COLOR Y AVISOS ============================================================
alter table public.avisos drop constraint avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check
  check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago', 'tierlists-nueva', 'porras-nueva', 'porras-resultado'));
alter table public.avisos_apagados drop constraint avisos_apagados_tipo_check;
alter table public.avisos_apagados add constraint avisos_apagados_tipo_check
  check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago', 'tierlists-nueva', 'porras-nueva', 'porras-resultado'));

create or replace function public.porras_crear(d jsonb, miembros uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.porras_crear_datos(d, miembros);
begin
  perform public.porras_poner_datos(v_id, d -> 'opciones_datos');
  if d ->> 'color' is not null then update public.porras set color = d ->> 'color' where id = v_id; end if;
  perform public.avisar(public.porra_gente(v_id), 'porras-nueva', btrim(d ->> 'pregunta'),
    public.cuentas_nombre(auth.uid()) || ' ha abierto esta porra. Haz tu apuesta.', '#/porras/' || v_id, v_id);
  return v_id;
end $$;

create or replace function public.porras_editar(p uuid, d jsonb, borrar_apuestas boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb := public.porras_editar_gente(p, d, borrar_apuestas);
begin
  if r ->> 'estado' = 'guardada' then
    perform public.porras_poner_datos(p, d -> 'opciones_datos');
    if d ->> 'color' is not null then update public.porras set color = d ->> 'color' where id = p; end if;
    delete from public.avisos v where v.origen = p and v.usuario <> all (public.porra_gente(p)); -- a quien se ha quitado
  end if;
  return r;
end $$;

-- Al borrarla se van sus avisos.
create function public.porra_fuera() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.avisos v where v.origen = old.id;
  return null;
end $$;
create trigger fuera after delete on public.porras for each row execute function public.porra_fuera();

revoke execute on function public.porra_apuntar(), public.porra_fuera(), public.porra_gente(uuid),
  public.porra_valor_valido(public.porras, numeric, date, integer, boolean), public.porras_apostar(uuid, numeric, date, integer, boolean),
  public.porras_resolver(uuid, numeric, date, integer, boolean) from public, anon, authenticated;
grant execute on function public.porras_apostar(uuid, numeric, date, integer, boolean),
  public.porras_resolver(uuid, numeric, date, integer, boolean) to authenticated;
