-- PISTAS DE CADA UNO ========================================================
-- Cada persona tiene su propia tanda, solo con cartas que no tiene. usuario null: las de antes, iguales para todos.
alter table public.carta_pistas
  add column usuario uuid references public.usuarios (id) on delete cascade,
  add column ya_descubierta boolean not null default false; -- al salir, alguien ya la habia descubierto: no se tacha por eso
alter table public.carta_pistas drop constraint carta_pistas_semana_carta_id_key;
alter table public.carta_pistas add constraint carta_pistas_una_por_carta unique nulls not distinct (usuario, turno, carta_id);
create index on public.carta_pistas (carta_id);

drop function public.cartas_publicar_pistas();
-- quien: solo su tanda; sin el, la de todo el grupo (pg_cron, cada 5 minutos).
-- Primero las cartas que nadie ha descubierto; si no llegan, las demas, de las que tiene menos gente a las que mas.
-- En cada grupo van antes las que cumplen la antiguedad configurada y, para completar, las mas antiguas de las nuevas.
-- A igualdad, las que menos veces le han salido y un sorteo con semilla (persona, turno): siempre da lo mismo.
-- Una carta creada con el turno empezado espera al siguiente, salvo que a esa persona no le quede ninguna pista.
create function public.cartas_publicar_pistas(quien uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare aj public.cartas_ajustes; t timestamptz := public.cartas_turno(); nuevas jsonb;
begin
  perform pg_advisory_xact_lock(73122);
  select * into aj from public.cartas_ajustes;
  with gente as (
    select u.id, count(p.id) hay,
      count(p.id) filter (where not exists (select 1 from public.carta_coleccion k where k.carta_id = p.carta_id and k.usuario = u.id)) vivas
    from public.usuarios u left join public.carta_pistas p on p.usuario = u.id and p.turno = t
    where u.activo and (quien is null or u.id = quien)
    group by u.id having count(p.id) < aj.pistas
  ), cartas as (
    select c.id, c.creado_en, c.descubierta_en is not null ya, c.creado_en > now() - make_interval(days => aj.antiguedad) reciente,
      (select count(*) from public.carta_coleccion k join public.usuarios u on u.id = k.usuario and u.activo where k.carta_id = c.id) tienen
    from public.cartas c
  ), orden as (
    select g.id persona, c.id carta, c.ya, g.hay, row_number() over (partition by g.id order by c.ya, c.reciente,
      case when c.reciente then c.creado_en end, case when c.ya then c.tienen end,
      (select count(*) from public.carta_pistas p where p.carta_id = c.id and (p.usuario = g.id or p.usuario is null)),
      md5(g.id::text || extract(epoch from t) || c.id)) n
    from gente g cross join cartas c
    where (g.vivas = 0 or c.creado_en <= t)
      and not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = g.id)
      and not exists (select 1 from public.carta_pistas p where p.usuario = g.id and p.turno = t and p.carta_id = c.id)
  )
  select jsonb_agg(jsonb_build_object('persona', o.persona, 'carta', o.carta, 'ya', o.ya, 'palabra', w.texto)) into nuevas
  from orden o cross join lateral (
    -- Mejor una palabra que no le haya salido, y suelta antes que una frase.
    select v.texto from public.carta_variantes v where v.carta_id = o.carta
    order by exists (select 1 from public.carta_pistas p where p.carta_id = o.carta and (p.usuario = o.persona or p.usuario is null)
        and public.cartas_palabras(p.palabra) = v.palabras),
      (cardinality(v.palabras) > 1), md5(o.persona::text || extract(epoch from t) || v.clave || '-' || v.orden) limit 1) w
  where o.n <= aj.pistas - o.hay;
  -- Sin nada nuevo no se toca la tabla: cada cambio avisa a todas las apps abiertas.
  if nuevas is null then return; end if;
  insert into public.carta_pistas (turno, usuario, carta_id, palabra, ya_descubierta)
    select t, (x ->> 'persona')::uuid, (x ->> 'carta')::uuid, x ->> 'palabra', (x ->> 'ya')::boolean from jsonb_array_elements(nuevas) x;
end $$;

-- Cuantas personas han avisado de una palabra de una carta, sin contar lo que el admin ya reviso: la misma palabra
-- le puede salir a varios.
create function public.cartas_avisos_de(carta uuid, pal text) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(distinct a.usuario) from public.carta_avisos a join public.carta_pistas p on p.id = a.pista_id
  where p.carta_id = carta and p.palabra = pal and not p.revisada
$$;

