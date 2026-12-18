-- TIER LISTS ===============================================================
-- Una plantilla (elementos y tiers) y la version que hace cada persona. La tier del grupo se calcula al pedirla.
-- Una plantilla para "personas" solo la ven ellas y quien la creo: ni el admin, si no esta.
create table public.tier_plantillas (
  id uuid primary key default gen_random_uuid(),
  creador uuid references public.usuarios (id) on delete set null,
  titulo text not null check (char_length(btrim(titulo)) between 2 and 80),
  descripcion text check (char_length(descripcion) <= 500),
  visibilidad text not null default 'grupo' check (visibilidad in ('grupo', 'personas')),
  abierta boolean not null default false, -- los demas pueden anadir elementos
  creado_en timestamptz not null default now(),
  cambiado_en timestamptz not null default now() -- se toca con cada cambio de dentro: es lo que se escucha en directo
);
create table public.tier_miembros (
  plantilla_id uuid not null references public.tier_plantillas (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  primary key (plantilla_id, usuario_id)
);
create table public.tier_niveles (
  id uuid primary key default gen_random_uuid(),
  plantilla_id uuid not null references public.tier_plantillas (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 20),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  orden integer not null, -- 0 es la mas alta
  unique (id, plantilla_id)
);
create index on public.tier_niveles (plantilla_id, orden);
create table public.tier_elementos (
  id uuid primary key default gen_random_uuid(),
  plantilla_id uuid not null references public.tier_plantillas (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 40),
  foto_url text check (foto_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  usuario_id uuid references public.usuarios (id) on delete set null, -- si es alguien de la app: su foto y su nombre de ahora
  autor uuid references public.usuarios (id) on delete set null,
  orden integer not null,
  creado_en timestamptz not null default now(),
  unique (id, plantilla_id),
  unique (plantilla_id, usuario_id)
);
create index on public.tier_elementos (plantilla_id, orden);
-- Lo que no esta aqui, esta sin colocar. Al borrar un elemento o una tier se van sus filas y la version sigue entera.
create table public.tier_votos (
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  plantilla_id uuid not null,
  elemento_id uuid not null,
  nivel_id uuid not null,
  orden integer not null,
  primary key (usuario_id, elemento_id),
  foreign key (elemento_id, plantilla_id) references public.tier_elementos (id, plantilla_id) on delete cascade,
  foreign key (nivel_id, plantilla_id) references public.tier_niveles (id, plantilla_id) on delete cascade
);
create index on public.tier_votos (plantilla_id);
create index on public.tier_votos (elemento_id);
create index on public.tier_votos (nivel_id);
create table public.tier_comentarios (
  id uuid primary key default gen_random_uuid(),
  plantilla_id uuid not null references public.tier_plantillas (id) on delete cascade,
  autor uuid references public.usuarios (id) on delete set null,
  texto text not null check (char_length(btrim(texto)) between 1 and 1000),
  creado_en timestamptz not null default now()
);
create index on public.tier_comentarios (plantilla_id, creado_en);

-- A partir de que desviacion tipica entre los votos un elemento es polemico (panel de admin).
alter table public.ajustes add column tier_polemico numeric(3, 1) not null default 1.2 check (tier_polemico between 0.1 and 9);
grant update (tier_polemico) on public.ajustes to authenticated;

create function public.tier_puede(p uuid, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tier_plantillas t join public.usuarios x on x.id = u and x.activo
    where t.id = p and (t.visibilidad = 'grupo' or t.creador = u
      or exists (select 1 from public.tier_miembros m where m.plantilla_id = p and m.usuario_id = u)))
$$;
create function public.tier_ve(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public.tier_puede(p, auth.uid()) $$;
create function public.tier_gestiona(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.tier_ve(p) and (public.es_admin() or exists (select 1 from public.tier_plantillas t where t.id = p and t.creador = auth.uid()))
$$;

-- Todo se lee y se escribe con funciones. La tabla de plantillas se puede leer para poder escucharla en directo.
alter table public.tier_plantillas enable row level security;
alter table public.tier_miembros enable row level security;
alter table public.tier_niveles enable row level security;
alter table public.tier_elementos enable row level security;
alter table public.tier_votos enable row level security;
alter table public.tier_comentarios enable row level security;
create policy "ver plantillas" on public.tier_plantillas for select to authenticated using (public.tier_ve(id));
revoke all on public.tier_plantillas, public.tier_miembros, public.tier_niveles, public.tier_elementos, public.tier_votos, public.tier_comentarios from anon, authenticated;
grant select on public.tier_plantillas to authenticated;
grant all on public.tier_plantillas, public.tier_miembros, public.tier_niveles, public.tier_elementos, public.tier_votos, public.tier_comentarios to service_role;

-- La tier del grupo. La tier mas baja vale 1 y cada una por encima, 1 mas. Cuenta a quien ha colocado el elemento y aun ve la plantilla.
-- puntos: la media redondeada (,5 hacia arriba), que dice en que tier cae. Desviacion tipica de todos los votos (poblacional).
create function public.tier_grupo(p uuid)
returns table (elemento uuid, votos integer, media numeric, puntos integer, nivel uuid, desviacion numeric, polemico boolean)
language sql stable security definer set search_path = '' as $$
  with n as (select id, row_number() over (order by orden desc, id desc)::integer as vale from public.tier_niveles where plantilla_id = p),
  m as (select v.elemento_id as e, count(*)::integer as c, avg(n.vale) as a, stddev_pop(n.vale) as d
    from public.tier_votos v join n on n.id = v.nivel_id
    where v.plantilla_id = p and public.tier_puede(p, v.usuario_id) group by v.elemento_id)
  select m.e, m.c, round(m.a, 4), round(m.a)::integer, n.id, round(m.d, 4),
    round(m.d, 4) >= (select tier_polemico from public.ajustes where id = 1)
  from m join n on n.vale = round(m.a) where public.tier_ve(p)
$$;

create function public.tier_resumen() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) - 'cambiado_en' || jsonb_build_object(
      'elementos', (select count(*) from public.tier_elementos where plantilla_id = t.id),
      'versiones', (select count(distinct v.usuario_id) from public.tier_votos v where v.plantilla_id = t.id and public.tier_puede(t.id, v.usuario_id)),
      'mios', (select count(*) from public.tier_votos v where v.plantilla_id = t.id and v.usuario_id = auth.uid()),
      'muestra', (select coalesce(jsonb_agg(jsonb_build_object('nombre', e.nombre, 'foto_url', e.foto_url, 'usuario', e.usuario_id) order by e.orden, e.creado_en, e.id), '[]')
        from (select * from public.tier_elementos where plantilla_id = t.id order by orden, creado_en, id limit 4) e)) order by t.creado_en desc), '[]')
  from public.tier_plantillas t where public.tier_ve(t.id)
$$;

create function public.tier_detalle(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.tier_ve(p) then (select to_jsonb(t) - 'cambiado_en' from public.tier_plantillas t where t.id = p) || jsonb_build_object(
    'miembros', (select coalesce(jsonb_agg(usuario_id order by usuario_id), '[]') from public.tier_miembros where plantilla_id = p),
    'niveles', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'color', color) order by orden, id), '[]') from public.tier_niveles where plantilla_id = p),
    'elementos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'foto_url', foto_url, 'usuario', usuario_id, 'autor', autor) order by orden, creado_en, id), '[]')
      from public.tier_elementos where plantilla_id = p),
    'votos', (select coalesce(jsonb_agg(jsonb_build_object('u', usuario_id, 'e', elemento_id, 'n', nivel_id) order by usuario_id, orden, elemento_id), '[]')
      from public.tier_votos where plantilla_id = p and public.tier_puede(p, usuario_id)),
    'grupo', (select coalesce(jsonb_agg(to_jsonb(g) order by g.media desc, g.votos desc, g.elemento), '[]') from public.tier_grupo(p) g),
    'comentarios', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'autor', autor, 'texto', texto, 'creado_en', creado_en) order by creado_en, id), '[]')
      from public.tier_comentarios where plantilla_id = p)) end
