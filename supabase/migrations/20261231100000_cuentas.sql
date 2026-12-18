-- AVISOS ===================================================================
-- Lo que le llega a cada persona: lo ensena la app y, en Android, sale como notificacion (Avisos.java).
-- Solo los escribe el servidor, y no se crean los de los tipos que cada uno haya apagado.
create table public.avisos (
  id bigint generated always as identity primary key,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  tipo text not null check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago')),
  titulo text not null,
  texto text not null,
  ruta text not null check (ruta ~ '^#/[a-z0-9/-]+$'),
  origen uuid not null, -- de que va (el grupo de gastos), para marcarlos como vistos o quitarlos juntos
  detalle uuid,         -- el gasto o el pago concreto
  visto boolean not null default false,
  creado_en timestamptz not null default now()
);
create index on public.avisos (usuario, visto, id desc);
create index on public.avisos (origen);

create table public.avisos_apagados (
  usuario uuid not null references public.usuarios (id) on delete cascade,
  tipo text not null check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago')),
  primary key (usuario, tipo)
);

alter table public.avisos enable row level security;
alter table public.avisos_apagados enable row level security;
create policy "ver mis avisos" on public.avisos for select to authenticated
  using (usuario = (select auth.uid()) and (select public.es_miembro()));
create policy "ver mis avisos apagados" on public.avisos_apagados for select to authenticated
  using (usuario = (select auth.uid()) and (select public.es_miembro()));
revoke all on public.avisos, public.avisos_apagados from anon, authenticated;
grant select on public.avisos, public.avisos_apagados to authenticated;
grant all on public.avisos, public.avisos_apagados to service_role;

