-- PISTAS SIEMPRE ============================================================
-- La tanda del turno se completa hasta el numero configurado. Primero las cartas con la antiguedad configurada;
-- si no llegan, las siguientes mas antiguas, hasta 0 dias. Cuentan las que ya han salido en el turno (aunque se
-- descubran despues). Una carta creada con el turno empezado espera al siguiente, salvo que no haya ninguna pista.
create or replace function public.cartas_publicar_pistas() returns void
language plpgsql security definer set search_path = '' as $$
declare aj public.cartas_ajustes; t timestamptz := public.cartas_turno(); hay integer;
begin
  perform pg_advisory_xact_lock(73122);
  select * into aj from public.cartas_ajustes;
  select count(*) into hay from public.carta_pistas where turno = t;
  if hay >= aj.pistas then return; end if;
  insert into public.carta_pistas (turno, carta_id, palabra)
    select t, carta_id, texto from (
      select distinct on (v.carta_id) v.carta_id, v.texto,
        exists (select 1 from public.carta_pistas p where p.carta_id = v.carta_id and public.cartas_palabras(p.palabra) = v.palabras) salio,
        case when c.creado_en > now() - make_interval(days => aj.antiguedad) then c.creado_en end reciente
      from public.carta_variantes v join public.cartas c on c.id = v.carta_id
      where c.descubierta_en is null and (hay = 0 or c.creado_en <= t)
        and not exists (select 1 from public.carta_pistas p where p.turno = t and p.carta_id = c.id)
      order by v.carta_id,
        exists (select 1 from public.carta_pistas p where p.carta_id = v.carta_id and public.cartas_palabras(p.palabra) = v.palabras),
        (cardinality(v.palabras) > 1), random()) una_por_carta
    order by reciente nulls first, salio, random() limit aj.pistas - hay;
end $$;

create or replace function public.cartas_tablon() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo(); admin boolean := public.es_admin(); t timestamptz;
begin
  perform public.cartas_publicar_pistas();
  t := public.cartas_turno();
  -- Ni rastro de a que carta pertenece cada palabra.
  return jsonb_build_object('turno', t, 'rotacion', (select rotacion from public.cartas_ajustes),
    'proxima', t + make_interval(hours => (select rotacion from public.cartas_ajustes)),
    'todas', exists (select 1 from public.cartas) and not exists (select 1 from public.cartas where descubierta_en is null),
    'pistas', (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'turno', p.turno, 'palabra', p.palabra,
        'descubierta', c.descubierta_en is not null, 'por', c.descubierta_por,
        'avisada', exists (select 1 from public.carta_avisos a where a.pista_id = p.id and a.usuario = yo))
      || case when admin then jsonb_build_object('dias', extract(day from now() - c.creado_en),
        'avisos', case when p.revisada then 0 else (select count(*) from public.carta_avisos a where a.pista_id = p.id) end)
        else '{}' end
      order by p.turno desc, p.id), '[]')
    from (select * from public.carta_pistas order by turno desc limit 200) p join public.cartas c on c.id = p.carta_id));
end $$;

-- MIS CARTAS CREADAS ========================================================
-- la_tienen: personas activas que la tienen sin contarme, por cualquier via. "descubierta" y "regaladas" siguen
-- para las apps que aun no se han actualizado.
create or replace function public.cartas_creadas() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id,
      'la_tienen', (select count(*) from public.carta_coleccion k join public.usuarios u on u.id = k.usuario and u.activo
        where k.carta_id = c.id and k.usuario <> yo),
      'a_medias', (select count(*) from public.carta_casi k join public.usuarios u on u.id = k.usuario and u.activo
        where k.carta_id = c.id and k.usuario <> yo),
      'descubierta', (select count(*) from public.carta_coleccion k where k.carta_id = c.id and k.origen = 'descubierta'),
      'regaladas', (select count(*) from public.carta_coleccion k where k.carta_id = c.id and k.origen = 'regalada'),
      'dias_para_pistas', case when c.descubierta_en is null then greatest(0, ceil(extract(epoch from
        c.creado_en + make_interval(days => (select antiguedad from public.cartas_ajustes)) - now()) / 86400)) end)
    order by c.numero desc), '[]') from public.cartas c where c.creador = yo);