$$;

-- Interna. Anade o cambia elementos: [{ id?, nombre, foto_url, usuario }]. Con id que ya no existe, no hace nada.
create function public.tier_poner_elementos(p uuid, l jsonb, ordenar boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare x jsonb; k integer; n integer; v_nombre text; u uuid;
begin
  if jsonb_typeof(coalesce(l, '[]')) <> 'array' then raise exception 'Los elementos no son válidos.'; end if;
  select coalesce(max(orden), -1) into n from public.tier_elementos where plantilla_id = p;
  for x, k in select a.value, a.ordinality::integer - 1 from jsonb_array_elements(coalesce(l, '[]')) with ordinality a loop
    v_nombre := btrim(coalesce(x ->> 'nombre', ''));
    u := (x ->> 'usuario')::uuid;
    if char_length(v_nombre) not between 1 and 40 then raise exception 'Cada elemento necesita un nombre de 40 letras como mucho.'; end if;
    if x ->> 'id' is not null then
      update public.tier_elementos set nombre = v_nombre, foto_url = nullif(x ->> 'foto_url', ''), orden = case when ordenar then k else orden end
        where id = (x ->> 'id')::uuid and plantilla_id = p;
    else
      insert into public.tier_elementos (plantilla_id, nombre, foto_url, usuario_id, autor, orden)
        values (p, v_nombre, case when u is null then nullif(x ->> 'foto_url', '') end,
          (select id from public.usuarios where id = u), auth.uid(), case when ordenar then k else n + 1 + k end)
        on conflict (plantilla_id, usuario_id) do nothing;
    end if;
  end loop;
  if (select count(*) from public.tier_elementos where plantilla_id = p) > 200 then raise exception 'Como mucho, 200 elementos.'; end if;
end $$;

-- Crea una plantilla (sin id) o la cambia.
-- d: { id, titulo, descripcion, abierta, visibilidad, miembros: [uuid], niveles: [{ id?, nombre, color }] de arriba abajo, elementos, quitar: [uuid] }.
-- Los elementos que no vengan no se borran (puede haberlos anadido otra persona mientras tanto): solo los de "quitar".
create function public.tier_guardar(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid(); p uuid := (d ->> 'id')::uuid; v_titulo text := btrim(coalesce(d ->> 'titulo', ''));
  v_vis text := coalesce(d ->> 'visibilidad', 'grupo'); v_abierta boolean := coalesce((d ->> 'abierta')::boolean, false);
  v_desc text := nullif(btrim(coalesce(d ->> 'descripcion', '')), '');
  antes uuid[] := '{}'; ahora uuid[]; quedan uuid[] := '{}'; x jsonb; k integer; v_id uuid; v_creador uuid := yo;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if char_length(v_titulo) not between 2 and 80 then raise exception 'Ponle un título.'; end if;
  if char_length(v_desc) > 500 then raise exception 'La descripción es demasiado larga.'; end if;
  if v_vis not in ('grupo', 'personas') then raise exception 'La visibilidad no es válida.'; end if;
  if coalesce(jsonb_typeof(d -> 'niveles'), '') <> 'array' or jsonb_array_length(d -> 'niveles') not between 2 and 12 then raise exception 'Tiene que haber entre 2 y 12 tiers.'; end if;
  if p is null then
    insert into public.tier_plantillas (creador, titulo, descripcion, visibilidad, abierta) values (yo, v_titulo, v_desc, v_vis, v_abierta) returning id into p;
  else
    select creador into v_creador from public.tier_plantillas where id = p for update;
    if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
    if not public.tier_gestiona(p) then raise exception 'Solo quien la creó o el admin puede cambiarla.' using errcode = '42501'; end if;
    select coalesce(array_agg(id), '{}') into antes from public.usuarios where public.tier_puede(p, id);
    update public.tier_plantillas set titulo = v_titulo, descripcion = v_desc, visibilidad = v_vis, abierta = v_abierta, cambiado_en = now() where id = p;
    delete from public.tier_miembros where plantilla_id = p;
  end if;
  if v_vis = 'personas' then
    insert into public.tier_miembros (plantilla_id, usuario_id) select p, u.id from public.usuarios u
      where u.id in (select m::uuid from jsonb_array_elements_text(coalesce(d -> 'miembros', '[]')) m) and u.id is distinct from v_creador;
    if not exists (select 1 from public.tier_miembros where plantilla_id = p) then raise exception 'Elige al menos a otra persona.'; end if;
  end if;

  for x, k in select a.value, a.ordinality::integer - 1 from jsonb_array_elements(d -> 'niveles') with ordinality a loop
    if char_length(btrim(coalesce(x ->> 'nombre', ''))) not between 1 and 20 then raise exception 'Cada tier necesita un nombre de 20 letras como mucho.'; end if;
    v_id := null;
    if x ->> 'id' is not null then
      update public.tier_niveles set nombre = btrim(x ->> 'nombre'), color = x ->> 'color', orden = k
        where id = (x ->> 'id')::uuid and plantilla_id = p returning id into v_id;
    end if;
    if v_id is null then
      insert into public.tier_niveles (plantilla_id, nombre, color, orden) values (p, btrim(x ->> 'nombre'), x ->> 'color', k) returning id into v_id;
    end if;
    quedan := quedan || v_id;
  end loop;
  delete from public.tier_niveles where plantilla_id = p and id <> all (quedan); -- sus elementos pasan a "sin colocar"

  delete from public.tier_elementos where plantilla_id = p and id in (select q::uuid from jsonb_array_elements_text(coalesce(d -> 'quitar', '[]')) q);
  perform public.tier_poner_elementos(p, d -> 'elementos', true);
  if (select count(*) from public.tier_elementos where plantilla_id = p) < 2 then raise exception 'Pon al menos dos elementos.'; end if;

  select coalesce(array_agg(id), '{}') into ahora from public.usuarios where public.tier_puede(p, id);
  delete from public.avisos where origen = p and usuario <> all (ahora);
  perform public.avisar(array(select u from unnest(ahora) u where u <> all (antes)), 'tierlists-nueva', v_titulo,
    case when d ->> 'id' is null then public.cuentas_nombre(yo) || ' ha creado esta tier list. Haz tu versión.' else 'Ya puedes ver esta tier list y hacer tu versión.' end,
    '#/tierlists/' || p, p);
  return p;
end $$;

create function public.tier_borrar(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.tier_gestiona(p) then raise exception 'Solo quien la creó o el admin puede borrarla.' using errcode = '42501'; end if;
  delete from public.tier_plantillas where id = p;
  delete from public.avisos where origen = p;
end $$;

create function public.tier_anadir(p uuid, elementos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.tier_plantillas where id = p for update;
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if not public.tier_gestiona(p) and not (select t.abierta from public.tier_plantillas t where t.id = p) then
    raise exception 'Solo quien la creó puede añadir elementos.' using errcode = '42501';
  end if;
  perform public.tier_poner_elementos(p, (select jsonb_agg(x - 'id') from jsonb_array_elements(elementos) x), false);
  update public.tier_plantillas set cambiado_en = now() where id = p;
end $$;

-- Quitar un elemento suelto: quien gestiona la plantilla o quien lo anadio.
create function public.tier_elemento_borrar(e uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.tier_elementos;
begin
  select * into k from public.tier_elementos where id = e;
  if not found or not public.tier_ve(k.plantilla_id) then return; end if;
  perform 1 from public.tier_plantillas where id = k.plantilla_id for update;
  if k.autor is distinct from auth.uid() and not public.tier_gestiona(k.plantilla_id) then raise exception 'Solo quien lo añadió puede quitarlo.' using errcode = '42501'; end if;
  if (select count(*) from public.tier_elementos where plantilla_id = k.plantilla_id) <= 2 then raise exception 'Tiene que haber al menos dos elementos.'; end if;
  delete from public.tier_elementos where id = e;
  update public.tier_plantillas set cambiado_en = now() where id = k.plantilla_id;
end $$;

-- Guarda mi version entera. v: { <tier>: [<elemento>, ...] } en orden. Lo que ya no exista se ignora.
-- Devuelve false si la plantilla ya no esta a mi alcance.
create function public.tier_version_guardar(p uuid, v jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.tier_ve(p) then return false; end if;
  update public.tier_plantillas set cambiado_en = now() where id = p; -- de paso, en fila si llegan dos a la vez
  delete from public.tier_votos where plantilla_id = p and usuario_id = auth.uid();
  insert into public.tier_votos (usuario_id, plantilla_id, elemento_id, nivel_id, orden)
    select auth.uid(), p, e.id, n.id, a.ordinality from jsonb_each(v) t
      join public.tier_niveles n on n.plantilla_id = p and n.id::text = t.key
      cross join lateral jsonb_array_elements_text(t.value) with ordinality a
      join public.tier_elementos e on e.plantilla_id = p and e.id::text = a.value
    on conflict do nothing;
  return true;
end $$;

create function public.tier_comentar(p uuid, texto text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if char_length(btrim(coalesce(texto, ''))) not between 1 and 1000 then raise exception 'Escribe un comentario de 1000 letras como mucho.'; end if;
  insert into public.tier_comentarios (plantilla_id, autor, texto) values (p, auth.uid(), btrim(texto));
  update public.tier_plantillas t set cambiado_en = now() where t.id = p;
end $$;
create function public.tier_comentario_borrar(c uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.tier_comentarios;
begin
  select * into k from public.tier_comentarios where id = c;
  if not found or not public.tier_ve(k.plantilla_id) then return; end if;
  if k.autor is distinct from auth.uid() and not public.es_admin() then raise exception 'Solo puedes borrar tus comentarios.' using errcode = '42501'; end if;
  delete from public.tier_comentarios where id = c;
  update public.tier_plantillas set cambiado_en = now() where id = k.plantilla_id;
end $$;

-- El aviso nuevo.
alter table public.avisos drop constraint avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago', 'tierlists-nueva'));
alter table public.avisos_apagados drop constraint avisos_apagados_tipo_check;
alter table public.avisos_apagados add constraint avisos_apagados_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago', 'tierlists-nueva'));

revoke execute on function public.tier_puede(uuid, uuid), public.tier_ve(uuid), public.tier_gestiona(uuid), public.tier_grupo(uuid), public.tier_resumen(), public.tier_detalle(uuid),
  public.tier_poner_elementos(uuid, jsonb, boolean), public.tier_guardar(jsonb), public.tier_borrar(uuid), public.tier_anadir(uuid, jsonb), public.tier_elemento_borrar(uuid),
  public.tier_version_guardar(uuid, jsonb), public.tier_comentar(uuid, text), public.tier_comentario_borrar(uuid) from public, anon, authenticated;
grant execute on function public.tier_ve(uuid), public.tier_grupo(uuid), public.tier_resumen(), public.tier_detalle(uuid), public.tier_guardar(jsonb), public.tier_borrar(uuid),
  public.tier_anadir(uuid, jsonb), public.tier_elemento_borrar(uuid), public.tier_version_guardar(uuid, jsonb), public.tier_comentar(uuid, text), public.tier_comentario_borrar(uuid) to authenticated;

alter publication supabase_realtime add table public.tier_plantillas;
