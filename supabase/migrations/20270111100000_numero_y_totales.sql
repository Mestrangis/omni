-- Numero y totales de Cartas, calculados siempre aqui y de una sola manera.

-- El numero es la posicion de la carta, por fecha de creacion, entre las que existen: de 1 a N, sin huecos.
-- (En esta tabla no hay borradores: los del modo rapido viven en el dispositivo, y borrar es borrar de verdad.)
create index cartas_orden on public.cartas (creado_en, id);
create function public.cartas_numero(c public.cartas) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.cartas x where (x.creado_en, x.id) <= (c.creado_en, c.id)
$$;
create or replace function public.cartas_ficha(c public.cartas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (to_jsonb(c) - 'cambiado_en') || jsonb_build_object('numero', public.cartas_numero(c), 'tienen',
    (select count(*) from public.carta_coleccion k join public.usuarios u on u.id = k.usuario and u.activo where k.carta_id = c.id))
$$;

-- Al borrar una carta, las posteriores bajan un numero: se marcan como cambiadas para que lleguen a todas las apps.
create function public.cartas_marcar_posteriores() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cartas set cambiado_en = clock_timestamp() where creado_en >= (select min(creado_en) from borradas);
  return null;
end $$;
create trigger marcar_borrada after delete on public.cartas referencing old table as borradas
  for each statement execute function public.cartas_marcar_posteriores();

-- LA cuenta: lo unico que dice cuantas cartas hay, tienes, te faltan, tienes a medias y has creado.
create function public.cartas_cuenta(quien uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('total', t, 'tengo', n, 'faltan', t - n, 'casi', m, 'creadas', h) from (select
    (select count(*) from public.cartas) t,
    (select count(*) from public.carta_coleccion k join public.cartas c on c.id = k.carta_id where k.usuario = quien) n,
    (select count(*) from public.carta_casi k join public.cartas c on c.id = k.carta_id where k.usuario = quien
      and not exists (select 1 from public.carta_coleccion m where m.usuario = quien and m.carta_id = c.id)) m,
    (select count(*) from public.cartas where creador = quien) h) x
$$;
revoke execute on function public.cartas_numero(public.cartas), public.cartas_cuenta(uuid), public.cartas_marcar_posteriores()
  from public, anon, authenticated;

create or replace function public.cartas_novedades(desde timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
    'castigo', (select jsonb_build_object('hasta', hasta, 'palabra', palabra) from public.carta_castigos where usuario = yo and hasta > now()),
    'cartas', (select coalesce(jsonb_agg(public.cartas_ficha(c) || jsonb_build_object('origen', k.origen, 'de', k.de, 'conseguida_en', k.creado_en)
        order by k.creado_en desc, c.creado_en desc, c.id desc), '[]')
      from public.carta_coleccion k join public.cartas c on c.id = k.carta_id
      where k.usuario = yo and (desde is null or c.cambiado_en > desde or k.creado_en > desde)),
    'casi', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', k.aciertos,
        'necesarias', c.claves_necesarias, 'palabras', k.palabras, 'fecha', k.creado_en) order by k.creado_en desc, c.id), '[]')
      from public.carta_casi k join public.cartas c on c.id = k.carta_id where k.usuario = yo
        and not exists (select 1 from public.carta_coleccion m where m.usuario = yo and m.carta_id = c.id))
  ) || public.cartas_quedan(yo);
end $$;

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
    order by c.creado_en desc, c.id desc), '[]') from public.cartas c where c.creador = yo);
end $$;

