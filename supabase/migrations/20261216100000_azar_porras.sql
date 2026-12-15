-- Herramientas Azar y Porras.

-- AZAR ====================================================================
-- Listas de opciones. Las opciones van en un jsonb: [{ "texto", "imagen_url"?, "color"? }].
create function public.azar_opciones_validas(o jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(o) = 'array' and jsonb_array_length(o) <= 60 and not exists (
    select 1 from jsonb_array_elements(o) e
    where jsonb_typeof(e) <> 'object'
      or char_length(btrim(coalesce(e ->> 'texto', ''))) not between 1 and 60
      or coalesce(e ->> 'imagen_url', 'https://res.cloudinary.com/x') !~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'
      or coalesce(e ->> 'color', '#000000') !~ '^#[0-9A-Fa-f]{6}$')
$$;

create table public.azar_listas (
  id uuid primary key default gen_random_uuid(),
  creador uuid default auth.uid() references public.usuarios (id) on delete set null,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 60),
  visibilidad text not null default 'privado' check (visibilidad in ('privado', 'grupo')),
  opciones jsonb not null default '[]' check (public.azar_opciones_validas(opciones)),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index on public.azar_listas (creador);

-- Lo que alguien decide publicar en la actividad del grupo (ruleta, quien paga, equipos).
create table public.azar_resultados (
  id uuid primary key default gen_random_uuid(),
  autor uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  tipo text not null check (tipo in ('ruleta', 'paga', 'va', 'equipos')),
  texto text not null check (char_length(btrim(texto)) between 1 and 400),
  creado_en timestamptz not null default now()
);
create index on public.azar_resultados (creado_en desc);

create function public.azar_listas_antes() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.nombre := btrim(new.nombre);
  new.actualizado_en := now();
  return new;
end $$;
create trigger azar_listas_antes before insert or update on public.azar_listas
  for each row execute function public.azar_listas_antes();

-- Al irse alguien, sus listas privadas se van; las del grupo se quedan.
create function public.azar_usuario_se_va() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.azar_listas where creador = old.id and visibilidad = 'privado';
  return old;
end $$;
create trigger azar_usuario_se_va before delete on public.usuarios
  for each row execute function public.azar_usuario_se_va();

alter table public.azar_listas enable row level security;
alter table public.azar_resultados enable row level security;
create policy "ver listas" on public.azar_listas for select to authenticated
  using ((visibilidad = 'grupo' and (select public.es_miembro())) or creador = (select auth.uid()));
create policy "crear listas" on public.azar_listas for insert to authenticated
  with check (creador = (select auth.uid()) and (select public.es_miembro()));
create policy "editar listas" on public.azar_listas for update to authenticated
  using ((creador = (select auth.uid()) and (select public.es_miembro())) or (visibilidad = 'grupo' and (select public.es_admin())))
  with check ((creador = (select auth.uid()) and (select public.es_miembro())) or (visibilidad = 'grupo' and (select public.es_admin())));
create policy "borrar listas" on public.azar_listas for delete to authenticated
  using ((creador = (select auth.uid()) and (select public.es_miembro())) or (visibilidad = 'grupo' and (select public.es_admin())));
create policy "ver resultados" on public.azar_resultados for select to authenticated
  using ((select public.es_miembro()));
create policy "publicar resultados" on public.azar_resultados for insert to authenticated
  with check (autor = (select auth.uid()) and (select public.es_miembro()));
create policy "quitar resultados" on public.azar_resultados for delete to authenticated
  using (autor = (select auth.uid()) or (select public.es_admin()));

revoke all on public.azar_listas, public.azar_resultados from anon, authenticated;
grant select, delete on public.azar_listas, public.azar_resultados to authenticated;
grant insert (id, nombre, visibilidad, opciones) on public.azar_listas to authenticated;
grant update (nombre, visibilidad, opciones) on public.azar_listas to authenticated;
grant insert (tipo, texto) on public.azar_resultados to authenticated;
grant all on public.azar_listas, public.azar_resultados to service_role;

-- PORRAS ==================================================================
-- Estados guardados: abierta, resuelta, cancelada. "Cerrada" es una abierta cuyo cierre ya ha pasado.
-- Respuestas: numero (numeric), fecha (date) u opcion (indice en "opciones", desde 0).
create table public.porras (
  id uuid primary key default gen_random_uuid(),
  creador uuid references public.usuarios (id) on delete set null,
  pregunta text not null check (char_length(btrim(pregunta)) between 3 and 140),
  descripcion text not null default '' check (char_length(descripcion) <= 500),
  imagen_url text check (imagen_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  tipo text not null check (tipo in ('numero', 'fecha', 'opcion')),
  opciones text[] not null default '{}',
  cierre timestamptz not null,
  visibilidad text not null default 'grupo' check (visibilidad in ('grupo', 'personas')),
  estado text not null default 'abierta' check (estado in ('abierta', 'resuelta', 'cancelada')),
  resultado_numero numeric,
  resultado_fecha date,
  resultado_opcion integer,
  ganadores uuid[] not null default '{}',
  apuestas integer not null default 0,
  resuelta_en timestamptz,
  resuelta_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  check (case when tipo = 'opcion' then cardinality(opciones) between 2 and 12 else cardinality(opciones) = 0 end)
);
create index on public.porras (creado_en desc);

create table public.porra_miembros (
  porra_id uuid not null references public.porras (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  primary key (porra_id, usuario_id)
);
create index on public.porra_miembros (usuario_id);

create table public.porra_apuestas (
  porra_id uuid not null references public.porras (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  numero numeric,
  fecha date,
  opcion integer,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  primary key (porra_id, usuario_id)
);
create index on public.porra_apuestas (usuario_id);

create function public.porra_ve(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and exists (
    select 1 from public.porras k where k.id = p and (k.visibilidad = 'grupo' or k.creador = auth.uid() or public.es_admin()
      or exists (select 1 from public.porra_miembros m where m.porra_id = p and m.usuario_id = auth.uid())))
$$;
-- Las apuestas de los demas solo se ven cuando ya no se puede apostar.
create function public.porra_destapada(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.porras k where k.id = p and (k.estado <> 'abierta' or k.cierre <= now()))
$$;

alter table public.porras enable row level security;
alter table public.porra_miembros enable row level security;
alter table public.porra_apuestas enable row level security;
create policy "ver porras" on public.porras for select to authenticated using (public.porra_ve(id));
create policy "ver miembros" on public.porra_miembros for select to authenticated using (public.porra_ve(porra_id));
create policy "ver apuestas" on public.porra_apuestas for select to authenticated
  using (public.porra_ve(porra_id) and (usuario_id = (select auth.uid()) or public.porra_destapada(porra_id)));

-- Todo se escribe con las funciones de abajo.
revoke all on public.porras, public.porra_miembros, public.porra_apuestas from anon, authenticated;
grant select on public.porras, public.porra_miembros, public.porra_apuestas to authenticated;
grant all on public.porras, public.porra_miembros, public.porra_apuestas to service_role;

create function public.porras_crear(d jsonb, miembros uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid();
  v_tipo text := d ->> 'tipo';
  v_ops text[] := '{}';
  v_id uuid := coalesce((d ->> 'id')::uuid, gen_random_uuid());
  v_cierre timestamptz := (d ->> 'cierre')::timestamptz;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if v_tipo is null or v_tipo not in ('numero', 'fecha', 'opcion') then raise exception 'Elige el tipo de respuesta.'; end if;
  if char_length(btrim(coalesce(d ->> 'pregunta', ''))) < 3 then raise exception 'Escribe la pregunta.'; end if;
  if v_cierre is null or v_cierre < now() + interval '1 minute' then raise exception 'La fecha límite tiene que ser futura.'; end if;
  if v_tipo = 'opcion' then
    select coalesce(array_agg(t order by n), '{}') into v_ops from (
      select btrim(x) as t, min(n) as n from jsonb_array_elements_text(coalesce(d -> 'opciones', '[]')) with ordinality as o(x, n)
      where btrim(x) <> '' group by btrim(x)) s;
    if cardinality(v_ops) not between 2 and 12 then raise exception 'Pon entre 2 y 12 opciones distintas.'; end if;
    if exists (select 1 from unnest(v_ops) t where char_length(t) > 60) then raise exception 'Cada opción, 60 letras como mucho.'; end if;
  end if;
  insert into public.porras (id, creador, pregunta, descripcion, imagen_url, tipo, opciones, cierre, visibilidad)
  values (v_id, yo, btrim(d ->> 'pregunta'), btrim(coalesce(d ->> 'descripcion', '')), nullif(d ->> 'imagen_url', ''),
    v_tipo, v_ops, v_cierre, coalesce(d ->> 'visibilidad', 'grupo'));
  if coalesce(d ->> 'visibilidad', 'grupo') = 'personas' then
    insert into public.porra_miembros (porra_id, usuario_id)
      select v_id, u.id from public.usuarios u where u.id = any (miembros) and u.activo and u.id <> yo;
    if not found then raise exception 'Elige al menos a una persona.'; end if;
  end if;
  return v_id;
end $$;

-- Comprueba que el valor encaja con el tipo de la porra.
create function public.porra_valor_valido(k public.porras, numero numeric, fecha date, opcion integer) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if (k.tipo = 'numero' and (numero is null or abs(numero) >= 1e12))
    or (k.tipo = 'fecha' and fecha is null)
    or (k.tipo = 'opcion' and (opcion is null or opcion < 0 or opcion >= cardinality(k.opciones))) then
    raise exception 'Esa respuesta no vale para esta porra.';
  end if;
end $$;

create function public.porras_apostar(p uuid, numero numeric default null, fecha date default null, opcion integer default null)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.porras;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.estado <> 'abierta' or k.cierre <= now() then raise exception 'La porra ya está cerrada.'; end if;
  perform public.porra_valor_valido(k, numero, fecha, opcion);
  insert into public.porra_apuestas as a (porra_id, usuario_id, numero, fecha, opcion)
  values (p, auth.uid(),
    case when k.tipo = 'numero' then numero end, case when k.tipo = 'fecha' then fecha end, case when k.tipo = 'opcion' then opcion end)
  on conflict (porra_id, usuario_id) do update
    set numero = excluded.numero, fecha = excluded.fecha, opcion = excluded.opcion, actualizado_en = now();
  update public.porras set apuestas = (select count(*) from public.porra_apuestas where porra_id = p) where id = p;
end $$;

create function public.porras_resolver(p uuid, numero numeric default null, fecha date default null, opcion integer default null)
returns uuid[] language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.porras; v_gan uuid[];
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo quien la creó o el admin puede poner el resultado.' using errcode = '42501';
  end if;
  if k.estado <> 'abierta' then raise exception 'Esta porra ya está %.', k.estado; end if;
  perform public.porra_valor_valido(k, numero, fecha, opcion);
  -- Gana quien acierta la opcion o quien mas se acerca; los empatados ganan todos.
  with d as (
    select a.usuario_id, case k.tipo when 'numero' then abs(a.numero - porras_resolver.numero)
      when 'fecha' then abs(a.fecha - porras_resolver.fecha)::numeric
      else case when a.opcion = porras_resolver.opcion then 0 end end as dist
    from public.porra_apuestas a where a.porra_id = p)
  select coalesce(array_agg(usuario_id), '{}') into v_gan from d where dist = (select min(dist) from d);
  update public.porras set estado = 'resuelta', resultado_numero = case when k.tipo = 'numero' then porras_resolver.numero end,
    resultado_fecha = case when k.tipo = 'fecha' then porras_resolver.fecha end,
    resultado_opcion = case when k.tipo = 'opcion' then porras_resolver.opcion end,
    ganadores = v_gan, resuelta_en = now(), resuelta_por = auth.uid(), cierre = least(cierre, now())
  where id = p;
  return v_gan;
end $$;

create function public.porras_cancelar(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.porras;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo quien la creó o el admin puede cancelarla.' using errcode = '42501';
  end if;
  if k.estado <> 'abierta' then raise exception 'Esta porra ya está %.', k.estado; end if;
  update public.porras set estado = 'cancelada', cierre = least(cierre, now()), resuelta_en = now(), resuelta_por = auth.uid() where id = p;
end $$;

-- Clasificacion de todas las porras resueltas (solo cuentas, sin detalles de las que no ves).
create function public.porras_clasificacion() returns table (usuario uuid, victorias integer, jugadas integer)
language sql stable security definer set search_path = '' as $$
  select a.usuario_id, count(*) filter (where a.usuario_id = any (k.ganadores))::integer, count(*)::integer
  from public.porra_apuestas a join public.porras k on k.id = a.porra_id
  where k.estado = 'resuelta' and public.es_miembro()
  group by a.usuario_id
  order by 2 desc, 3 asc
$$;

-- Actividad del grupo: respeta la visibilidad porque se evalua con la RLS de quien consulta.
create view public.porras_actividad with (security_invoker = true) as
  select k.id::text as id, 'creada' as tipo, k.creador as autor, k.creado_en as fecha, k.id as porra_id, k.pregunta, k.ganadores
  from public.porras k
  union all
  select k.id::text || ':r', 'resuelta', k.resuelta_por, k.resuelta_en, k.id, k.pregunta, k.ganadores
  from public.porras k where k.estado = 'resuelta';
revoke all on public.porras_actividad from anon, authenticated;
grant select on public.porras_actividad to authenticated;

revoke execute on function public.azar_opciones_validas(jsonb), public.azar_listas_antes(), public.azar_usuario_se_va(),
  public.porra_ve(uuid), public.porra_destapada(uuid), public.porras_crear(jsonb, uuid[]),
  public.porra_valor_valido(public.porras, numeric, date, integer), public.porras_apostar(uuid, numeric, date, integer),
  public.porras_resolver(uuid, numeric, date, integer), public.porras_cancelar(uuid), public.porras_clasificacion()
  from public, anon, authenticated;
grant execute on function public.azar_opciones_validas(jsonb), public.porra_ve(uuid), public.porra_destapada(uuid),
  public.porras_crear(jsonb, uuid[]), public.porras_apostar(uuid, numeric, date, integer),
  public.porras_resolver(uuid, numeric, date, integer), public.porras_cancelar(uuid), public.porras_clasificacion()
  to authenticated;

alter publication supabase_realtime add table public.azar_listas, public.azar_resultados, public.porras, public.porra_apuestas;