-- Interna: nunca avisa a quien hace la accion.
create function public.avisar(a uuid[], tipo text, titulo text, texto text, ruta text, origen uuid, detalle uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  delete from public.avisos v where v.creado_en < now() - interval '60 days';
  insert into public.avisos (usuario, tipo, titulo, texto, ruta, origen, detalle)
    select u.id, tipo, titulo, texto, ruta, origen, detalle from public.usuarios u
    where u.id = any (a) and u.activo and u.id is distinct from auth.uid()
      and not exists (select 1 from public.avisos_apagados x where x.usuario = u.id and x.tipo = avisar.tipo);
end $$;

create function public.avisos_ver(origen uuid) returns void
language sql security definer set search_path = '' as $$
  update public.avisos v set visto = true where v.usuario = auth.uid() and v.origen = avisos_ver.origen and not v.visto
$$;
create function public.avisos_ajustar(tipo text, encendido boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if encendido then delete from public.avisos_apagados x where x.usuario = auth.uid() and x.tipo = avisos_ajustar.tipo;
  else insert into public.avisos_apagados values (auth.uid(), tipo) on conflict do nothing; end if;
end $$;

-- CUENTAS ==================================================================
-- Grupos de gastos. Todo el dinero va en centimos enteros. Solo lo ven los participantes: ni el admin, si no esta.
-- Las personas de un grupo no llevan clave ajena a usuarios: si alguien se borra, las cuentas de los demas no cambian.
create table public.cuentas_grupos (
  id uuid primary key default gen_random_uuid(),
  creador uuid references public.usuarios (id) on delete set null,
  nombre text not null check (char_length(btrim(nombre)) between 2 and 60),
  imagen_url text check (imagen_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  creado_en timestamptz not null default now(),
  cambiado_en timestamptz not null default now() -- se toca con cada cambio de dentro: es lo que se escucha en directo
);
create table public.cuentas_miembros (
  grupo_id uuid not null references public.cuentas_grupos (id) on delete cascade,
  usuario_id uuid not null,
  primary key (grupo_id, usuario_id)
);
create index on public.cuentas_miembros (usuario_id);
create table public.cuentas_gastos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.cuentas_grupos (id) on delete cascade,
  creador uuid references public.usuarios (id) on delete set null,
  concepto text not null check (char_length(btrim(concepto)) between 1 and 80),
  importe integer not null check (importe between 1 and 100000000),
  pagador uuid not null,
  fecha date not null,
  foto_url text check (foto_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  modo text not null check (modo in ('igual', 'exacto', 'partes')),
  creado_en timestamptz not null default now(),
  editado_en timestamptz,
  unique (id, grupo_id)
);
create index on public.cuentas_gastos (grupo_id, fecha desc);
create table public.cuentas_reparto (
  gasto_id uuid not null,
  grupo_id uuid not null,
  usuario_id uuid not null,
  partes integer check (partes between 1 and 99), -- solo en "partes"
  importe integer not null check (importe >= 0),
  primary key (gasto_id, usuario_id),
  foreign key (gasto_id, grupo_id) references public.cuentas_gastos (id, grupo_id) on delete cascade
);
create index on public.cuentas_reparto (grupo_id);
create table public.cuentas_pagos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.cuentas_grupos (id) on delete cascade,
  de uuid not null,
  a uuid not null,
  importe integer not null check (importe > 0),
  por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  check (de <> a)
);
create index on public.cuentas_pagos (grupo_id, creado_en desc);

create function public.cuentas_ve(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and exists (select 1 from public.cuentas_miembros m where m.grupo_id = g and m.usuario_id = auth.uid())
$$;
-- Cambiar el grupo: quien lo creo o el admin (si participa); si quien lo creo ya no esta, cualquiera de dentro.
create function public.cuentas_gestiona(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.cuentas_ve(g) and exists (select 1 from public.cuentas_grupos k where k.id = g
    and (k.creador = auth.uid() or k.creador is null or public.es_admin()))
$$;

alter table public.cuentas_grupos enable row level security;
alter table public.cuentas_miembros enable row level security;
alter table public.cuentas_gastos enable row level security;
alter table public.cuentas_reparto enable row level security;
alter table public.cuentas_pagos enable row level security;
create policy "ver grupos de gastos" on public.cuentas_grupos for select to authenticated using (public.cuentas_ve(id));
create policy "ver participantes" on public.cuentas_miembros for select to authenticated using (public.cuentas_ve(grupo_id));
create policy "ver gastos" on public.cuentas_gastos for select to authenticated using (public.cuentas_ve(grupo_id));
create policy "ver reparto" on public.cuentas_reparto for select to authenticated using (public.cuentas_ve(grupo_id));
create policy "ver pagos" on public.cuentas_pagos for select to authenticated using (public.cuentas_ve(grupo_id));
-- Todo se escribe con las funciones de abajo.
revoke all on public.cuentas_grupos, public.cuentas_miembros, public.cuentas_gastos, public.cuentas_reparto, public.cuentas_pagos from anon, authenticated;
grant select on public.cuentas_grupos, public.cuentas_miembros, public.cuentas_gastos, public.cuentas_reparto, public.cuentas_pagos to authenticated;
grant all on public.cuentas_grupos, public.cuentas_miembros, public.cuentas_gastos, public.cuentas_reparto, public.cuentas_pagos to service_role;

create function public.cuentas_euros(c bigint) returns text
language sql immutable set search_path = '' as $$
  select (c / 100)::text || ',' || lpad((c % 100)::text, 2, '0') || ' €'
$$;
create function public.cuentas_nombre(u uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nombre from public.usuarios where id = u), 'Alguien')
$$;

-- Por persona: lo que ha pagado, lo que le toca, las transferencias y el saldo (positivo: le deben). Los saldos suman 0.
create function public.cuentas_saldos(g uuid)
returns table (usuario uuid, pagado bigint, debe bigint, enviado bigint, recibido bigint, saldo bigint)
language sql stable security definer set search_path = '' as $$
  select x.u, x.p, x.d, x.e, x.r, x.p - x.d + x.e - x.r from (
    select m.usuario_id as u,
      coalesce((select sum(k.importe) from public.cuentas_gastos k where k.grupo_id = g and k.pagador = m.usuario_id), 0)::bigint as p,
      coalesce((select sum(k.importe) from public.cuentas_reparto k where k.grupo_id = g and k.usuario_id = m.usuario_id), 0)::bigint as d,
      coalesce((select sum(k.importe) from public.cuentas_pagos k where k.grupo_id = g and k.de = m.usuario_id), 0)::bigint as e,
      coalesce((select sum(k.importe) from public.cuentas_pagos k where k.grupo_id = g and k.a = m.usuario_id), 0)::bigint as r
    from public.cuentas_miembros m where m.grupo_id = g and public.cuentas_ve(g)) x
  order by x.u
$$;

-- Mis grupos con sus totales y saldos, en una sola peticion.
create function public.cuentas_resumen() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(k) || jsonb_build_object(
      'total', (select coalesce(sum(importe), 0) from public.cuentas_gastos where grupo_id = k.id),
      'gastos', (select count(*) from public.cuentas_gastos where grupo_id = k.id),
      'saldos', (select jsonb_agg(to_jsonb(s)) from public.cuentas_saldos(k.id) s)) order by k.cambiado_en desc), '[]')
  from public.cuentas_grupos k where public.cuentas_ve(k.id)
$$;

-- Un grupo por dentro: gastos con su reparto y pagos, en una sola respuesta (sin el tope de filas de las consultas sueltas).
create function public.cuentas_detalle(g uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.cuentas_ve(g) then jsonb_build_object(
    'gastos', (select coalesce(jsonb_agg(to_jsonb(k) || jsonb_build_object('reparto',
        (select jsonb_agg(jsonb_build_object('usuario', r.usuario_id, 'partes', r.partes, 'importe', r.importe) order by r.usuario_id)
          from public.cuentas_reparto r where r.gasto_id = k.id)) order by k.fecha desc, k.creado_en desc), '[]')
      from public.cuentas_gastos k where k.grupo_id = g),
    'pagos', (select coalesce(jsonb_agg(to_jsonb(p) order by p.creado_en desc), '[]') from public.cuentas_pagos p where p.grupo_id = g)) end
$$;

-- Crea un grupo (sin id) o lo cambia. d: { id, nombre, imagen_url, miembros: [uuid] }.
create function public.cuentas_grupo_guardar(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid(); g uuid := (d ->> 'id')::uuid; v_nombre text := btrim(coalesce(d ->> 'nombre', ''));
  quieren uuid[]; nuevos uuid[]; fuera uuid[]; con_cuentas uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if char_length(v_nombre) not between 2 and 60 then raise exception 'Ponle un nombre al grupo.'; end if;
  select coalesce(array_agg(distinct x::uuid), '{}') into quieren from jsonb_array_elements_text(coalesce(d -> 'miembros', '[]')) x;
  if g is null then
    quieren := quieren || yo;
    insert into public.cuentas_grupos (creador, nombre, imagen_url) values (yo, v_nombre, nullif(d ->> 'imagen_url', '')) returning id into g;
  else
    perform 1 from public.cuentas_grupos where id = g for update;
    if not public.cuentas_ve(g) then raise exception 'Este grupo no existe o no estás en él.'; end if;
    if not public.cuentas_gestiona(g) then raise exception 'Solo quien creó el grupo o el admin puede cambiarlo.' using errcode = '42501'; end if;
    update public.cuentas_grupos set nombre = v_nombre, imagen_url = nullif(d ->> 'imagen_url', ''), cambiado_en = now() where id = g;
    select coalesce(array_agg(usuario_id), '{}') into fuera from public.cuentas_miembros where grupo_id = g and usuario_id <> all (quieren);
    select u into con_cuentas from unnest(fuera) u where exists (select 1 from public.cuentas_gastos where grupo_id = g and pagador = u)
      or exists (select 1 from public.cuentas_reparto where grupo_id = g and usuario_id = u)
      or exists (select 1 from public.cuentas_pagos where grupo_id = g and u in (de, a)) limit 1;
    if con_cuentas is not null then
      raise exception '% ya tiene gastos en el grupo y no se puede quitar.', public.cuentas_nombre(con_cuentas);
    end if;
    delete from public.cuentas_miembros where grupo_id = g and usuario_id = any (fuera);
    delete from public.avisos where origen = g and usuario = any (fuera);
  end if;
  with n as (insert into public.cuentas_miembros (grupo_id, usuario_id)
    select g, u.id from public.usuarios u where u.id = any (quieren) and u.activo on conflict do nothing returning usuario_id)
  select coalesce(array_agg(usuario_id), '{}') into nuevos from n;
  if (select count(*) from public.cuentas_miembros where grupo_id = g) < 2 then raise exception 'Elige al menos a otra persona.'; end if;
  perform public.avisar(nuevos, 'cuentas-grupo', v_nombre, public.cuentas_nombre(yo) || ' te ha añadido a este grupo de gastos', '#/cuentas/' || g, g);
  return g;
end $$;

create function public.cuentas_grupo_borrar(g uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cuentas_ve(g) then raise exception 'Este grupo no existe o no estás en él.'; end if;
  if not public.cuentas_gestiona(g) then raise exception 'Solo quien creó el grupo o el admin puede borrarlo.' using errcode = '42501'; end if;
  delete from public.cuentas_grupos where id = g;
  delete from public.avisos where origen = g;
end $$;

-- Crea un gasto (sin id) o lo cambia. d: { id, concepto, importe (centimos), pagador, fecha, foto_url, modo, reparto: [{ usuario, valor }] }.
-- valor: centimos en "exacto", partes en "partes", nada en "igual".
create function public.cuentas_gasto_guardar(g uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid(); v_id uuid := (d ->> 'id')::uuid; v_modo text := d ->> 'modo'; v_pagador uuid := (d ->> 'pagador')::uuid;
  v_importe numeric := (d ->> 'importe')::numeric; v_fecha date := (d ->> 'fecha')::date; v_concepto text := btrim(coalesce(d ->> 'concepto', ''));
  quienes uuid[]; valores numeric[]; suma numeric; antes uuid[] := '{}'; grupo text;
begin
  select nombre into grupo from public.cuentas_grupos where id = g for update;
  if grupo is null or not public.cuentas_ve(g) then raise exception 'Este grupo no existe o no estás en él.'; end if;
  if char_length(v_concepto) not between 1 and 80 then raise exception 'Escribe en qué se ha gastado.'; end if;
  if v_importe is null or v_importe <> trunc(v_importe) or v_importe not between 1 and 100000000 then raise exception 'El importe no es válido.'; end if;
  if v_fecha is null or v_fecha not between date '2000-01-01' and current_date + 366 then raise exception 'La fecha no es válida.'; end if;
  if v_modo is null or v_modo not in ('igual', 'exacto', 'partes') then raise exception 'Elige cómo se reparte.'; end if;

  select array_agg((x ->> 'usuario')::uuid), array_agg(case when v_modo = 'igual' then 1 else coalesce((x ->> 'valor')::numeric, 0) end)
    into quienes, valores from jsonb_array_elements(coalesce(d -> 'reparto', '[]')) x
    where v_modo = 'igual' or coalesce((x ->> 'valor')::numeric, 0) <> 0;
  if quienes is null then raise exception 'Elige entre quiénes se reparte.'; end if;
  if (select count(distinct u) from unnest(quienes) u) <> cardinality(quienes) then raise exception 'Hay alguien repetido en el reparto.'; end if;
  if exists (select 1 from unnest(quienes || v_pagador) u where u is null or not exists (select 1 from public.cuentas_miembros where grupo_id = g and usuario_id = u)) then
    raise exception 'Solo pueden participar personas del grupo.';
  end if;
  if exists (select 1 from unnest(valores) v where v <> trunc(v) or v < 0 or v > 100000000 or (v_modo = 'partes' and v > 99)) then raise exception 'El reparto no es válido.'; end if;
  select sum(v) into suma from unnest(valores) v;
  if v_modo = 'exacto' and suma <> v_importe then
    raise exception 'El reparto suma % y el gasto es de %.', public.cuentas_euros(suma::bigint), public.cuentas_euros(v_importe::bigint);
  end if;

  if v_id is null then
    insert into public.cuentas_gastos (grupo_id, creador, concepto, importe, pagador, fecha, foto_url, modo)
    values (g, yo, v_concepto, v_importe::integer, v_pagador, v_fecha, nullif(d ->> 'foto_url', ''), v_modo) returning id into v_id;
  else
    select array_agg(r.usuario_id) || k.pagador into antes from public.cuentas_gastos k join public.cuentas_reparto r on r.gasto_id = k.id
      where k.id = v_id and k.grupo_id = g group by k.pagador;
    if antes is null then raise exception 'Este gasto ya no existe.'; end if;
    if not exists (select 1 from public.cuentas_gastos where id = v_id and (creador = yo or public.es_admin())) then
      raise exception 'Solo quien lo añadió o el admin puede cambiarlo.' using errcode = '42501';
    end if;
    update public.cuentas_gastos set concepto = v_concepto, importe = v_importe::integer, pagador = v_pagador, fecha = v_fecha,
      foto_url = nullif(d ->> 'foto_url', ''), modo = v_modo, editado_en = now() where id = v_id;
    delete from public.cuentas_reparto where gasto_id = v_id;
  end if;

  -- Division entera; los centimos que sobran van de uno en uno segun un orden fijo para este gasto, que cambia de un
  -- gasto a otro (para que no le toque siempre a la misma persona) y no depende de como se mande la lista.
  insert into public.cuentas_reparto (gasto_id, grupo_id, usuario_id, partes, importe)
  select v_id, g, b.u, case when v_modo = 'partes' then b.v::integer end,
    case when v_modo = 'exacto' then b.v::integer
      else (b.base + case when b.orden <= v_importe - b.repartido then 1 else 0 end)::integer end
  from (select s.*, sum(s.base) over () as repartido, row_number() over (order by md5(v_id::text || s.u::text), s.u) as orden
    from (select q.u, q.v, div(v_importe * q.v, suma) as base from unnest(quienes, valores) as q(u, v)) s) b;
  if (select sum(importe) from public.cuentas_reparto where gasto_id = v_id) <> v_importe then raise exception 'El reparto no cuadra.'; end if;

  update public.cuentas_grupos set cambiado_en = now() where id = g;
  perform public.avisar(array(select u from unnest(quienes || v_pagador) u where u <> all (antes)), 'cuentas-gasto', grupo,
    public.cuentas_nombre(yo) || ' ha añadido «' || v_concepto || '»: ' || public.cuentas_euros(v_importe::bigint),
    '#/cuentas/' || g, g, v_id);
  return v_id;
end $$;

create function public.cuentas_gasto_borrar(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.cuentas_gastos;
begin
  select * into k from public.cuentas_gastos where id = p;
  if not found or not public.cuentas_ve(k.grupo_id) then raise exception 'Este gasto ya no existe.'; end if;
  if k.creador is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo quien lo añadió o el admin puede borrarlo.' using errcode = '42501';
  end if;
  update public.cuentas_grupos set cambiado_en = now() where id = k.grupo_id;
  delete from public.cuentas_gastos where id = p;
  delete from public.avisos where detalle = p;
end $$;

-- Marca una transferencia como hecha. Basta con que lo diga uno de los dos, y nunca por mas de lo que se debe
-- (asi, si la marcan los dos a la vez, solo cuenta una).
create function public.cuentas_pagar(g uuid, de uuid, a uuid, importe integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare yo uuid := auth.uid(); grupo text; s_de bigint; s_a bigint; v_id uuid;
begin
  select k.nombre into grupo from public.cuentas_grupos k where k.id = g for update;
  if grupo is null or not public.cuentas_ve(g) then raise exception 'Este grupo no existe o no estás en él.'; end if;
  if yo is distinct from de and yo is distinct from a then raise exception 'Solo puede marcarlo quien paga o quien recibe.' using errcode = '42501'; end if;
  select s.saldo into s_de from public.cuentas_saldos(g) s where s.usuario = de;
  select s.saldo into s_a from public.cuentas_saldos(g) s where s.usuario = a;
  if importe is null or importe < 1 or s_de is null or s_a is null or importe > least(-s_de, s_a) then
    raise exception 'Las cuentas han cambiado: revisa cómo saldar.';
  end if;
  insert into public.cuentas_pagos (grupo_id, de, a, importe, por) values (g, de, a, importe, yo) returning id into v_id;
  update public.cuentas_grupos set cambiado_en = now() where id = g;
  perform public.avisar(array[de, a], 'cuentas-pago', grupo,
    case when yo = de then public.cuentas_nombre(yo) || ' ha marcado que te ha pagado ' || public.cuentas_euros(importe)
      else public.cuentas_nombre(yo) || ' ha marcado que ha recibido tus ' || public.cuentas_euros(importe) end, '#/cuentas/' || g, g, v_id);
  return v_id;
end $$;

-- Deshacer un pago marcado por error: quien lo marco o el admin.
create function public.cuentas_pago_borrar(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.cuentas_pagos;
begin
  select * into k from public.cuentas_pagos where id = p;
  if not found or not public.cuentas_ve(k.grupo_id) then raise exception 'Este pago ya no existe.'; end if;
  if k.por is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo quien lo marcó o el admin puede deshacerlo.' using errcode = '42501';
  end if;
  update public.cuentas_grupos set cambiado_en = now() where id = k.grupo_id;
  delete from public.cuentas_pagos where id = p;
  delete from public.avisos where detalle = p;
end $$;

revoke execute on function public.avisar(uuid[], text, text, text, text, uuid, uuid), public.avisos_ver(uuid), public.avisos_ajustar(text, boolean),
  public.cuentas_ve(uuid), public.cuentas_gestiona(uuid), public.cuentas_euros(bigint), public.cuentas_nombre(uuid), public.cuentas_saldos(uuid),
  public.cuentas_resumen(), public.cuentas_detalle(uuid), public.cuentas_grupo_guardar(jsonb), public.cuentas_grupo_borrar(uuid), public.cuentas_gasto_guardar(uuid, jsonb),
  public.cuentas_gasto_borrar(uuid), public.cuentas_pagar(uuid, uuid, uuid, integer), public.cuentas_pago_borrar(uuid)
  from public, anon, authenticated;
grant execute on function public.avisos_ver(uuid), public.avisos_ajustar(text, boolean), public.cuentas_ve(uuid), public.cuentas_saldos(uuid),
  public.cuentas_resumen(), public.cuentas_detalle(uuid), public.cuentas_grupo_guardar(jsonb), public.cuentas_grupo_borrar(uuid), public.cuentas_gasto_guardar(uuid, jsonb),
  public.cuentas_gasto_borrar(uuid), public.cuentas_pagar(uuid, uuid, uuid, integer), public.cuentas_pago_borrar(uuid)
  to authenticated;

alter publication supabase_realtime add table public.avisos, public.cuentas_grupos;