-- todas: quien mira ya tiene todas las cartas que hay ("ya_tienes" es lo mismo, para las apps sin actualizar).
-- Una pista se tacha cuando la carta se descubre despues de salir, o cuando la consigue quien mira.
create or replace function public.cartas_tablon() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo(); admin boolean := public.es_admin(); t timestamptz; completa boolean;
begin
  perform public.cartas_publicar_pistas(yo);
  t := public.cartas_turno();
  completa := exists (select 1 from public.cartas) and not exists (select 1 from public.cartas c
    where not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = yo));
  -- Ni rastro de a que carta pertenece cada palabra.
  return jsonb_build_object('turno', t, 'rotacion', (select rotacion from public.cartas_ajustes),
    'proxima', t + make_interval(hours => (select rotacion from public.cartas_ajustes)),
    'todas', completa, 'ya_tienes', completa,
    'pistas', (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'turno', p.turno, 'palabra', p.palabra,
        'descubierta', k.carta_id is not null or (c.descubierta_en is not null and not p.ya_descubierta),
        'por', case when k.origen = 'descubierta' then yo when k.carta_id is not null or not p.ya_descubierta then c.descubierta_por end,
        'avisada', exists (select 1 from public.carta_avisos a where a.pista_id = p.id and a.usuario = yo))
      || case when admin then jsonb_build_object('dias', extract(day from now() - c.creado_en),
        'avisos', public.cartas_avisos_de(p.carta_id, p.palabra)) else '{}' end
      order by p.turno desc, p.id), '[]')
    from (select * from public.carta_pistas q
      where q.usuario = yo or (q.usuario is null and q.turno < t
        and not exists (select 1 from public.carta_coleccion m where m.carta_id = q.carta_id and m.usuario = yo))
      order by turno desc limit 200) p
    join public.cartas c on c.id = p.carta_id
    left join public.carta_coleccion k on k.carta_id = p.carta_id and k.usuario = yo))
  -- El admin ve ademas las de todos en este turno, cada palabra una vez y con quien la tiene.
  || case when admin then jsonb_build_object('de_todos', (
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'palabra', x.palabra, 'personas', x.personas,
        'dias', extract(day from now() - c.creado_en), 'avisos', public.cartas_avisos_de(x.carta_id, x.palabra))
      order by public.cartas_avisos_de(x.carta_id, x.palabra) desc, x.palabra), '[]')
    from (select carta_id, palabra, (array_agg(q.id order by q.id))[1] id, jsonb_agg(q.usuario order by u.nombre) personas
      from public.carta_pistas q join public.usuarios u on u.id = q.usuario and u.activo
      where q.turno = t group by carta_id, palabra) x
    join public.cartas c on c.id = x.carta_id)) else '{}' end;
end $$;

create or replace function public.cartas_admin() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  return jsonb_build_object(
    'reglas', (select to_jsonb(a) - 'id' from public.cartas_ajustes a),
    'sospechosas', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'palabra', s.palabra, 'avisos', s.n,
        'dias', extract(day from now() - c.creado_en)) order by s.n desc, s.turno desc), '[]')
      from (select p.carta_id, p.palabra, (array_agg(p.id order by p.turno desc, p.id))[1] id, max(p.turno) turno, count(distinct a.usuario) n
        from public.carta_avisos a join public.carta_pistas p on p.id = a.pista_id and not p.revisada group by p.carta_id, p.palabra) s
      join public.cartas c on c.id = s.carta_id),
    'castigos', (select coalesce(jsonb_agg(jsonb_build_object('usuario', usuario, 'hasta', hasta, 'palabra', palabra) order by hasta), '[]')
      from public.carta_castigos where hasta > now()));
end $$;

-- Lo que decide el admin sobre una palabra vale para todos los que la tienen de pista.
create or replace function public.cartas_admin_castigar(pista uuid, dias integer) returns void
language plpgsql security definer set search_path = '' as $$
declare quien uuid; pal text; cual uuid;
begin
  perform public.cartas_soy_admin();
  if dias not between 1 and 365 then raise exception 'Entre 1 y 365 días.'; end if;
  select c.creador, p.palabra, c.id into quien, pal, cual from public.carta_pistas p join public.cartas c on c.id = p.carta_id where p.id = pista;
  if quien is null then raise exception 'Quien la creó ya no está en el grupo.'; end if;
  insert into public.carta_castigos values (quien, now() + make_interval(days => dias), pal)
    on conflict (usuario) do update set hasta = excluded.hasta, palabra = excluded.palabra;
  update public.carta_pistas set revisada = true where carta_id = cual and palabra = pal;
end $$;
create or replace function public.cartas_admin_ignorar(pista uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  update public.carta_pistas p set revisada = true from public.carta_pistas q
    where q.id = pista and p.carta_id = q.carta_id and p.palabra = q.palabra;
end $$;

revoke all on function public.cartas_publicar_pistas(uuid), public.cartas_avisos_de(uuid, text) from public, anon, authenticated;

-- El tutorial lo contaba como antes; si el admin ya ha cambiado la frase, se respeta.
update public.tutoriales set
  pantallas = replace(pantallas::text, 'Cada día salen palabras sueltas de cartas que nadie ha descubierto.', 'Cada día te salen palabras sueltas de cartas que no tienes, primero las que nadie ha descubierto.')::jsonb,
  defecto = replace(defecto::text, 'Cada día salen palabras sueltas de cartas que nadie ha descubierto.', 'Cada día te salen palabras sueltas de cartas que no tienes, primero las que nadie ha descubierto.')::jsonb
  where id like 'cartas%';