create or replace function public.cartas_revelar(texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  aj public.cartas_ajustes;
  escrito text[] := public.cartas_palabras(left(texto, 300));
  elegida public.cartas; parciales jsonb; nueva boolean := false;
begin
  select * into aj from public.cartas_ajustes;
  if cardinality(escrito) = 0 then raise exception 'Escribe alguna palabra.'; end if;
  if cardinality(escrito) > aj.palabras then raise exception 'Como mucho, % palabras por búsqueda.', aj.palabras; end if;
  perform pg_advisory_xact_lock(73121, hashtext(yo::text)); -- una busqueda a la vez por persona

  create temp table if not exists cartas_aciertos (carta uuid, n integer, hacen_falta integer) on commit delete rows;
  truncate pg_temp.cartas_aciertos;
  insert into pg_temp.cartas_aciertos select * from public.cartas_aciertos_de(yo, escrito);

  select c.* into elegida from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta
    where a.n >= a.hacen_falta order by random() limit 1;
  if elegida.id is not null then
    -- Bloquea la carta: si dos personas la aciertan a la vez, solo una es la primera.
    select * into elegida from public.cartas where id = elegida.id for update;
    if elegida.id is null then raise exception 'Esa carta acaba de desaparecer. Prueba otra vez.'; end if;
    insert into public.carta_coleccion (usuario, carta_id, origen) values (yo, elegida.id, 'descubierta')
      on conflict do nothing;
    if elegida.descubierta_en is null then
      update public.cartas set descubierta_por = yo, descubierta_en = now() where id = elegida.id returning * into elegida;
      if elegida.comunitaria then
        nueva := true;
        insert into public.carta_coleccion (usuario, carta_id, origen, de)
          select id, elegida.id, 'comunitaria', yo from public.usuarios on conflict do nothing;
      end if;
    end if;
    return jsonb_build_object('resultado', 'carta', 'desbloqueada', nueva, 'cuenta', public.cartas_cuenta(yo),
      'carta', public.cartas_ficha(elegida) || jsonb_build_object('origen', 'descubierta', 'de', null, 'conseguida_en', now()));
  end if;

  insert into public.carta_casi as k (usuario, carta_id, aciertos, palabras)
    select yo, carta, n, coalesce(nullif(public.cartas_palabras_utiles(escrito, carta), ''), btrim(left(texto, 300))) from pg_temp.cartas_aciertos
    on conflict (usuario, carta_id) do update
      set aciertos = excluded.aciertos, palabras = excluded.palabras, creado_en = now()
      where excluded.aciertos >= k.aciertos;
  select jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', a.n, 'necesarias', a.hacen_falta)
    order by a.n::numeric / a.hacen_falta desc, c.id) into parciales
    from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta;
  return case when parciales is null then jsonb_build_object('resultado', 'nada')
    else jsonb_build_object('resultado', 'casi', 'parciales', parciales) end;
end $$;

