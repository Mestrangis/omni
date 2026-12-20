-- Herramienta Piques: juegos con su ranking ELO y los duelos que lo deciden.

create table public.piques_juegos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 24),
  icono text not null check (icono ~ '^[a-z0-9-]{1,20}$'),
  color text not null check (color ~ '^#[0-9A-F]{6}$'),
  reglas text not null default '' check (char_length(reglas) <= 2000),
  creador uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  -- Calculado desde los duelos: [{ u, p: puntos, n: duelos }], del primero al ultimo. El primero es el rey.
  ranking jsonb not null default '[]',
  duelos integer not null default 0,
  cambios integer not null default 0
);
create unique index on public.piques_juegos (lower(btrim(nombre)));

create table public.piques_duelos (
  id uuid primary key default gen_random_uuid(),
  juego uuid not null references public.piques_juegos (id) on delete cascade,
  a uuid[] not null,
  b uuid[] not null,
  pa integer not null check (pa between 0 and 999),
  pb integer not null check (pb between 0 and 999),
  fecha timestamptz not null default now(),
  nota text not null default '' check (char_length(nota) <= 200),
  autor uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  -- Lo que sube o baja cada jugador del lado A y del B (en parejas, lo mismo para los dos).
  da integer not null default 0,
  db integer not null default 0,
  check (cardinality(a) in (1, 2) and cardinality(a) = cardinality(b) and not a && b and a[1] is distinct from a[2] and b[1] is distinct from b[2])
);
create index on public.piques_duelos (juego, fecha);

alter table public.piques_juegos enable row level security;
alter table public.piques_duelos enable row level security;
create policy "los juegos los ve el grupo" on public.piques_juegos for select to authenticated using ((select public.es_miembro()));
create policy "los duelos los ve el grupo" on public.piques_duelos for select to authenticated using ((select public.es_miembro()));
revoke all on public.piques_juegos, public.piques_duelos from anon, authenticated;
grant select on public.piques_juegos, public.piques_duelos to authenticated;
grant all on public.piques_juegos, public.piques_duelos to service_role;
-- Cada cambio en un duelo toca tambien su juego: basta con publicar los juegos.
alter publication supabase_realtime add table public.piques_juegos;

-- Avisos
alter table public.avisos drop constraint avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago',
  'tierlists-nueva', 'porras-nueva', 'porras-resultado', 'bingo-invita', 'bingo-canta', 'piques-duelo', 'piques-trono'));
alter table public.avisos_apagados drop constraint avisos_apagados_tipo_check;
alter table public.avisos_apagados add constraint avisos_apagados_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago',
  'tierlists-nueva', 'porras-nueva', 'porras-resultado', 'bingo-invita', 'bingo-canta', 'piques-duelo', 'piques-trono'));

