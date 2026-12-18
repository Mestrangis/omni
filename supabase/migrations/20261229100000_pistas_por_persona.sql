-- PISTAS POR PERSONA ========================================================
-- La bolsa sigue siendo de cartas que nadie ha descubierto. Al elegir, primero las que le faltan a mas gente
-- (las que ya tiene todo el grupo, lo ultimo: no se las ensena a nadie) y, a igualdad, las que menos han salido.
-- Las que no llegan a la antiguedad configurada solo completan la tanda.
create or replace function public.cartas_publicar_pistas() returns void
language plpgsql security definer set search_path = '' as $$
declare aj public.cartas_ajustes; t timestamptz := public.cartas_turno(); hay integer;
begin
  perform pg_advisory_xact_lock(73122);
  select * into aj from public.cartas_ajustes;
  select count(*) into hay from public.carta_pistas where turno = t;
  if hay >= aj.pistas then return; end if;
  insert into public.carta_pistas (turno, carta_id, palabra)
    select t, id, texto from (
      select c.id, c.creado_en,
        c.creado_en > now() - make_interval(days => aj.antiguedad) reciente,
        (select count(*) from public.usuarios u where u.activo
          and not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = u.id)) faltan,
        (select count(*) from public.carta_pistas p where p.carta_id = c.id) veces,
        w.texto
      from public.cartas c
      cross join lateral (
        select v.texto from public.carta_variantes v where v.carta_id = c.id
        order by exists (select 1 from public.carta_pistas p where p.carta_id = c.id and public.cartas_palabras(p.palabra) = v.palabras),
          (cardinality(v.palabras) > 1), random() limit 1) w
      where c.descubierta_en is null and (hay = 0 or c.creado_en <= t)
        and not exists (select 1 from public.carta_pistas p where p.turno = t and p.carta_id = c.id)) una_por_carta
    order by faltan = 0, reciente, faltan desc, case when reciente then creado_en end, veces, random()
    limit aj.pistas - hay;
end $$;

-- Cada persona recibe solo las pistas de cartas que no tiene (ni creadas, ni regaladas, ni descubiertas).
-- ya_tienes: hay pistas en este turno, pero son todas de cartas suyas.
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
    'ya_tienes', exists (select 1 from public.carta_pistas where turno = t) and not exists (select 1 from public.carta_pistas p
      where p.turno = t and not exists (select 1 from public.carta_coleccion k where k.carta_id = p.carta_id and k.usuario = yo)),
    'pistas', (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'turno', p.turno, 'palabra', p.palabra,
        'descubierta', c.descubierta_en is not null, 'por', c.descubierta_por,
        'avisada', exists (select 1 from public.carta_avisos a where a.pista_id = p.id and a.usuario = yo))
      || case when admin then jsonb_build_object('dias', extract(day from now() - c.creado_en),
        'avisos', case when p.revisada then 0 else (select count(*) from public.carta_avisos a where a.pista_id = p.id) end)
        else '{}' end
      order by p.turno desc, p.id), '[]')
    from (select * from public.carta_pistas q
      where not exists (select 1 from public.carta_coleccion k where k.carta_id = q.carta_id and k.usuario = yo)
      order by turno desc limit 200) p join public.cartas c on c.id = p.carta_id));
end $$;