create or replace function public.cartas_tablon() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo(); admin boolean := public.es_admin(); t timestamptz; cta jsonb; completa boolean;
begin
  perform public.cartas_publicar_pistas(yo);
  t := public.cartas_turno();
  cta := public.cartas_cuenta(yo);
  completa := (cta ->> 'total')::integer > 0 and (cta ->> 'faltan')::integer = 0;
  -- Ni rastro de a que carta pertenece cada palabra.
  return jsonb_build_object('turno', t, 'rotacion', (select rotacion from public.cartas_ajustes),
    'proxima', t + make_interval(hours => (select rotacion from public.cartas_ajustes)),
    'cuenta', cta, 'todas', completa, 'ya_tienes', completa,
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

create or replace function public.cartas_guardar(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  cid uuid := (d ->> 'id')::uuid;
  vieja public.cartas;
  aj public.cartas_ajustes;
  claves jsonb := d -> 'claves';
  antes jsonb;
  grupo jsonb; txt text; pal text[]; s jsonb;
  total integer; necesarias integer; i integer := 0; j integer; castigo timestamptz;
  minimos integer[] := '{}'; menor integer; suma integer;
begin
  perform pg_advisory_xact_lock(73120); -- de una en una: la fecha de creacion da el numero
  select * into vieja from public.cartas where id = cid;
  if vieja.id is not null and vieja.creador is distinct from yo then
    raise exception 'Solo puede editarla quien la creó.' using errcode = '42501';
  end if;
  if vieja.id is null then
    select hasta into castigo from public.carta_castigos where usuario = yo and hasta > now();
    if castigo is not null then raise exception 'Ahora mismo no puedes crear cartas.'; end if;
  end if;

  if btrim(coalesce(d ->> 'nombre', '')) = '' then raise exception 'Ponle un nombre a la carta.'; end if;
  if coalesce(d ->> 'foto_url', '') = '' then raise exception 'Falta la foto.'; end if;
  if jsonb_typeof(d -> 'estadisticas') <> 'array' or jsonb_array_length(d -> 'estadisticas') > 4 then
    raise exception 'Como mucho, 4 estadísticas.';
  end if;
  for s in select * from jsonb_array_elements(d -> 'estadisticas') loop
    if char_length(btrim(coalesce(s ->> 'nombre', ''))) not between 1 and 12 or coalesce(s ->> 'valor', '') !~ '^\d{1,3}$'
      or (s ->> 'valor')::integer > 100 then
      raise exception 'Cada estadística lleva un nombre (hasta 12 letras) y un valor de 0 a 100.';
    end if;
  end loop;

  total := case when jsonb_typeof(claves) = 'array' then jsonb_array_length(claves) else 0 end;
  if total not between 1 and 8 then raise exception 'Pon entre 1 y 8 claves.'; end if;
  necesarias := coalesce((d ->> 'claves_necesarias')::integer, total);
  if necesarias not between 1 and total then raise exception 'Revisa cuántas claves hacen falta.'; end if;
  select * into aj from public.cartas_ajustes;
  antes := public.cartas_claves_de(cid);

  insert into public.cartas as c (id, creado_en, creador, nombre, descripcion, foto_url, rareza, estadisticas, fecha, lugar,
    comunitaria, claves_total, claves_necesarias)
  values (cid, clock_timestamp(), yo, btrim(d ->> 'nombre'), btrim(coalesce(d ->> 'descripcion', '')),
    d ->> 'foto_url', d ->> 'rareza',
    (select coalesce(jsonb_agg(jsonb_build_object('nombre', btrim(e ->> 'nombre'), 'valor', (e ->> 'valor')::integer) order by n), '[]')
      from jsonb_array_elements(d -> 'estadisticas') with ordinality x(e, n)),
    coalesce((d ->> 'fecha')::timestamptz, now()), nullif(btrim(d ->> 'lugar'), ''),
    coalesce((d ->> 'comunitaria')::boolean, false), total, necesarias)
  on conflict (id) do update set nombre = excluded.nombre, descripcion = excluded.descripcion, foto_url = excluded.foto_url,
    rareza = excluded.rareza, estadisticas = excluded.estadisticas, fecha = excluded.fecha, lugar = excluded.lugar,
    -- una vez descubierta ya no cambia de tipo
    comunitaria = case when c.descubierta_en is null then excluded.comunitaria else c.comunitaria end,
    claves_total = excluded.claves_total, claves_necesarias = excluded.claves_necesarias;

  delete from public.carta_variantes where carta_id = cid;
  for grupo in select * from jsonb_array_elements(claves) loop
    i := i + 1; j := 0; menor := null;
    if jsonb_typeof(grupo) <> 'array' or jsonb_array_length(grupo) not between 1 and 12 then
      raise exception 'La clave % necesita entre 1 y 12 variantes.', i;
    end if;
    for txt in select btrim(regexp_replace(x, '\s+', ' ', 'g')) from jsonb_array_elements_text(grupo) x loop
      j := j + 1;
      pal := public.cartas_palabras(txt);
      if char_length(txt) > 40 then raise exception '«%» es demasiado larga.', left(txt, 20) || '…'; end if;
      if char_length(regexp_replace(array_to_string(pal, ''), '[^a-z]', '', 'g')) < 3 then
        raise exception '«%» no vale: cada variante necesita al menos 3 letras.', txt;
      end if;
      if cardinality(pal) > aj.palabras then
        raise exception '«%» no cabe en el buscador, que admite % palabras.', txt, aj.palabras;
      end if;
      if exists (select 1 from public.carta_variantes where carta_id = cid and palabras = pal) then
        raise exception '«%» está repetida en la carta.', txt;
      end if;
      insert into public.carta_variantes values (cid, i, j, txt, pal);
      menor := least(menor, cardinality(pal));
    end loop;
    minimos := minimos || menor;
  end loop;
  select sum(m) into suma from (select m from unnest(minimos) m order by m limit necesarias) x;
  if suma > aj.palabras then
    raise exception 'Hacen falta % palabras para acertarla y el buscador solo admite %. Pide menos claves o acórtalas.', suma, aj.palabras;
  end if;

  if vieja.id is null then
    insert into public.carta_coleccion (usuario, carta_id, origen) values (yo, cid, 'creada');
  elsif antes is distinct from public.cartas_claves_de(cid) or vieja.claves_necesarias <> necesarias then
    delete from public.carta_casi where carta_id = cid; -- sus fracciones ya no valen
  end if;
  return cid;
end $$;

-- Limpieza, por si acaso: nada a medias que ya se tenga. Las huerfanas y las repetidas no pueden existir:
-- carta_coleccion y carta_casi tienen clave unica (usuario, carta_id) y se borran en cascada con la carta o la persona.
delete from public.carta_casi k using public.carta_coleccion m where m.usuario = k.usuario and m.carta_id = k.carta_id;

-- El numero guardado dejaba huecos al borrar. Y todas cambian de numero para las apps que ya las tenian.
alter table public.cartas drop column numero;
update public.cartas set cambiado_en = clock_timestamp();