end $$;

-- VISIBILIDAD DE LAS PORRAS =================================================
-- Una porra "entre personas" solo existe para quien la creo y las personas elegidas, en cualquier estado. Ser admin
-- ya no la destapa (antes si): el admin sigue gestionando todas las que ve.
create or replace function public.porra_ve(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and exists (
    select 1 from public.porras k where k.id = p and (k.visibilidad = 'grupo' or k.creador = auth.uid()
      or exists (select 1 from public.porra_miembros m where m.porra_id = p and m.usuario_id = auth.uid())))
$$;
create or replace function public.porra_destapada(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.porra_ve(p) and exists (select 1 from public.porras k where k.id = p and (k.estado <> 'abierta' or k.cierre <= now()))
$$;
-- La clasificacion de cada uno suma solo las porras que ve: si no, los numeros delataban las demas.
create or replace function public.porras_clasificacion() returns table (usuario uuid, victorias integer, jugadas integer)
language sql stable security definer set search_path = '' as $$
  select a.usuario_id, count(*) filter (where a.usuario_id = any (k.ganadores))::integer, count(*)::integer
  from public.porra_apuestas a join public.porras k on k.id = a.porra_id
  where k.estado = 'resuelta' and public.porra_ve(k.id)
  group by a.usuario_id
  order by 2 desc, 3 asc
$$;
-- Realtime manda los borrados a todos sin mirar la RLS, y la clave de una apuesta dice quien aposto y en que porra.
-- Basta con "porras": cada apuesta tambien actualiza su porra.
alter publication supabase_realtime drop table public.porra_apuestas;

-- DADOS: VALORES DE LA FISICA ===============================================
-- Los del laboratorio de dados (panel de admin). null = los de la app.
alter table public.ajustes add column dados jsonb check (dados is null or (jsonb_typeof(dados) = 'object' and length(dados::text) < 1000));
grant update (dados) on public.ajustes to authenticated;
create or replace function public.ajustes_app() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('imagenes_nube', imagenes_nube, 'imagenes_preset', imagenes_preset, 'dados', dados)
  from public.ajustes where public.es_miembro()
$$;

-- ORDEN DE LAS HERRAMIENTAS =================================================
-- Cuanto usa cada persona cada herramienta y, si las ha ordenado a mano, su orden (null = por uso). Solo lo ve ella.
create table public.herramientas_orden (
  usuario uuid primary key default auth.uid() references public.usuarios (id) on delete cascade,
  usos jsonb not null default '{}' check (jsonb_typeof(usos) = 'object' and length(usos::text) < 2000),
  orden text[] check (orden is null or (cardinality(orden) between 1 and 40 and array_to_string(orden, ',') ~ '^[a-z]+(,[a-z]+)*$'))
);
alter table public.herramientas_orden enable row level security;
create policy "ver lo mio" on public.herramientas_orden for select to authenticated using (usuario = (select auth.uid()));
revoke all on public.herramientas_orden from anon, authenticated;
grant select on public.herramientas_orden to authenticated;
grant all on public.herramientas_orden to service_role;

-- nuevos: usos que sumar, { herramienta: veces }.
create function public.herramientas_usar(nuevos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare k text; v integer; u jsonb;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  insert into public.herramientas_orden (usuario) values (auth.uid()) on conflict do nothing;
  select usos into u from public.herramientas_orden where usuario = auth.uid() for update;
  for k, v in select key, least(greatest(value::integer, 0), 10000) from jsonb_each_text(nuevos) where key ~ '^[a-z]{1,30}$' limit 40 loop
    u := jsonb_set(u, array[k], to_jsonb(coalesce((u ->> k)::integer, 0) + v));
  end loop;
  update public.herramientas_orden set usos = u where usuario = auth.uid();
end $$;
create function public.herramientas_ordenar(nuevo text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  insert into public.herramientas_orden as h (usuario, orden) values (auth.uid(), nuevo)
    on conflict (usuario) do update set orden = excluded.orden;
end $$;
revoke execute on function public.herramientas_usar(jsonb), public.herramientas_ordenar(text[]) from public, anon, authenticated;
grant execute on function public.herramientas_usar(jsonb), public.herramientas_ordenar(text[]) to authenticated;