-- ELO ======================================================================
-- Rehace el juego entero en orden cronologico. Todos empiezan en 1500; K = 40 en los 10 primeros duelos de cada jugador y 32 despues.
-- En parejas, el equipo juega con la media de los puntos y de la K de los dos, y ambos se llevan el mismo cambio.
-- Los puntos son enteros (se redondea cada cambio). web/js/tools/piques/elo.js hace exactamente lo mismo para ensenar el cambio antes de guardar.
-- "duelo": el que provoca el cambio, para el aviso de trono perdido.
create function public.piques_recalcular(j uuid, duelo uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x public.piques_juegos; d record; p jsonb := '{}'; n jsonb := '{}'; total integer := 0;
  ra float8; rb float8; ka float8; kb float8; e float8; s float8; va float8; vb float8; ia integer; ib integer; antes uuid; ahora uuid; tabla jsonb;
begin
  select * into x from public.piques_juegos where id = j for update;
  if not found then return; end if;
  for d in select * from public.piques_duelos where juego = j order by fecha, creado_en, id loop
    select avg(coalesce((p ->> u::text)::float8, 1500)), avg((case when coalesce((n ->> u::text)::int, 0) < 10 then 40 else 32 end)::float8) into ra, ka from unnest(d.a) u;
    select avg(coalesce((p ->> u::text)::float8, 1500)), avg((case when coalesce((n ->> u::text)::int, 0) < 10 then 40 else 32 end)::float8) into rb, kb from unnest(d.b) u;
    e := 1 / (1 + power(10::float8, (rb - ra) / 400));
    s := case when d.pa > d.pb then 1 when d.pa < d.pb then 0 else 0.5 end;
    va := ka * (s - e); vb := kb * ((1 - s) - (1 - e));
    ia := sign(va) * floor(abs(va) + 0.5); ib := sign(vb) * floor(abs(vb) + 0.5);
    select p || jsonb_object_agg(q.u, coalesce((p ->> q.u)::int, 1500) + q.c), n || jsonb_object_agg(q.u, coalesce((n ->> q.u)::int, 0) + 1) into p, n
      from (select u::text u, ia c from unnest(d.a) u union all select u::text, ib from unnest(d.b) u) q;
    if d.da <> ia or d.db <> ib then update public.piques_duelos set da = ia, db = ib where id = d.id; end if;
    total := total + 1;
  end loop;
  antes := (x.ranking -> 0 ->> 'u')::uuid;
  -- Empatados a puntos: el rey conserva el trono; despues, quien mas ha jugado.
  select coalesce(jsonb_agg(jsonb_build_object('u', k.key, 'p', k.value::int, 'n', (n ->> k.key)::int)
    order by k.value::int desc, (k.key = antes::text) is true desc, (n ->> k.key)::int desc, k.key), '[]') into tabla from jsonb_each_text(p) k;
  update public.piques_juegos set ranking = tabla, duelos = total, cambios = cambios + 1 where id = j;
  ahora := (tabla -> 0 ->> 'u')::uuid;
  if antes is not null and ahora is distinct from antes and p ? antes::text then
    perform public.avisar(array[antes], 'piques-trono', x.nombre,
      'Has perdido el trono. Ahora manda ' || coalesce((select nombre from public.usuarios where id = ahora), 'otra persona'), '#/piques/' || j, j, duelo);
  end if;
end $$;

-- JUEGOS ===================================================================
create function public.piques_juego_guardar(id uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare nom text := regexp_replace(btrim(coalesce(d ->> 'nombre', '')), '\s+', ' ', 'g'); reg text := btrim(coalesce(d ->> 'reglas', '')); r uuid := id;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if char_length(nom) not between 1 and 24 then raise exception 'Ponle un nombre al juego (máximo 24 letras).'; end if;
  if char_length(reg) > 2000 then raise exception 'Las reglas son demasiado largas (máximo 2000 letras).'; end if;
  if coalesce(d ->> 'icono', '') !~ '^[a-z0-9-]{1,20}$' or upper(coalesce(d ->> 'color', '')) !~ '^#[0-9A-F]{6}$' then raise exception 'Elige un icono y un color.'; end if;
  if exists (select 1 from public.piques_juegos x where lower(btrim(x.nombre)) = lower(nom) and x.id is distinct from r) then raise exception 'Ya hay un juego que se llama así.'; end if;
  if r is null then
    insert into public.piques_juegos (nombre, icono, color, reglas, creador) values (nom, d ->> 'icono', upper(d ->> 'color'), reg, auth.uid()) returning piques_juegos.id into r;
  else
    update public.piques_juegos x set nombre = nom, icono = d ->> 'icono', color = upper(d ->> 'color'), reglas = reg, cambios = x.cambios + 1
      where x.id = r and (x.creador = auth.uid() or public.es_admin());
    if not found then raise exception 'Solo puede editarlo quien lo creó.'; end if;
  end if;
  return r;
end $$;
create function public.piques_juego_borrar(j uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.piques_juegos where id = j and public.es_miembro() and (creador = auth.uid() or public.es_admin());
  if not found then raise exception 'Solo puede borrarlo quien lo creó.'; end if;
  delete from public.avisos where origen = j;
end $$;

-- DUELOS ===================================================================
-- Los cambia quien los apunto, en las primeras 24 horas, y el admin, siempre.
create function public.piques_puede(x public.piques_duelos) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and (public.es_admin() or coalesce(x.autor = auth.uid(), false) and x.creado_en > now() - interval '24 hours')
$$;

-- d: { juego, a: [ids], b: [ids], pa, pb, fecha (vacia = ahora), nota }. Sin id, uno nuevo.
create function public.piques_duelo_guardar(id uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  x public.piques_duelos; r uuid := id; j uuid := (d ->> 'juego')::uuid; cuando timestamptz := (d ->> 'fecha')::timestamptz; titulo text;
  la uuid[] := array(select v::uuid from jsonb_array_elements_text(d -> 'a') with ordinality q(v, o) order by o);
  lb uuid[] := array(select v::uuid from jsonb_array_elements_text(d -> 'b') with ordinality q(v, o) order by o);
  na integer := (d ->> 'pa')::int; nb integer := (d ->> 'pb')::int; ya uuid[] := '{}'; u uuid; lado integer; mio integer; suyo integer; rivales text; cambio integer; quien text;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if r is not null then
    select * into x from public.piques_duelos k where k.id = r;
    if not found then raise exception 'Ese duelo ya no existe.'; end if;
    if not public.piques_puede(x) then raise exception 'Solo puede cambiarlo quien lo apuntó, en las primeras 24 horas.'; end if;
    ya := x.a || x.b;
  end if;
  -- Siempre en el mismo orden, para que dos cambios a la vez no se bloqueen entre si.
  perform 1 from public.piques_juegos k where k.id in (j, x.juego) order by k.id for update;
  select k.nombre into titulo from public.piques_juegos k where k.id = j;
  if titulo is null then raise exception 'Elige el juego.'; end if;
  if cardinality(la) not in (1, 2) or cardinality(la) <> cardinality(lb) then raise exception 'Elige quién juega en cada lado.'; end if;
  if (select count(distinct v) from unnest(la || lb) v) <> cardinality(la || lb) then raise exception 'Nadie puede jugar dos veces en el mismo duelo.'; end if;
  if exists (select 1 from unnest(la || lb) v where v <> all (ya) and not exists (select 1 from public.usuarios k where k.id = v and k.activo)) then raise exception 'Alguno de los jugadores ya no está en el grupo.'; end if;
  if na is null or nb is null or na not between 0 and 999 or nb not between 0 and 999 then raise exception 'El marcador va de 0 a 999.'; end if;
  if char_length(coalesce(d ->> 'nota', '')) > 200 then raise exception 'La nota es demasiado larga (máximo 200 letras).'; end if;
  if cuando > now() + interval '5 minutes' then raise exception 'La fecha no puede ser futura.'; end if;

  if r is null then
    insert into public.piques_duelos (juego, a, b, pa, pb, fecha, nota, autor)
      values (j, la, lb, na, nb, coalesce(cuando, now()), btrim(coalesce(d ->> 'nota', '')), auth.uid()) returning piques_duelos.id into r;
  else
    update public.piques_duelos k set juego = j, a = la, b = lb, pa = na, pb = nb, fecha = coalesce(cuando, k.fecha), nota = btrim(coalesce(d ->> 'nota', '')) where k.id = r;
    -- Los avisos de antes ya no dicen la verdad: se quitan y se vuelven a mandar con el resultado bueno.
    delete from public.avisos k where k.detalle = r;
    if x.juego <> j then perform public.piques_recalcular(x.juego, r); end if;
  end if;
  perform public.piques_recalcular(j, r);

  -- A cada jugador, con su marcador por delante y lo que gana o pierde. Al editar, solo si ha cambiado algo suyo.
  if x.id is not null and x.juego = j and x.a = la and x.b = lb and x.pa = na and x.pb = nb then return r; end if;
  quien := coalesce((select k.nombre from public.usuarios k where k.id = auth.uid()), 'Alguien');
  select * into x from public.piques_duelos k where k.id = r;
  for u, lado in select v, 1 from unnest(la) v union all select v, 2 from unnest(lb) v loop
    mio := case lado when 1 then na else nb end; suyo := case lado when 1 then nb else na end; cambio := case lado when 1 then x.da else x.db end;
    select string_agg(k.nombre, ' y ' order by k.nombre) into rivales from public.usuarios k where k.id = any (case lado when 1 then lb else la end);
    perform public.avisar(array[u], 'piques-duelo', titulo, quien || case when id is null then ' te ha apuntado ' else ' ha corregido un duelo: ' end
      || case when mio > suyo then 'una victoria' when mio < suyo then 'una derrota' else 'un empate' end
      || ', ' || mio || '–' || suyo || ' contra ' || coalesce(rivales, 'alguien') || ' (' || case when cambio > 0 then '+' when cambio < 0 then '−' else '' end || abs(cambio) || ')', '#/piques/' || j, j, r);
  end loop;
  return r;
end $$;
create function public.piques_duelo_borrar(id uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.piques_duelos;
begin
  select * into x from public.piques_duelos k where k.id = id;
  if not found then return; end if;
  if not public.piques_puede(x) then raise exception 'Solo puede borrarlo quien lo apuntó, en las primeras 24 horas.'; end if;
  perform 1 from public.piques_juegos k where k.id = x.juego for update;
  delete from public.piques_duelos k where k.id = id;
  delete from public.avisos k where k.detalle = id;
  perform public.piques_recalcular(x.juego);
end $$;

revoke execute on function public.piques_recalcular(uuid, uuid), public.piques_puede(public.piques_duelos), public.piques_juego_guardar(uuid, jsonb), public.piques_juego_borrar(uuid),
  public.piques_duelo_guardar(uuid, jsonb), public.piques_duelo_borrar(uuid) from public, anon, authenticated;
grant execute on function public.piques_juego_guardar(uuid, jsonb), public.piques_juego_borrar(uuid), public.piques_duelo_guardar(uuid, jsonb), public.piques_duelo_borrar(uuid) to authenticated;
