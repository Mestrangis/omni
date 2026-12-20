-- Puntos de novedad, moderacion y castigos.
-- Dentro de las herramientas el admin pasa a ser uno mas: todo lo que podia hacer con lo ajeno va por las funciones mod_*,
-- que solo le funcionan a el, y queda apuntado en mod_registro.
set check_function_bodies = off;

-- 1. Fuera los permisos de admin de dentro de las herramientas -------------------------------------------------------

create or replace function public.tier_comentario_quitar(c uuid) returns void language plpgsql security definer set search_path = '' as $$
declare k public.tier_comentarios;
begin
  select * into k from public.tier_comentarios where id = c;
  if not found then return; end if;
  perform 1 from public.tier_plantillas where id = k.plantilla_id for update;
  if exists (select 1 from public.tier_comentarios where padre = c) then
    update public.tier_comentarios set borrado = true, autor = null, texto = null, imagen_url = null, elemento_id = null where id = c;
    delete from public.tier_gustos where comentario_id = c;
  else
    delete from public.tier_comentarios where id = c;
    delete from public.tier_comentarios x where x.id = k.padre and x.borrado and not exists (select 1 from public.tier_comentarios y where y.padre = x.id);
  end if;
  update public.tier_plantillas set cambiado_en = now() where id = k.plantilla_id;
end $$;
create function public.porra_ganadores(k public.porras, numero numeric, fecha date, opcion integer, nunca boolean) returns uuid[] language sql stable security definer set search_path = '' as $$
  -- Gana quien acierta la opcion o quien mas se acerca; los empatados ganan todos. En las de fecha, si no ha pasado ganan
  -- solo los de "Nunca"; si ha pasado, "Nunca" pierde siempre (sin distancia no se puede ganar).
  with d as (
    select a.usuario_id, case k.tipo when 'numero' then abs(a.numero - porra_ganadores.numero)
      when 'fecha' then case when a.nunca <> coalesce(porra_ganadores.nunca, false) then null when a.nunca then 0 else abs(a.fecha - porra_ganadores.fecha)::numeric end
      else case when a.opcion = porra_ganadores.opcion then 0 end end as dist
    from public.porra_apuestas a where a.porra_id = k.id)
  select coalesce(array_agg(usuario_id), '{}') from d where dist = (select min(dist) from d)
$$;
create function public.porra_respuesta(k public.porras, numero numeric, fecha date, opcion integer, nunca boolean) returns text language sql stable security definer set search_path = '' as $$
  select case k.tipo when 'numero' then replace(trim_scale(numero)::text, '.', ',') when 'fecha' then case when nunca then 'Nunca' else to_char(fecha, 'DD/MM/YYYY') end else k.opciones[opcion + 1] end
$$;
create function public.porra_dar_resultado(k public.porras, numero numeric, fecha date, opcion integer, nunca boolean) returns uuid[] language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare v_gan uuid[]; v_texto text;
begin
  perform public.porra_valor_valido(k, numero, fecha, opcion, nunca);
  v_gan := public.porra_ganadores(k, numero, fecha, opcion, nunca);
  update public.porras p set estado = 'resuelta', resultado_numero = case when k.tipo = 'numero' then numero end,
    resultado_fecha = case when k.tipo = 'fecha' then fecha end, resultado_opcion = case when k.tipo = 'opcion' then opcion end,
    resultado_nunca = k.tipo = 'fecha' and coalesce(nunca, false),
    ganadores = v_gan, resuelta_en = now(), resuelta_por = auth.uid(), cierre = least(p.cierre, now())
  where p.id = k.id;
  select case cardinality(v_gan) when 0 then 'Ya hay resultado. Esta vez no ha ganado nadie.' when 1 then 'Ya hay resultado. Gana ' || min(u.nombre) || '.'
    else 'Ya hay resultado. Ganan ' || string_agg(u.nombre, ', ' order by u.nombre) || '.' end
    into v_texto from public.usuarios u where u.id = any (v_gan);
  perform public.avisar(public.porra_gente(k.id), 'porras-resultado', k.pregunta, v_texto, '#/porras/' || k.id, k.id);
  return v_gan;
end $$;

CREATE OR REPLACE FUNCTION public.bingo_borrar(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.bingo_partidas where id = p and public.es_miembro() and creador = auth.uid();
  if not found then raise exception 'Solo quien creó la partida puede borrarla.'; end if;
  delete from public.avisos where origen = p;
end $function$;

CREATE OR REPLACE FUNCTION public.bingo_terminar(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x public.bingo_partidas := public.bingo_mia(p);
begin
  if x.creador is distinct from auth.uid() then raise exception 'Solo quien creó la partida puede terminarla.'; end if;
  update public.bingo_partidas set estado = 'terminada', terminada_en = now(), cambios = cambios + 1 where id = p;
end $function$;

CREATE OR REPLACE FUNCTION public.bingo_frases()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with s as (
    select (f.x ->> 'id')::uuid id, count(*) noches, count(*) filter (where p.marcas @> jsonb_build_array(jsonb_build_object('f', f.n - 1))) pasadas
    from public.bingo_partidas p, jsonb_array_elements(p.frases) with ordinality f(x, n) group by 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto, 'autor', e.autor, 'noches', coalesce(s.noches, 0), 'pasadas', coalesce(s.pasadas, 0))
    order by e.creado_en desc, e.id), '[]')
  from public.juegos_entradas e left join s on s.id = e.id
  where e.bote = 'bingo' and public.es_miembro() and e.autor = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION public.bingo_crear(nombre text, jugadores uuid[], lado integer, diagonales boolean DEFAULT false, elegidas uuid[] DEFAULT NULL::uuid[], resto boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
  yo uuid := auth.uid(); n integer := lado * lado;
  j uuid[]; candidatas uuid[]; baraja uuid[]; usadas uuid[]; mano uuid[]; manos jsonb := '{}'; u uuid; nueva uuid; hechos text[] := '{}'; firma text;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  nombre := regexp_replace(btrim(coalesce(nombre, '')), '\s+', ' ', 'g');
  if char_length(nombre) not between 1 and 40 then raise exception 'Ponle un nombre a la partida (máximo 40 letras).'; end if;
  if lado is null or lado not in (4, 5) then raise exception 'El cartón es de 4×4 o de 5×5.'; end if;
  select array_agg(x.id order by x.id = yo desc, x.nombre) into j from public.usuarios x where x.activo and (x.id = any (jugadores) or x.id = yo);
  if cardinality(j) < 2 then raise exception 'Elige al menos a otra persona.'; end if;

  select array_agg(e.id) into candidatas from public.juegos_entradas e where e.bote = 'bingo'
    and (elegidas is null or e.id = any (elegidas) and e.autor = yo or resto and not coalesce(e.autor = yo, false));
  if coalesce(cardinality(candidatas), 0) < n then
    raise exception 'Para un cartón de %×% hacen falta al menos % frases y hay %.', lado, lado, n, coalesce(cardinality(candidatas), 0);
  end if;
  -- Las que acaban de salir pesan casi nada ("al fondo del bote").
  baraja := array(select e.id from public.juegos_entradas e where e.id = any (candidatas)
    order by -ln(1 - random()) / public.juegos_peso(e.ultima_vez) limit ceil(n * 1.5)::int);
  foreach u in array j loop
    loop
      mano := array(select x from unnest(baraja) x order by random() limit n);
      firma := array_to_string(mano, ',');
      exit when firma <> all (hechos);
    end loop;
    hechos := hechos || firma;
    manos := manos || jsonb_build_object(u::text, to_jsonb(mano));
  end loop;
  -- Las que no le han tocado a nadie no entran en juego.
  usadas := array(select x from unnest(baraja) x where exists (select 1 from jsonb_each(manos) m where m.value ? x::text) order by random());
  update public.juegos_entradas e set ultima_vez = now(), veces = e.veces + 1 where e.id = any (usadas);

  insert into public.bingo_partidas (nombre, creador, lado, diagonales, jugadores, frases, cartones) values (nombre, yo, lado, coalesce(diagonales, false), j,
    (select jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto) order by x.n) from unnest(usadas) with ordinality x(id, n) join public.juegos_entradas e on e.id = x.id),
    (select jsonb_object_agg(m.key, (select jsonb_agg(array_position(usadas, c.f::uuid) - 1 order by c.n) from jsonb_array_elements_text(m.value) with ordinality c(f, n))) from jsonb_each(manos) m))
    returning id into nueva;
  perform public.avisar(j, 'bingo-invita', nombre, (select x.nombre from public.usuarios x where x.id = yo) || ' te ha repartido un cartón de bingo', '#/bingo/' || nueva, nueva);
  return nueva;
end $function$;

CREATE OR REPLACE FUNCTION public.cartas_tablon()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare yo uuid := public.cartas_yo(); t timestamptz; cta jsonb; completa boolean;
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
      order by p.turno desc, p.id), '[]')
    from (select * from public.carta_pistas q
      where q.usuario = yo or (q.usuario is null and q.turno < t
        and not exists (select 1 from public.carta_coleccion m where m.carta_id = q.carta_id and m.usuario = yo))
      order by turno desc limit 200) p
    join public.cartas c on c.id = p.carta_id
    left join public.carta_coleccion k on k.carta_id = p.carta_id and k.usuario = yo));
end $function$;

CREATE OR REPLACE FUNCTION public.cartas_tienen(c uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare yo uuid := public.cartas_yo();
begin
  if not exists (select 1 from public.carta_coleccion k where k.carta_id = c and k.usuario = yo) then
    raise exception 'Esta carta no está en tu colección.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'tienen', (select coalesce(jsonb_agg(jsonb_build_object('usuario', x.usuario, 'como', x.como, 'de', x.de, 'fecha', x.creado_en)
        order by array_position(array['creada', 'primera'], x.como), x.creado_en, x.usuario), '[]')
      from (select k.usuario, k.creado_en, case when k.origen = 'regalada' and k.usuario is distinct from z.creador then k.de end de,
          case when k.usuario = z.creador then 'creada' when k.usuario = z.descubierta_por then 'primera' else k.origen end como
        from public.carta_coleccion k join public.cartas z on z.id = k.carta_id join public.usuarios u on u.id = k.usuario and u.activo
        where k.carta_id = c) x),
    'faltan', (select coalesce(jsonb_agg(u.id order by lower(u.nombre)), '[]') from public.usuarios u
      where u.activo and not exists (select 1 from public.carta_coleccion k where k.carta_id = c and k.usuario = u.id)));
end $function$;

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
    'casi', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', k.aciertos,
        'necesarias', c.claves_necesarias, 'palabras', k.palabras, 'fecha', k.creado_en) order by k.creado_en desc, c.id), '[]')
      from public.carta_casi k join public.cartas c on c.id = k.carta_id where k.usuario = yo
        and not exists (select 1 from public.carta_coleccion m where m.usuario = yo and m.carta_id = c.id))
  ) || public.cartas_quedan(yo);
end $function$;

CREATE OR REPLACE FUNCTION public.cartas_guardar(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  yo uuid := public.cartas_yo();
  cid uuid := (d ->> 'id')::uuid;
  vieja public.cartas;
  aj public.cartas_ajustes;
  claves jsonb := d -> 'claves';
  antes jsonb;
  grupo jsonb; txt text; pal text[]; s jsonb;
  total integer; necesarias integer; i integer := 0; j integer;
  minimos integer[] := '{}'; menor integer; suma integer;
begin
  perform pg_advisory_xact_lock(73120); -- de una en una: la fecha de creacion da el numero
  select * into vieja from public.cartas where id = cid;
  if vieja.id is not null and vieja.creador is distinct from yo then
    raise exception 'Solo puede editarla quien la creó.' using errcode = '42501';
  end if;
  if vieja.id is null then
    perform public.castigo_mirar('cartas');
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
end $function$;

CREATE OR REPLACE FUNCTION public.contador_compite(c uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.contadores k where k.id = c and k.tipo = 'competicion' and public.contador_ve(c)
    and (k.creador = auth.uid()
      or exists (select 1 from public.contador_participantes p where p.contador_id = c and p.usuario_id = auth.uid())))
$function$;

CREATE OR REPLACE FUNCTION public.contador_gestiona(c uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.contadores k where k.id = c and public.es_miembro()
    and k.creador = auth.uid())
$function$;

CREATE OR REPLACE FUNCTION public.contador_suma(c uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.contadores k where k.id = c and public.es_miembro()
    and (k.creador = auth.uid()
      or (k.visibilidad = 'grupo' and k.grupo_permiso = 'sumar')
      or (k.visibilidad = 'personas' and public.contador_permiso_propio(c) = 'sumar')))
$function$;

CREATE OR REPLACE FUNCTION public.contador_ve(c uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.contadores k where k.id = c and public.es_miembro()
    and (k.creador = auth.uid() or k.visibilidad = 'grupo'
      or (k.visibilidad = 'personas' and public.contador_permiso_propio(c) is not null)))
$function$;

CREATE OR REPLACE FUNCTION public.contador_ve_persona(c uuid, u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.contadores k join public.usuarios x on x.id = u and x.activo where k.id = c
    and (k.creador = u or k.visibilidad = 'grupo'
      or (k.visibilidad = 'personas' and exists (select 1 from public.contador_miembros m where m.contador_id = c and m.usuario_id = u))))
$function$;

CREATE OR REPLACE FUNCTION public.cuentas_gasto_borrar(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.cuentas_gastos;
begin
  select * into k from public.cuentas_gastos where id = p;
  if not found or not public.cuentas_ve(k.grupo_id) then raise exception 'Este gasto ya no existe.'; end if;
  if k.creador is distinct from auth.uid() then
    raise exception 'Solo quien lo añadió puede borrarlo.' using errcode = '42501';
  end if;
  update public.cuentas_grupos set cambiado_en = now() where id = k.grupo_id;
  delete from public.cuentas_gastos where id = p;
  delete from public.avisos where detalle = p;
end $function$;

CREATE OR REPLACE FUNCTION public.cuentas_pago_borrar(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.cuentas_pagos;
begin
  select * into k from public.cuentas_pagos where id = p;
  if not found or not public.cuentas_ve(k.grupo_id) then raise exception 'Este pago ya no existe.'; end if;
  if k.por is distinct from auth.uid() then
    raise exception 'Solo quien lo marcó puede deshacerlo.' using errcode = '42501';
  end if;
  update public.cuentas_grupos set cambiado_en = now() where id = k.grupo_id;
  delete from public.cuentas_pagos where id = p;
  delete from public.avisos where detalle = p;
end $function$;

CREATE OR REPLACE FUNCTION public.cuentas_gasto_guardar(g uuid, d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    if not exists (select 1 from public.cuentas_gastos where id = v_id and creador = yo) then
      raise exception 'Solo quien lo añadió puede cambiarlo.' using errcode = '42501';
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
end $function$;

CREATE OR REPLACE FUNCTION public.cuentas_gestiona(g uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.cuentas_ve(g) and exists (select 1 from public.cuentas_grupos k where k.id = g
    and (k.creador = auth.uid() or k.creador is null))
$function$;

CREATE OR REPLACE FUNCTION public.cuentas_grupo_borrar(g uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.cuentas_ve(g) then raise exception 'Este grupo no existe o no estás en él.'; end if;
  if not public.cuentas_gestiona(g) then raise exception 'Solo quien creó el grupo puede borrarlo.' using errcode = '42501'; end if;
  delete from public.cuentas_grupos where id = g;
  delete from public.avisos where origen = g;
end $function$;

CREATE OR REPLACE FUNCTION public.cuentas_grupo_guardar(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    if not public.cuentas_gestiona(g) then raise exception 'Solo quien creó el grupo puede cambiarlo.' using errcode = '42501'; end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.entradas_antes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.contadores; delta integer := 0; suyo integer;
begin
  new.autor := auth.uid();
  new.texto := nullif(btrim(new.texto), '');
  select * into c from public.contadores where id = new.contador_id for update;
  if not found then raise exception 'No existe el marcador'; end if;
  new.creado_en := clock_timestamp();

  if c.tipo = 'competicion' then
    -- Solo se suma; para corregir se quita un +1 (asi la noche y el historico siempre cuadran).
    if new.tipo not in ('suma', 'nota') then raise exception 'En una competicion solo se suma; para corregir, quita un +1'; end if;
    new.para := coalesce(new.para, new.autor);
    if new.para is distinct from new.autor and c.creador is distinct from new.autor then
      raise exception 'Solo puedes sumarte a ti.' using errcode = '42501';
    end if;
    if new.tipo = 'nota' then
      if new.texto is null and new.imagen_url is null then raise exception 'La nota esta vacia'; end if;
    else
      if not exists (select 1 from public.contador_participantes where contador_id = c.id and usuario_id = new.para) then
        raise exception 'No participa en esta competicion.' using errcode = '42501';
      end if;
      delta := 1;
      select count(*)::integer + 1 into new.valor from public.contador_entradas
        where contador_id = c.id and para = new.para and tipo = 'suma';
      new.periodo := public.competicion_periodo(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.creado_en);
      new.periodo_fin := public.competicion_fin(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.periodo);
    end if;
    update public.contadores set valor = c.valor + delta, ultima_en = new.creado_en where id = c.id;
    return new;
  end if;
  new.para := null;

  if new.tipo in ('suma', 'resta') then
    if c.tipo <> 'contador' then raise exception 'Solo se suma en los contadores'; end if;
    delta := case new.tipo when 'suma' then 1 else -1 end;
    if c.valor + delta < 0 then raise exception 'El contador ya esta a cero'; end if;
    new.valor := c.valor + delta;
  elsif new.tipo = 'reinicio' then
    if c.tipo <> 'tiempo' then raise exception 'Solo se reinicia el tiempo'; end if;
    if c.desde > new.creado_en then raise exception 'La racha aun no ha empezado'; end if;
    new.racha_desde := c.desde;
    new.racha_segundos := floor(extract(epoch from new.creado_en - c.desde));
    new.es_record := new.racha_segundos > coalesce(c.record_segundos, -1);
    c.desde := new.creado_en;
    c.record_segundos := greatest(coalesce(c.record_segundos, 0), new.racha_segundos);
  else
    if new.texto is null and new.imagen_url is null then raise exception 'La nota esta vacia'; end if;
  end if;

  update public.contadores set valor = c.valor + delta, desde = c.desde,
    record_segundos = c.record_segundos, ultima_en = new.creado_en where id = c.id;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.juegos_quitar(e uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.juegos_entradas where id = e and autor = auth.uid() and public.es_miembro()
$function$;

CREATE OR REPLACE FUNCTION public.piques_juego_borrar(j uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.piques_juegos where id = j and public.es_miembro() and creador = auth.uid();
  if not found then raise exception 'Solo puede borrarlo quien lo creó.'; end if;
  delete from public.avisos where origen = j;
end $function$;

CREATE OR REPLACE FUNCTION public.piques_juego_guardar(id uuid, d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      where x.id = r and x.creador = auth.uid();
    if not found then raise exception 'Solo puede editarlo quien lo creó.'; end if;
  end if;
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.piques_puede(x piques_duelos)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.es_miembro() and (coalesce(x.autor = auth.uid(), false) and x.creado_en > now() - interval '24 hours')
$function$;

CREATE OR REPLACE FUNCTION public.porras_borrar(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.porras;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() then
    raise exception 'Solo quien la creó puede borrarla.' using errcode = '42501';
  end if;
  delete from public.porras where id = p;
end $function$;

CREATE OR REPLACE FUNCTION public.porras_cancelar(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.porras;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() then
    raise exception 'Solo quien la creó puede cancelarla.' using errcode = '42501';
  end if;
  if k.estado <> 'abierta' then raise exception 'Esta porra ya está %.', k.estado; end if;
  update public.porras set estado = 'cancelada', cierre = least(cierre, now()), resuelta_en = now(), resuelta_por = auth.uid() where id = p;
end $function$;

CREATE OR REPLACE FUNCTION public.porras_editar_datos(p uuid, d jsonb, borrar_apuestas boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  k public.porras;
  v_tipo text := coalesce(d ->> 'tipo', '');
  v_ops text[] := '{}';
  v_cierre timestamptz := (d ->> 'cierre')::timestamptz;
  abierta boolean;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() then
    raise exception 'Solo quien la creó puede editarla.' using errcode = '42501';
  end if;
  abierta := k.estado = 'abierta' and k.cierre > now();
  if char_length(btrim(coalesce(d ->> 'pregunta', ''))) < 3 then raise exception 'Escribe la pregunta.'; end if;
  if v_tipo = '' then v_tipo := k.tipo; end if;
  if v_tipo not in ('numero', 'fecha', 'opcion') then raise exception 'Elige el tipo de respuesta.'; end if;
  if v_tipo = 'opcion' then
    if d ? 'opciones' then
      select coalesce(array_agg(t order by n), '{}') into v_ops from (
        select btrim(x) as t, min(n) as n from jsonb_array_elements_text(d -> 'opciones') with ordinality as o(x, n)
        where btrim(x) <> '' group by btrim(x)) s;
    else v_ops := k.opciones; end if;
    if cardinality(v_ops) not between 2 and 60 then raise exception 'Pon entre 2 y 60 opciones distintas.'; end if;
    if exists (select 1 from unnest(v_ops) t where char_length(t) > 60) then raise exception 'Cada opción, 60 letras como mucho.'; end if;
  end if;
  if v_tipo <> k.tipo or v_ops is distinct from k.opciones then
    if not abierta then raise exception 'La porra ya ha cerrado: el tipo de respuesta y las opciones ya no se pueden cambiar.'; end if;
    if k.apuestas > 0 then
      if not coalesce(borrar_apuestas, false) then return jsonb_build_object('estado', 'hay_apuestas', 'apuestas', k.apuestas); end if;
      delete from public.porra_apuestas where porra_id = p;
    end if;
  end if;
  if v_cierre is not null and v_cierre is distinct from k.cierre then
    if not abierta then raise exception 'La porra ya ha cerrado: la fecha límite ya no se puede cambiar.'; end if;
    if v_cierre < now() + interval '1 minute' then raise exception 'La fecha límite tiene que ser futura.'; end if;
  else v_cierre := k.cierre; end if;
  update public.porras set pregunta = btrim(d ->> 'pregunta'), descripcion = btrim(coalesce(d ->> 'descripcion', '')),
    imagen_url = nullif(d ->> 'imagen_url', ''), tipo = v_tipo, opciones = v_ops, cierre = v_cierre,
    apuestas = (select count(*) from public.porra_apuestas where porra_id = p)
  where id = p;
  return jsonb_build_object('estado', 'guardada');
end $function$;

CREATE OR REPLACE FUNCTION public.porras_resolver(p uuid, numero numeric DEFAULT NULL::numeric, fecha date DEFAULT NULL::date, opcion integer DEFAULT NULL::integer, nunca boolean DEFAULT false)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare k public.porras;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() then
    raise exception 'Solo quien la creó puede poner el resultado.' using errcode = '42501';
  end if;
  if k.estado <> 'abierta' then raise exception 'Esta porra ya está %.', k.estado; end if;
  return public.porra_dar_resultado(k, numero, fecha, opcion, nunca);
end $function$;

CREATE OR REPLACE FUNCTION public.tier_gestiona(p uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.tier_ve(p) and (exists (select 1 from public.tier_plantillas t where t.id = p and t.creador = auth.uid()))
$function$;

CREATE OR REPLACE FUNCTION public.tier_borrar(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.tier_gestiona(p) then raise exception 'Solo quien la creó puede borrarla.' using errcode = '42501'; end if;
  delete from public.tier_plantillas where id = p;
  delete from public.avisos where origen = p;
end $function$;

CREATE OR REPLACE FUNCTION public.tier_elemento_borrar(e uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.tier_elementos;
begin
  select * into k from public.tier_elementos where id = e;
  if not found or not public.tier_ve(k.plantilla_id) then return; end if;
  perform 1 from public.tier_plantillas where id = k.plantilla_id for update;
  if k.autor is distinct from auth.uid() and not public.tier_gestiona(k.plantilla_id) then raise exception 'Solo quien lo añadió puede quitarlo.' using errcode = '42501'; end if;
  if not public.tier_gestiona(k.plantilla_id) and public.tier_votado(e) then raise exception 'Ya lo ha votado alguien: solo puede quitarlo quien creó la tier list.' using errcode = '42501'; end if;
  if (select count(*) from public.tier_elementos where plantilla_id = k.plantilla_id) <= 2 then raise exception 'Tiene que haber al menos dos elementos.'; end if;
  delete from public.tier_elementos where id = e;
  update public.tier_plantillas set cambiado_en = now() where id = k.plantilla_id;
end $function$;

CREATE OR REPLACE FUNCTION public.tier_guardar(d jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  yo uuid := auth.uid(); p uuid := (d ->> 'id')::uuid; v_titulo text := btrim(coalesce(d ->> 'titulo', ''));
  v_vis text := coalesce(d ->> 'visibilidad', 'grupo'); v_abierta boolean := coalesce((d ->> 'abierta')::boolean, true);
  v_desc text := nullif(btrim(coalesce(d ->> 'descripcion', '')), '');
  v_cierra timestamptz := (d ->> 'cierra_en')::timestamptz; v_ver text := d ->> 'ver_otros';
  antes uuid[] := '{}'; ahora uuid[]; quedan uuid[] := '{}'; x jsonb; k integer; v_id uuid; v_creador uuid := yo;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if char_length(v_titulo) not between 2 and 80 then raise exception 'Ponle un título.'; end if;
  if char_length(v_desc) > 500 then raise exception 'La descripción es demasiado larga.'; end if;
  if v_vis not in ('grupo', 'personas') then raise exception 'La visibilidad no es válida.'; end if;
  if coalesce(jsonb_typeof(d -> 'niveles'), '') <> 'array' or jsonb_array_length(d -> 'niveles') not between 2 and 12 then raise exception 'Tiene que haber entre 2 y 12 tiers.'; end if;
  if p is not null then
    select creador, case when d ? 'cierra_en' then v_cierra else cierra_en end, coalesce(v_ver, ver_otros) into v_creador, v_cierra, v_ver
      from public.tier_plantillas where id = p for update;
    if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
    if not public.tier_gestiona(p) then raise exception 'Solo quien la creó puede cambiarla.' using errcode = '42501'; end if;
  elsif v_cierra <= now() then raise exception 'La fecha de cierre ya ha pasado.';
  end if;
  v_ver := coalesce(v_ver, 'votar');
  if v_ver not in ('votar', 'cierre', 'siempre') then raise exception 'La visibilidad no es válida.'; end if;
  if v_ver = 'cierre' and v_cierra is null then raise exception 'Para que se vea al cerrar, pon una fecha de cierre.'; end if;
  if p is null then
    insert into public.tier_plantillas (creador, titulo, descripcion, visibilidad, abierta, cierra_en, ver_otros)
      values (yo, v_titulo, v_desc, v_vis, v_abierta, v_cierra, v_ver) returning id into p;
  else
    select coalesce(array_agg(id), '{}') into antes from public.usuarios where public.tier_puede(p, id);
    update public.tier_plantillas set titulo = v_titulo, descripcion = v_desc, visibilidad = v_vis, abierta = v_abierta, cierra_en = v_cierra, ver_otros = v_ver, cambiado_en = now() where id = p;
    delete from public.tier_miembros where plantilla_id = p;
  end if;
  if v_vis = 'personas' then
    insert into public.tier_miembros (plantilla_id, usuario_id) select p, u.id from public.usuarios u
      where u.id in (select m::uuid from jsonb_array_elements_text(coalesce(d -> 'miembros', '[]')) m) and u.id is distinct from v_creador;
    if not exists (select 1 from public.tier_miembros where plantilla_id = p) then raise exception 'Elige al menos a otra persona.'; end if;
  end if;

  for x, k in select a.value, a.ordinality::integer - 1 from jsonb_array_elements(d -> 'niveles') with ordinality a loop
    if char_length(btrim(coalesce(x ->> 'nombre', ''))) not between 1 and 20 then raise exception 'Cada tier necesita un nombre de 20 letras como mucho.'; end if;
    if char_length(x ->> 'descripcion') > 60 then raise exception 'La descripción de una tier es demasiado larga.'; end if;
    v_id := null;
    if x ->> 'id' is not null then
      update public.tier_niveles set nombre = btrim(x ->> 'nombre'), color = x ->> 'color', orden = k,
          descripcion = case when x ? 'descripcion' then nullif(btrim(x ->> 'descripcion'), '') else descripcion end
        where id = (x ->> 'id')::uuid and plantilla_id = p returning id into v_id;
    end if;
    if v_id is null then
      insert into public.tier_niveles (plantilla_id, nombre, color, orden, descripcion) values (p, btrim(x ->> 'nombre'), x ->> 'color', k, nullif(btrim(x ->> 'descripcion'), '')) returning id into v_id;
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
end $function$;

CREATE OR REPLACE FUNCTION public.tier_comentario_borrar(c uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.tier_comentarios;
begin
  select * into k from public.tier_comentarios where id = c;
  if not found or k.borrado or not public.tier_ve(k.plantilla_id) then return; end if;
  if k.autor is distinct from auth.uid() then raise exception 'Solo puedes borrar tus comentarios.' using errcode = '42501'; end if;
  perform public.tier_comentario_quitar(c);
end $function$;

CREATE OR REPLACE FUNCTION public.tier_comentar(p uuid, texto text, imagen text DEFAULT NULL::text, padre uuid DEFAULT NULL::uuid, elemento uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare t text := nullif(btrim(coalesce(texto, '')), ''); raiz uuid;
begin
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if not public.tier_ve_comentarios(p) then raise exception 'Envía tu versión para poder comentar.' using errcode = '42501'; end if;
  if (t is null and imagen is null) or char_length(t) > 1000 then raise exception 'Escribe un comentario de 1000 letras como mucho.'; end if;
  if padre is not null then -- las respuestas van todas debajo del primero
    select coalesce(c.padre, c.id) into raiz from public.tier_comentarios c where c.id = padre and c.plantilla_id = p;
    if raiz is null then raise exception 'Ese comentario ya no existe.'; end if;
  end if;
  insert into public.tier_comentarios (plantilla_id, autor, texto, imagen_url, padre, elemento_id, responde)
    values (p, auth.uid(), t, imagen, raiz, (select e.id from public.tier_elementos e where e.id = elemento and e.plantilla_id = p),
      (select c.autor from public.tier_comentarios c where c.id = padre));
  update public.tier_plantillas x set cambiado_en = now() where x.id = p;
  perform public.tier_avisar_comentario(p, t, raiz, padre);
end $function$;

CREATE OR REPLACE FUNCTION public.juegos_fusionar(queda uuid, quita uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q public.juegos_entradas;
begin
  perform public.mod_admin();
  delete from public.juegos_entradas where id = quita and id <> queda
    and bote = (select bote from public.juegos_entradas where id = queda) returning * into q;
  if not found then raise exception 'No se pueden fusionar esas dos.'; end if;
  update public.juegos_entradas set veces = veces + q.veces, ultima_vez = greatest(ultima_vez, q.ultima_vez) where id = queda;
  perform public.mod_apuntar('fusionar', 'bote', queda, (select texto from public.juegos_entradas where id = queda), q.autor, 'Se quita «' || q.texto || '»');
end $function$;

CREATE OR REPLACE FUNCTION public.cartas_borrar(c uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare yo uuid := public.cartas_yo();
begin
  if not exists (select 1 from public.cartas where id = c and creador = yo) then
    raise exception 'Solo puede borrarla quien la creó.' using errcode = '42501';
  end if;
  if exists (select 1 from public.carta_coleccion where carta_id = c and usuario <> yo) then
    raise exception 'Ya la tiene más gente y no se puede borrar. Pídeselo al admin.';
  end if;
  delete from public.cartas where id = c;
end $function$;

alter policy "borrar listas" on public.azar_listas using (creador = (select auth.uid()) and (select public.es_miembro()));
alter policy "editar listas" on public.azar_listas using (creador = (select auth.uid()) and (select public.es_miembro())) with check (creador = (select auth.uid()) and (select public.es_miembro()));
alter policy "ver contadores" on public.contadores using ((select public.es_miembro()) and (creador = (select auth.uid()) or visibilidad = 'grupo' or (visibilidad = 'personas' and public.contador_permiso_propio(id) is not null)));
alter policy "borrar contadores" on public.contadores using ((select public.es_miembro()) and creador = (select auth.uid()));
alter policy "editar contadores" on public.contadores using ((select public.es_miembro()) and creador = (select auth.uid())) with check ((select public.es_miembro()) and creador = (select auth.uid()));
alter policy "cada uno ve lo suyo y el admin todo" on public.juegos_entradas using (autor = (select auth.uid()) and (select public.es_miembro()));
alter policy "cada uno ve lo suyo y el admin todo" on public.juegos_entradas rename to "cada uno ve lo suyo";

-- 2. Castigos: en todas las herramientas o en una -------------------------------------------------------------------
create table public.castigos (
  usuario uuid not null references public.usuarios (id) on delete cascade,
  herramienta text not null check (herramienta in ('todas', 'contadores', 'cartas', 'azar', 'porras', 'cuentas', 'tierlists', 'juegos', 'bingo', 'piques', 'capsulas')),
  hasta timestamptz not null,
  motivo text check (char_length(motivo) <= 120),
  creado_en timestamptz not null default now(),
  primary key (usuario, herramienta)
);
alter table public.castigos enable row level security;
revoke all on public.castigos from public, anon, authenticated;
insert into public.castigos (usuario, herramienta, hasta, motivo)
  select usuario, 'cartas', hasta, nullif('Por la pista «' || coalesce(palabra, '') || '»', 'Por la pista «»') from public.carta_castigos where hasta > now();
drop table public.carta_castigos;
create trigger pulso after insert or update or delete on public.castigos for each statement execute function public.cartas_pulsar();

-- El castigo en vigor que mas dura para esta persona en esta herramienta.
create function public.castigo_de(u uuid, h text) returns public.castigos language sql stable security definer set search_path = '' as $$
  select c from public.castigos c where c.usuario = u and c.herramienta in (h, 'todas') and c.hasta > now() order by c.hasta desc limit 1
$$;
create function public.castigo_mirar(h text) returns void language plpgsql stable security definer set search_path = '' as $$
declare k public.castigos := public.castigo_de(auth.uid(), h);
begin
  if k.usuario is null then return; end if;
  raise exception 'No puedes crear nada % hasta el %.', case when k.herramienta = 'todas' then 'en Putedex' else 'aquí' end,
    to_char(k.hasta at time zone 'Europe/Madrid', 'DD/MM/YYYY "a las" HH24:MI');
end $$;
create function public.castigo_frena() returns trigger language plpgsql security definer set search_path = '' as $$
declare h text := tg_argv[0];
begin
  if tg_table_name = 'juegos_entradas' then h := case when to_jsonb(new) ->> 'bote' = 'bingo' then 'bingo' else 'juegos' end; end if;
  -- Sumar no es crear: en las entradas de un contador solo cuentan el texto y la foto.
  if tg_table_name = 'contador_entradas' then
    if coalesce(to_jsonb(new) ->> 'texto', to_jsonb(new) ->> 'imagen_url') is null then return new; end if;
    if tg_op = 'UPDATE' and to_jsonb(new) -> 'texto' is not distinct from to_jsonb(old) -> 'texto' and to_jsonb(new) -> 'imagen_url' is not distinct from to_jsonb(old) -> 'imagen_url' then return new; end if;
  end if;
  perform public.castigo_mirar(h);
  return new;
end $$;
do $$ declare x text[]; begin
  foreach x slice 1 in array array[['contadores', 'contadores'], ['contador_entradas', 'contadores'], ['azar_listas', 'azar'], ['porras', 'porras'], ['cuentas_grupos', 'cuentas'],
    ['cuentas_gastos', 'cuentas'], ['tier_plantillas', 'tierlists'], ['tier_elementos', 'tierlists'], ['tier_comentarios', 'tierlists'], ['juegos_entradas', 'juegos'],
    ['juegos_salas', 'juegos'], ['bingo_partidas', 'bingo'], ['piques_juegos', 'piques'], ['piques_duelos', 'piques'], ['capsulas', 'capsulas']] loop
    execute format('create trigger castigo before insert%s on public.%I for each row execute function public.castigo_frena(%L)',
      case when x[1] = 'contador_entradas' then ' or update of texto, imagen_url' else '' end, x[1], x[2]);
  end loop;
end $$;

-- 3. Novedades: un punto por herramienta, desde la ultima visita de cada uno -----------------------------------------
create table public.visitas (
  usuario uuid not null references public.usuarios (id) on delete cascade,
  herramienta text not null check (char_length(herramienta) <= 20),
  en timestamptz not null default now(),
  primary key (usuario, herramienta)
);
alter table public.visitas enable row level security;
revoke all on public.visitas from public, anon, authenticated;
-- Lo de antes de hoy no es nuevo.
insert into public.visitas (usuario, herramienta) select u.id, h from public.usuarios u,
  unnest(array['contadores', 'cartas', 'porras', 'cuentas', 'tierlists', 'juegos', 'bingo', 'piques', 'capsulas']) h;

alter table public.contador_participantes add column por uuid;
alter table public.contador_participantes alter column por set default auth.uid();
alter table public.cuentas_miembros add column desde timestamptz, add column por uuid;
alter table public.cuentas_miembros alter column desde set default now(), alter column por set default auth.uid();
alter table public.tier_comentarios add column responde uuid; -- a quien contesta

-- id: lo que se abre; en: de donde cuelga. "que" dice de que se trata. Nunca lo propio ni nada que no se pueda ver, y de las
-- cartas por descubrir solo que las hay.
create function public.novedades_mias() returns table (herramienta text, que text, id uuid, en uuid) language sql stable security definer set search_path = '' as $$
  with yo as (select u.id, u.creado_en from public.usuarios u where u.id = auth.uid() and u.activo),
  v as (select h, coalesce((select x.en from public.visitas x where x.usuario = yo.id and x.herramienta = h), yo.creado_en) t
    from yo, unnest(array['contadores', 'cartas', 'porras', 'cuentas', 'tierlists', 'juegos', 'bingo', 'piques', 'capsulas']) h),
  t as (select max(v.t) filter (where h = 'contadores') cnt, max(v.t) filter (where h = 'cartas') car, max(v.t) filter (where h = 'porras') por, max(v.t) filter (where h = 'cuentas') cue,
    max(v.t) filter (where h = 'tierlists') tie, max(v.t) filter (where h = 'juegos') jue, max(v.t) filter (where h = 'bingo') bin, max(v.t) filter (where h = 'piques') piq, max(v.t) filter (where h = 'capsulas') cap from v)
  select 'contadores', 'contador', k.id, null::uuid from yo, t, public.contadores k
    where k.creado_en > t.cnt and k.creador <> yo.id and not k.archivado and public.contador_ve(k.id)
  union all select 'contadores', 'competicion', k.id, null from yo, t, public.contador_participantes p join public.contadores k on k.id = p.contador_id
    where p.usuario_id = yo.id and p.unido_en > t.cnt and p.por <> yo.id and not k.archivado and public.contador_ve(k.id)
  union all select 'cartas', k.origen, k.carta_id, null from yo, t, public.carta_coleccion k
    where k.usuario = yo.id and k.creado_en > t.car and (k.origen = 'comunitaria' or (k.origen = 'regalada' and k.de is distinct from yo.id))
  union all (select 'cartas', 'por_descubrir', null, null from yo, t, public.cartas c
    where c.creado_en > t.car and c.creador <> yo.id and not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = yo.id) limit 1)
  union all select 'porras', case when p.estado = 'resuelta' then 'resuelta' when p.creado_en > t.por then 'nueva' else 'cierra' end, p.id, null from yo, t, public.porras p
    where public.porra_ve(p.id) and ((p.estado = 'resuelta' and p.resuelta_en > t.por and p.resuelta_por is distinct from yo.id)
      or (p.estado = 'abierta' and p.cierre > now() and not (yo.id = any (p.apostadores))
        and ((p.creado_en > t.por and p.creador is distinct from yo.id) or (p.cierre <= now() + interval '2 hours' and p.cierre - interval '2 hours' > t.por))))
  union all select 'tierlists', 'plantilla', p.id, null from yo, t, public.tier_plantillas p where p.creado_en > t.tie and p.creador <> yo.id and public.tier_ve(p.id)
  union all select 'tierlists', 'comentario', c.id, c.plantilla_id from yo, t, public.tier_comentarios c join public.tier_plantillas p on p.id = c.plantilla_id
    where c.creado_en > t.tie and not c.borrado and c.autor is distinct from yo.id and public.tier_ve(p.id)
      and (p.creador = yo.id or c.responde = yo.id or exists (select 1 from public.tier_comentarios r where r.id = c.padre and r.autor = yo.id))
  union all select 'juegos', 'sala', s.id, null from yo, t, public.juegos_salas s
    where s.creada_en > t.jue and yo.id = any (s.jugadores) and not (yo.id = any (s.dentro)) and s.creador <> yo.id and s.estado <> 'cerrada' and s.actualizada_en > now() - interval '6 hours'
  union all select 'bingo', 'partida', b.id, null from yo, t, public.bingo_partidas b where b.creada_en > t.bin and yo.id = any (b.jugadores) and b.creador is distinct from yo.id and b.estado = 'abierta'
  union all select 'piques', 'duelo', d.id, d.juego from yo, t, public.piques_duelos d where d.creado_en > t.piq and yo.id = any (d.a || d.b) and d.autor is distinct from yo.id
  union all select 'cuentas', 'grupo', m.grupo_id, null from yo, t, public.cuentas_miembros m where m.usuario_id = yo.id and m.desde > t.cue and m.por <> yo.id
  union all select 'cuentas', 'gasto', g.id, g.grupo_id from yo, t, public.cuentas_gastos g where g.creado_en > t.cue and g.creador is distinct from yo.id and public.cuentas_ve(g.grupo_id)
    and (g.pagador = yo.id or exists (select 1 from public.cuentas_reparto r where r.gasto_id = g.id and r.usuario_id = yo.id))
  union all select 'cuentas', 'pago', g.id, g.grupo_id from yo, t, public.cuentas_pagos g where g.creado_en > t.cue and g.por is distinct from yo.id and yo.id in (g.de, g.a) and public.cuentas_ve(g.grupo_id)
  union all select 'capsulas', 'capsula', c.id, null from yo, t, public.capsulas c
    where c.abre > t.cap and c.abre <= now() and (c.abre at time zone 'Europe/Madrid')::date = (now() at time zone 'Europe/Madrid')::date
      and (c.para is null or yo.id = any (c.para)) and c.autor is distinct from yo.id
      and not exists (select 1 from public.capsulas_aperturas a where a.capsula = c.id and a.usuario = yo.id)
$$;
-- Para el inicio: solo en que herramientas hay algo.
create function public.novedades() returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct herramienta), '{}') from public.novedades_mias()
$$;
-- Al entrar en una herramienta (y al salir): que hay nuevo, y desde ahora ya esta visto.
create function public.novedades_entrar(h text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
  if h is null or h not in ('contadores', 'cartas', 'porras', 'cuentas', 'tierlists', 'juegos', 'bingo', 'piques', 'capsulas') then return '[]'; end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('que', n.que, 'id', n.id, 'en', n.en))), '[]') into r from public.novedades_mias() n where n.herramienta = h;
  insert into public.visitas (usuario, herramienta) values (auth.uid(), h) on conflict (usuario, herramienta) do update set en = now();
  return r;
end $$;

-- 4. Moderacion ------------------------------------------------------------------------------------------------------
create table public.mod_registro (
  id bigint generated always as identity primary key,
  admin uuid references public.usuarios (id) on delete set null,
  accion text not null,
  tipo text,
  objeto uuid,
  titulo text,
  persona uuid references public.usuarios (id) on delete set null,
  persona_nombre text,
  detalle text,
  en timestamptz not null default now()
);
alter table public.mod_registro enable row level security;
revoke all on public.mod_registro from public, anon, authenticated;
grant insert on public.mod_registro to service_role; -- las cuentas se tocan desde la funcion "acceso"

create function public.mod_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo el admin puede hacer esto.' using errcode = '42501'; end if;
end $$;
create function public.mod_apuntar(accion text, tipo text, objeto uuid, titulo text, persona uuid, detalle text default null) returns void language sql security definer set search_path = '' as $$
  insert into public.mod_registro (admin, accion, tipo, objeto, titulo, persona, persona_nombre, detalle)
    values (auth.uid(), accion, tipo, objeto, left(titulo, 160), persona, (select nombre from public.usuarios where id = persona), left(detalle, 600))
$$;
create function public.mod_nombres(l uuid[]) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(string_agg(coalesce(u.nombre, 'alguien que ya no está'), ', ' order by x.n), 'nadie') from unnest(l) with ordinality x(id, n) left join public.usuarios u on u.id = x.id
$$;
create function public.mod_dia(f timestamptz) returns text language sql immutable set search_path = '' as $$
  select to_char(f at time zone 'Europe/Madrid', 'DD/MM/YYYY HH24:MI')
$$;

-- Todo el contenido, en una sola lista. "oculta": una carta que el admin no tiene; no se dice cual es.
create function public.mod_cosas() returns table (h text, grupo text, t text, id uuid, padre uuid, titulo text, sub text, autor uuid, en timestamptz, img text, privado boolean, oculta boolean)
language sql stable security definer set search_path = '' as $$
  select 'contadores', 'Contadores', 'contador', k.id, null::uuid, k.titulo,
      case k.tipo when 'contador' then 'Contador · ' || k.valor when 'tiempo' then 'Tiempo desde ' || public.mod_dia(k.desde) when 'cuenta' then 'Cuenta atrás hasta ' || public.mod_dia(k.hasta) else 'Competición' end || case when k.archivado then ' · archivado' else '' end,
      k.creador, k.creado_en, k.imagen_url, k.visibilidad <> 'grupo', false from public.contadores k
  union all select 'contadores', 'Notas', 'entrada', e.id, k.id, coalesce(e.texto, 'Foto'), 'En «' || k.titulo || '»', e.autor, e.creado_en, e.imagen_url, k.visibilidad <> 'grupo', false
    from public.contador_entradas e join public.contadores k on k.id = e.contador_id where e.texto is not null or e.imagen_url is not null
  union all select 'porras', 'Porras', 'porra', p.id, null, p.pregunta, case when p.estado = 'abierta' and p.cierre <= now() then 'Cerrada, sin resultado' else initcap(p.estado) end || ' · ' || p.apuestas || case p.apuestas when 1 then ' apuesta' else ' apuestas' end,
      p.creador, p.creado_en, p.imagen_url, p.visibilidad <> 'grupo', false from public.porras p
  union all select 'cartas', 'Cartas', 'carta', c.id, null, case when m.si then c.nombre else 'Carta nº ' || c.numero end, 'Nº ' || c.numero || ' · ' || initcap(c.rareza) || case when c.comunitaria then ' · comunitaria' else '' end,
      c.creador, c.creado_en, case when m.si then c.foto_url end, false, not m.si
    from (select x.*, row_number() over (order by x.creado_en, x.id) numero from public.cartas x) c, lateral (select exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = auth.uid()) si) m
  union all select 'tierlists', 'Tier lists', 'tier', p.id, null, p.titulo, (select count(*) from public.tier_elementos e where e.plantilla_id = p.id) || ' elementos', p.creador, p.creado_en,
      (select e.foto_url from public.tier_elementos e where e.plantilla_id = p.id and e.foto_url is not null order by e.orden, e.id limit 1), p.visibilidad <> 'grupo', false from public.tier_plantillas p
  union all select 'tierlists', 'Elementos', 'elemento', e.id, p.id, coalesce(nullif(e.nombre, ''), (select nombre from public.usuarios where id = e.usuario_id), 'Foto sin nombre'), 'En «' || p.titulo || '»',
      e.autor, e.creado_en, e.foto_url, p.visibilidad <> 'grupo', false from public.tier_elementos e join public.tier_plantillas p on p.id = e.plantilla_id
  union all select 'tierlists', 'Comentarios', 'comentario', c.id, p.id, coalesce(c.texto, 'Foto'), 'En «' || p.titulo || '»', c.autor, c.creado_en, c.imagen_url, p.visibilidad <> 'grupo', false
    from public.tier_comentarios c join public.tier_plantillas p on p.id = c.plantilla_id where not c.borrado
  union all select case when e.bote = 'bingo' then 'bingo' else 'juegos' end, case e.bote when 'bingo' then 'Frases' when 'palabras' then 'Palabras' else 'Preguntas' end, 'bote', e.id, null, e.texto,
      coalesce(initcap(e.tono) || ' · ', '') || case e.veces when 1 then 'Ha salido 1 vez' else 'Ha salido ' || e.veces || ' veces' end, e.autor, e.creado_en, null, false, false from public.juegos_entradas e
  union all select 'juegos', 'Salas', 'sala', s.id, null, 'Sala ' || s.codigo, initcap(s.estado) || ' · ' || public.mod_nombres(s.jugadores), s.creador, s.creada_en, null, true, false from public.juegos_salas s
  union all select 'bingo', 'Partidas', 'partida', b.id, null, b.nombre, initcap(b.estado) || ' · ' || public.mod_nombres(b.jugadores), b.creador, b.creada_en, null, true, false from public.bingo_partidas b
  union all select 'piques', 'Juegos', 'juego', j.id, null, j.nombre, case j.duelos when 1 then '1 duelo' else j.duelos || ' duelos' end, j.creador, j.creado_en, null, false, false from public.piques_juegos j
  union all select 'piques', 'Duelos', 'duelo', d.id, j.id, public.mod_nombres(d.a) || ' ' || d.pa || '–' || d.pb || ' ' || public.mod_nombres(d.b), j.nombre || coalesce(' · ' || nullif(d.nota, ''), ''), d.autor, d.creado_en, null, false, false
    from public.piques_duelos d join public.piques_juegos j on j.id = d.juego
  union all select 'cuentas', 'Grupos', 'grupo', g.id, null, g.nombre, public.mod_nombres(array(select m.usuario_id from public.cuentas_miembros m where m.grupo_id = g.id)), g.creador, g.creado_en, g.imagen_url, true, false from public.cuentas_grupos g
  union all select 'cuentas', 'Gastos', 'gasto', k.id, g.id, k.concepto, public.cuentas_euros(k.importe) || ' · «' || g.nombre || '»', k.creador, k.creado_en, k.foto_url, true, false
    from public.cuentas_gastos k join public.cuentas_grupos g on g.id = k.grupo_id
  union all select 'capsulas', 'Cápsulas', 'capsula', c.id, null, 'Cápsula para ' || case when c.para is null then 'todo el grupo' else public.mod_nombres(c.para) end,
      case when c.abre > now() then 'Sellada hasta ' else 'Se abrió el ' end || public.mod_dia(c.abre), c.autor, c.creado_en, null, c.para is not null, false from public.capsulas c
  union all select 'azar', 'Listas', 'lista', l.id, null, l.nombre, jsonb_array_length(l.opciones) || ' opciones', l.creador, l.creado_en, null, l.visibilidad <> 'grupo', false from public.azar_listas l
$$;
create function public.mod_cosa(tipo text, cual uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(x) from public.mod_cosas() x where x.t = tipo and x.id = cual
$$;

create function public.mod_lista(herramienta text default null, persona uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.en desc, x.id), '[]') from public.mod_cosas() x
    where (herramienta is null or x.h = herramienta) and (persona is null or x.autor = persona));
end $$;

-- Lo que se puede cambiar de cada cosa, con su valor de ahora.
create function public.mod_campos(tipo text, cual uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'tipo', c.tipo, 'valor', c.valor, 'max', c.maximo, 'opcional', c.opcional) order by c.n), '[]') from (
    select 1 n, 'titulo' id, 'Título' nombre, 'texto' tipo, to_jsonb(titulo) valor, 80 maximo, false opcional from public.contadores where mod_campos.tipo = 'contador' and id = cual
    union all select 2, 'imagen_url', 'Imagen', 'foto', to_jsonb(imagen_url), null, true from public.contadores where mod_campos.tipo = 'contador' and id = cual
    union all select 3, 'valor', 'Valor', 'numero', to_jsonb(valor), 7, false from public.contadores where mod_campos.tipo = 'contador' and id = cual and contadores.tipo = 'contador'
    union all select 4, 'desde', 'Desde', 'fecha', to_jsonb(desde), null, false from public.contadores where mod_campos.tipo = 'contador' and id = cual and contadores.tipo in ('contador', 'tiempo')
    union all select 5, 'hasta', 'Hasta', 'fecha', to_jsonb(hasta), null, false from public.contadores where mod_campos.tipo = 'contador' and id = cual and contadores.tipo = 'cuenta'
    union all select 1, 'texto', 'Texto', 'largo', to_jsonb(texto), 500, true from public.contador_entradas where mod_campos.tipo = 'entrada' and id = cual
    union all select 2, 'imagen_url', 'Imagen', 'foto', to_jsonb(imagen_url), null, true from public.contador_entradas where mod_campos.tipo = 'entrada' and id = cual
    union all select 1, 'pregunta', 'Pregunta', 'texto', to_jsonb(pregunta), 140, false from public.porras where mod_campos.tipo = 'porra' and id = cual
    union all select 2, 'descripcion', 'Descripción', 'largo', to_jsonb(descripcion), 500, true from public.porras where mod_campos.tipo = 'porra' and id = cual
    union all select 3, 'imagen_url', 'Imagen', 'foto', to_jsonb(imagen_url), null, true from public.porras where mod_campos.tipo = 'porra' and id = cual
    union all select 4, 'opciones', 'Opciones, una por línea', 'lineas', to_jsonb(array_to_string(opciones, E'\n')), 4000, false from public.porras where mod_campos.tipo = 'porra' and id = cual and porras.tipo = 'opcion'
    union all select 5, 'cierre', 'Fecha límite', 'fecha', to_jsonb(cierre), null, false from public.porras where mod_campos.tipo = 'porra' and id = cual and estado = 'abierta'
    union all select 1, 'titulo', 'Título', 'texto', to_jsonb(titulo), 80, false from public.tier_plantillas where mod_campos.tipo = 'tier' and id = cual
    union all select 2, 'descripcion', 'Descripción', 'largo', to_jsonb(descripcion), 500, true from public.tier_plantillas where mod_campos.tipo = 'tier' and id = cual
    union all select 3, 'cierra_en', 'Se cierra', 'fecha', to_jsonb(cierra_en), null, ver_otros <> 'cierre' from public.tier_plantillas where mod_campos.tipo = 'tier' and id = cual
    union all select 1, 'nombre', 'Nombre', 'texto', to_jsonb(nombre), 40, true from public.tier_elementos where mod_campos.tipo = 'elemento' and id = cual and usuario_id is null
    union all select 2, 'foto_url', 'Foto', 'foto', to_jsonb(foto_url), null, true from public.tier_elementos where mod_campos.tipo = 'elemento' and id = cual and usuario_id is null
    union all select 1, 'texto', case bote when 'palabras' then 'Palabra' when 'preguntas' then 'Pregunta' else 'Frase' end, 'texto', to_jsonb(texto), case bote when 'bingo' then 40 else 160 end, false from public.juegos_entradas where mod_campos.tipo = 'bote' and id = cual
    union all select 2, 'tono', 'Tono', 'tono', to_jsonb(tono), null, false from public.juegos_entradas where mod_campos.tipo = 'bote' and id = cual and bote = 'preguntas'
    union all select 1, 'nombre', 'Nombre', 'texto', to_jsonb(nombre), 40, false from public.bingo_partidas where mod_campos.tipo = 'partida' and id = cual
    union all select 1, 'nombre', 'Nombre', 'texto', to_jsonb(nombre), 24, false from public.piques_juegos where mod_campos.tipo = 'juego' and id = cual
    union all select 2, 'reglas', 'Reglas', 'largo', to_jsonb(reglas), 2000, true from public.piques_juegos where mod_campos.tipo = 'juego' and id = cual
    union all select 1, 'pa', 'Puntos de ' || public.mod_nombres(a), 'numero', to_jsonb(pa), 3, false from public.piques_duelos where mod_campos.tipo = 'duelo' and id = cual
    union all select 2, 'pb', 'Puntos de ' || public.mod_nombres(b), 'numero', to_jsonb(pb), 3, false from public.piques_duelos where mod_campos.tipo = 'duelo' and id = cual
    union all select 3, 'fecha', 'Cuándo fue', 'fecha', to_jsonb(fecha), null, false from public.piques_duelos where mod_campos.tipo = 'duelo' and id = cual
    union all select 4, 'nota', 'Nota', 'largo', to_jsonb(nota), 200, true from public.piques_duelos where mod_campos.tipo = 'duelo' and id = cual
    union all select 1, 'nombre', 'Nombre', 'texto', to_jsonb(nombre), 60, false from public.azar_listas where mod_campos.tipo = 'lista' and id = cual) c
$$;

create function public.mod_ver(tipo text, cual uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare x jsonb; r jsonb;
begin
  perform public.mod_admin();
  x := public.mod_cosa(tipo, cual);
  if x is null then raise exception 'Esto ya no existe.'; end if;
  r := jsonb_build_object('cosa', x, 'campos', public.mod_campos(tipo, cual));
  -- datos: [nombre, valor]. partes: lo que cuelga, para borrarlo suelto.
  return r || coalesce(case tipo
    when 'contador' then (select jsonb_build_object(
      'datos', jsonb_build_array(jsonb_build_array('Quién lo ve', case k.visibilidad when 'grupo' then 'Todo el grupo' when 'privado' then 'Solo quien lo creó' else public.mod_nombres(array(select usuario_id from public.contador_miembros where contador_id = k.id)) end))
        || case when k.tipo = 'competicion' then jsonb_build_array(jsonb_build_array('Participan', public.mod_nombres(array(select usuario_id from public.contador_participantes where contador_id = k.id)))) else '[]' end,
      'partes', (select coalesce(jsonb_agg(jsonb_build_object('t', 'entrada', 'id', e.id, 'titulo', case e.tipo when 'suma' then '+1' when 'resta' then '−1' when 'reinicio' then 'Reinicio' else 'Nota' end || coalesce(' para ' || (select nombre from public.usuarios where id = e.para and e.para is distinct from e.autor), '') || coalesce(': ' || e.texto, ''),
          'autor', e.autor, 'en', e.creado_en, 'img', e.imagen_url, 'suelta', e.texto is null and e.imagen_url is null) order by e.creado_en desc), '[]') from (select * from public.contador_entradas where contador_id = k.id order by creado_en desc limit 300) e)) from public.contadores k where k.id = cual)
    when 'porra' then (select jsonb_build_object('porra', jsonb_build_object('tipo', p.tipo, 'opciones', p.opciones, 'estado', p.estado, 'cierre', p.cierre, 'numero', p.resultado_numero, 'fecha', p.resultado_fecha, 'opcion', p.resultado_opcion, 'nunca', p.resultado_nunca),
      'datos', jsonb_build_array(jsonb_build_array('Quién la ve', case p.visibilidad when 'grupo' then 'Todo el grupo' else public.mod_nombres(p.creador || array(select usuario_id from public.porra_miembros where porra_id = p.id)) end), jsonb_build_array('Fecha límite', public.mod_dia(p.cierre)))
        || case when p.estado = 'resuelta' then jsonb_build_array(jsonb_build_array('Resultado', public.porra_respuesta(p, p.resultado_numero, p.resultado_fecha, p.resultado_opcion, p.resultado_nunca)), jsonb_build_array('Gana', public.mod_nombres(p.ganadores))) else '[]' end,
      'partes', (select coalesce(jsonb_agg(jsonb_build_object('t', 'apuesta', 'id', p.id, 'de', a.usuario_id, 'titulo', public.porra_respuesta(p, a.numero, a.fecha, a.opcion, a.nunca), 'autor', a.usuario_id, 'en', a.actualizado_en) order by a.creado_en), '[]') from public.porra_apuestas a where a.porra_id = p.id)) from public.porras p where p.id = cual)
    -- De una carta que no tiene, ni su nombre: para verla entera esta mod_carta, con su aviso.
    when 'carta' then (select jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('La tienen', (select count(*)::text from public.carta_coleccion where carta_id = c.id)), jsonb_build_array('Primera en descubrirla', coalesce((select nombre from public.usuarios where id = c.descubierta_por), 'Nadie todavía')))) from public.cartas c where c.id = cual)
    when 'tier' then (select jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('Quién la ve', case p.visibilidad when 'grupo' then 'Todo el grupo' else public.mod_nombres(p.creador || array(select usuario_id from public.tier_miembros where plantilla_id = p.id)) end),
        jsonb_build_array('Han votado', public.mod_nombres(array(select usuario_id from public.tier_envios where plantilla_id = p.id order by enviado_en)))),
      'partes', (select coalesce(jsonb_agg(to_jsonb(y) order by y.t desc, y.en), '[]') from public.mod_cosas() y where y.padre = p.id)) from public.tier_plantillas p where p.id = cual)
    when 'bote' then '{}'::jsonb
    when 'partida' then (select jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('Cartón', b.lado || '×' || b.lado), jsonb_build_array('Juegan', public.mod_nombres(b.jugadores)), jsonb_build_array('Frases', (select string_agg(f ->> 'texto', ' · ') from jsonb_array_elements(b.frases) f)))) from public.bingo_partidas b where b.id = cual)
    when 'juego' then (select jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('Ranking', coalesce((select string_agg(coalesce(u.nombre, 'Alguien') || ' ' || (k.v ->> 'p'), ' · ' order by k.n) from jsonb_array_elements(j.ranking) with ordinality k(v, n) left join public.usuarios u on u.id = (k.v ->> 'u')::uuid), 'Sin duelos'))),
      'partes', (select coalesce(jsonb_agg(to_jsonb(y) order by y.en desc), '[]') from public.mod_cosas() y where y.padre = j.id)) from public.piques_juegos j where j.id = cual)
    when 'grupo' then (select jsonb_build_object('datos', (select coalesce(jsonb_agg(jsonb_build_array(public.cuentas_nombre(s.usuario), case when s.saldo > 0 then 'le deben ' when s.saldo < 0 then 'debe ' else 'en paz ' end || case when s.saldo <> 0 then public.cuentas_euros(abs(s.saldo)::bigint) else '' end)), '[]') from public.cuentas_saldos(g.id) s)
        || (select coalesce(jsonb_agg(jsonb_build_array('Pago del ' || public.mod_dia(q.creado_en), public.cuentas_nombre(q.de) || ' a ' || public.cuentas_nombre(q.a) || ': ' || public.cuentas_euros(q.importe)) order by q.creado_en desc), '[]') from public.cuentas_pagos q where q.grupo_id = g.id),
      'partes', (select coalesce(jsonb_agg(to_jsonb(y) order by y.en desc), '[]') from public.mod_cosas() y where y.padre = g.id)) from public.cuentas_grupos g where g.id = cual)
    when 'gasto' then (select jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('Pagó', public.cuentas_nombre(k.pagador)), jsonb_build_array('Fecha', to_char(k.fecha, 'DD/MM/YYYY')),
      jsonb_build_array('Reparto', (select string_agg(public.cuentas_nombre(q.usuario_id) || ' ' || public.cuentas_euros(q.importe), ' · ') from public.cuentas_reparto q where q.gasto_id = k.id)))) from public.cuentas_gastos k where k.id = cual)
    when 'capsula' then jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('Contenido', 'No se puede ver desde aquí.')))
    when 'lista' then (select jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('Opciones', (select string_agg(coalesce(o ->> 'texto', o ->> 'nombre', o #>> '{}'), ' · ') from jsonb_array_elements(l.opciones) o)))) from public.azar_listas l where l.id = cual)
    else '{}'::jsonb end, '{}');
end $$;

-- La carta entera con sus claves: la app avisa antes de que es un spoiler.
create function public.mod_carta(cual uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.mod_admin();
  select public.cartas_ficha(c) || jsonb_build_object('claves', public.cartas_claves_de(c.id)) into r from public.cartas c where c.id = cual;
  if r is null then raise exception 'Esto ya no existe.'; end if;
  perform public.mod_apuntar('ver', 'carta', cual, 'Carta nº ' || (r ->> 'numero'), (r ->> 'creador')::uuid);
  return r;
end $$;

create function public.mod_editar(tipo text, cual uuid, d jsonb) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x jsonb; antes jsonb; cambios text; n integer; v integer; base integer; ops text[]; k public.porras; b public.juegos_entradas; q public.piques_duelos; nom text;
begin
  perform public.mod_admin();
  x := public.mod_cosa(tipo, cual);
  if x is null then
    select to_jsonb(e) || jsonb_build_object('titulo', 'Entrada') into x from public.contador_entradas e where tipo = 'entrada' and e.id = cual;
    if x is null then raise exception 'Esto ya no existe.'; end if;
  end if;
  antes := public.mod_campos(tipo, cual);
  if antes = '[]' then raise exception 'Esto no se puede editar.'; end if;
  if exists (select 1 from jsonb_object_keys(d) c where not exists (select 1 from jsonb_array_elements(antes) a where a ->> 'id' = c)) then raise exception 'Eso no se puede cambiar.'; end if;
  if exists (select 1 from jsonb_array_elements(antes) a where not (a ->> 'opcional')::boolean and d ? (a ->> 'id') and btrim(coalesce(d ->> (a ->> 'id'), '')) = '') then raise exception 'Rellena todos los campos.'; end if;

  if tipo = 'contador' then
    select c.valor, c.valor_inicial into v, base from public.contadores c where c.id = cual for update;
    update public.contadores c set titulo = coalesce(d ->> 'titulo', c.titulo), imagen_url = case when d ? 'imagen_url' then nullif(d ->> 'imagen_url', '') else c.imagen_url end,
      desde = coalesce((d ->> 'desde')::timestamptz, c.desde), hasta = coalesce((d ->> 'hasta')::timestamptz, c.hasta) where c.id = cual;
    if d ? 'valor' then
      n := (d ->> 'valor')::integer;
      if n not between 0 and 9999999 then raise exception 'El valor va de 0 a 9999999.'; end if;
      -- Se mueve el valor de partida (y con el, el historico). Si no llega, se corrige el total a secas.
      if base + n - v between 0 and 9999999 then update public.contadores c set valor_inicial = base + n - v where c.id = cual;
      else update public.contadores c set valor = n where c.id = cual; end if;
    end if;
  elsif tipo = 'entrada' then
    update public.contador_entradas e set texto = case when d ? 'texto' then nullif(btrim(d ->> 'texto'), '') else e.texto end, imagen_url = case when d ? 'imagen_url' then nullif(d ->> 'imagen_url', '') else e.imagen_url end where e.id = cual;
    if exists (select 1 from public.contador_entradas e where e.id = cual and e.tipo = 'nota' and e.texto is null and e.imagen_url is null) then raise exception 'Una nota no puede quedarse vacía: bórrala.'; end if;
  elsif tipo = 'porra' then
    select * into k from public.porras p where p.id = cual for update;
    if d ? 'opciones' then
      ops := array(select btrim(l) from unnest(string_to_array(replace(d ->> 'opciones', E'\r', ''), E'\n')) with ordinality o(l, i) where btrim(l) <> '' order by i);
      if cardinality(ops) <> cardinality(k.opciones) then raise exception 'Tienen que seguir siendo % opciones, en el mismo orden.', cardinality(k.opciones); end if;
      if (select count(distinct o) from unnest(ops) o) <> cardinality(ops) or exists (select 1 from unnest(ops) o where char_length(o) > 60) then raise exception 'Las opciones tienen que ser distintas y de 60 letras como mucho.'; end if;
    end if;
    update public.porras p set pregunta = btrim(coalesce(d ->> 'pregunta', p.pregunta)), descripcion = btrim(coalesce(d ->> 'descripcion', p.descripcion)), imagen_url = case when d ? 'imagen_url' then nullif(d ->> 'imagen_url', '') else p.imagen_url end,
      cierre = coalesce((d ->> 'cierre')::timestamptz, p.cierre), opciones = coalesce(ops, p.opciones),
      opciones_datos = case when ops is null then p.opciones_datos else (select coalesce(jsonb_object_agg(ops[i], p.opciones_datos -> k.opciones[i]), '{}') from generate_subscripts(ops, 1) i where p.opciones_datos ? k.opciones[i]) end where p.id = cual;
  elsif tipo = 'tier' then
    update public.tier_plantillas p set titulo = btrim(coalesce(d ->> 'titulo', p.titulo)), descripcion = btrim(coalesce(d ->> 'descripcion', p.descripcion)), cierra_en = case when d ? 'cierra_en' then nullif(d ->> 'cierra_en', '')::timestamptz else p.cierra_en end, cambiado_en = now() where p.id = cual;
  elsif tipo = 'elemento' then
    update public.tier_elementos e set nombre = btrim(coalesce(d ->> 'nombre', e.nombre)), foto_url = case when d ? 'foto_url' then nullif(d ->> 'foto_url', '') else e.foto_url end where e.id = cual;
    update public.tier_plantillas p set cambiado_en = now() where p.id = (x ->> 'padre')::uuid;
  elsif tipo = 'bote' then
    select * into b from public.juegos_entradas e where e.id = cual for update;
    nom := regexp_replace(btrim(coalesce(d ->> 'texto', b.texto)), '\s+', ' ', 'g');
    if public.juegos_normal(nom) = '' or char_length(nom) > (case b.bote when 'bingo' then 40 else 160 end) then raise exception 'Ese texto no vale.'; end if;
    if exists (select 1 from public.juegos_entradas e where e.bote = b.bote and e.normal = public.juegos_normal(nom) and e.id <> cual) then raise exception 'Ya hay otra igual en el bote.'; end if;
    update public.juegos_entradas e set texto = nom, normal = public.juegos_normal(nom), tono = coalesce(d ->> 'tono', e.tono) where e.id = cual;
  elsif tipo = 'partida' then
    update public.bingo_partidas p set nombre = btrim(coalesce(d ->> 'nombre', p.nombre)), cambios = p.cambios + 1 where p.id = cual;
  elsif tipo = 'juego' then
    nom := regexp_replace(btrim(coalesce(d ->> 'nombre', x ->> 'titulo')), '\s+', ' ', 'g');
    if exists (select 1 from public.piques_juegos j where lower(btrim(j.nombre)) = lower(nom) and j.id <> cual) then raise exception 'Ya hay un juego que se llama así.'; end if;
    update public.piques_juegos j set nombre = nom, reglas = btrim(coalesce(d ->> 'reglas', j.reglas)), cambios = j.cambios + 1 where j.id = cual;
  elsif tipo = 'duelo' then
    perform 1 from public.piques_juegos j where j.id = (x ->> 'padre')::uuid for update;
    if (d ->> 'fecha')::timestamptz > now() + interval '5 minutes' then raise exception 'La fecha no puede ser futura.'; end if;
    if (d ->> 'pa')::integer not between 0 and 999 or (d ->> 'pb')::integer not between 0 and 999 then raise exception 'El marcador va de 0 a 999.'; end if;
    select * into q from public.piques_duelos e where e.id = cual;
    update public.piques_duelos e set pa = coalesce((d ->> 'pa')::integer, e.pa), pb = coalesce((d ->> 'pb')::integer, e.pb), fecha = coalesce((d ->> 'fecha')::timestamptz, e.fecha), nota = btrim(coalesce(d ->> 'nota', e.nota)) where e.id = cual;
    perform public.piques_recalcular(q.juego, cual);
    if (d ->> 'pa')::integer <> q.pa or (d ->> 'pb')::integer <> q.pb then
      delete from public.avisos a where a.detalle = cual;
      perform public.avisar(q.a || q.b, 'piques-duelo', (select j.nombre from public.piques_juegos j where j.id = q.juego), 'El admin ha corregido un duelo tuyo: ' || (public.mod_cosa('duelo', cual) ->> 'titulo') || '.', '#/piques/' || q.juego, q.juego, cual);
    end if;
  elsif tipo = 'lista' then
    update public.azar_listas l set nombre = btrim(coalesce(d ->> 'nombre', l.nombre)) where l.id = cual;
  end if;

  select string_agg((a ->> 'nombre') || case when a ->> 'tipo' = 'foto' then ' cambiada' else ': «' || left(coalesce(a ->> 'valor', ''), 80) || '» → «' || left(coalesce(c ->> 'valor', ''), 80) || '»' end, '. ') into cambios
    from jsonb_array_elements(antes) a join jsonb_array_elements(public.mod_campos(tipo, cual)) c on c ->> 'id' = a ->> 'id' where a -> 'valor' is distinct from c -> 'valor';
  if cambios is not null then perform public.mod_apuntar('editar', tipo, cual, x ->> 'titulo', (x ->> 'autor')::uuid, cambios); end if;
end $$;

-- Borra una cosa, sin apuntarlo. Los avisos que hablaban de ella se van con ella.
create function public.mod_quitar(tipo text, cual uuid, de uuid default null) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare p uuid; k public.porras; otro uuid;
begin
  if tipo = 'contador' then delete from public.contadores c where c.id = cual;
  elsif tipo = 'entrada' then delete from public.contador_entradas e where e.id = cual;
  elsif tipo = 'porra' then delete from public.porras c where c.id = cual;
  elsif tipo = 'apuesta' then
    select * into k from public.porras c where c.id = cual for update;
    delete from public.porra_apuestas a where a.porra_id = cual and a.usuario_id = de;
    if not found then raise exception 'Esto ya no existe.'; end if;
    if k.estado = 'resuelta' then update public.porras c set ganadores = public.porra_ganadores(k, k.resultado_numero, k.resultado_fecha, k.resultado_opcion, k.resultado_nunca) where c.id = cual; end if;
    return;
  elsif tipo = 'carta' then delete from public.cartas c where c.id = cual;
  elsif tipo = 'tier' then delete from public.tier_plantillas c where c.id = cual;
  elsif tipo = 'elemento' then
    select e.plantilla_id into p from public.tier_elementos e where e.id = cual;
    perform 1 from public.tier_plantillas c where c.id = p for update;
    if (select count(*) from public.tier_elementos e where e.plantilla_id = p) <= 2 then raise exception 'Tiene que haber al menos dos elementos: borra la tier list entera.'; end if;
    delete from public.tier_elementos e where e.id = cual;
    update public.tier_plantillas c set cambiado_en = now() where c.id = p;
  elsif tipo = 'comentario' then perform public.tier_comentario_quitar(cual);
  elsif tipo = 'bote' then delete from public.juegos_entradas c where c.id = cual;
  elsif tipo = 'sala' then delete from public.juegos_salas c where c.id = cual;
  elsif tipo = 'partida' then delete from public.bingo_partidas c where c.id = cual;
  elsif tipo = 'juego' then delete from public.piques_juegos c where c.id = cual;
  elsif tipo = 'duelo' then
    select e.juego into p from public.piques_duelos e where e.id = cual;
    perform 1 from public.piques_juegos c where c.id = p for update;
    delete from public.piques_duelos e where e.id = cual;
    perform public.piques_recalcular(p);
  elsif tipo = 'grupo' then delete from public.cuentas_grupos c where c.id = cual;
  elsif tipo = 'gasto' then
    select e.grupo_id into p from public.cuentas_gastos e where e.id = cual;
    delete from public.cuentas_gastos e where e.id = cual;
    update public.cuentas_grupos c set cambiado_en = now() where c.id = p;
  elsif tipo = 'capsula' then delete from public.capsulas c where c.id = cual;
  elsif tipo = 'lista' then delete from public.azar_listas c where c.id = cual;
  else raise exception 'Eso no se puede borrar.'; end if;
  delete from public.avisos a where cual in (a.origen, a.detalle);
end $$;

create function public.mod_borrar(tipo text, cual uuid, de uuid default null) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x jsonb;
begin
  perform public.mod_admin();
  if tipo = 'apuesta' then
    select jsonb_build_object('titulo', 'Apuesta en «' || p.pregunta || '»', 'autor', de, 'sub', public.porra_respuesta(p, a.numero, a.fecha, a.opcion, a.nunca)) into x from public.porras p join public.porra_apuestas a on a.porra_id = p.id and a.usuario_id = de where p.id = cual;
  elsif tipo = 'entrada' then
    select jsonb_build_object('titulo', case e.tipo when 'suma' then '+1' when 'resta' then '−1' when 'reinicio' then 'Reinicio' else 'Nota' end || coalesce(': ' || e.texto, ''), 'autor', e.autor, 'sub', 'En «' || k.titulo || '»') into x
      from public.contador_entradas e join public.contadores k on k.id = e.contador_id where e.id = cual;
  else x := public.mod_cosa(tipo, cual); end if;
  if x is null then raise exception 'Esto ya no existe.'; end if;
  perform public.mod_quitar(tipo, cual, de);
  perform public.mod_apuntar('borrar', tipo, cual, x ->> 'titulo', (x ->> 'autor')::uuid, x ->> 'sub');
end $$;

-- Porras: volver a abrirla, o poner o cambiar el resultado.
create function public.mod_porra_reabrir(cual uuid, cierre timestamptz) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.porras;
begin
  perform public.mod_admin();
  select * into k from public.porras p where p.id = cual for update;
  if not found then raise exception 'Esto ya no existe.'; end if;
  if cierre is null or cierre < now() + interval '1 minute' then raise exception 'La fecha límite tiene que ser futura.'; end if;
  if k.estado = 'abierta' and k.cierre > now() then raise exception 'Esta porra ya está abierta.'; end if;
  update public.porras p set estado = 'abierta', cierre = cierre, resultado_numero = null, resultado_fecha = null, resultado_opcion = null, resultado_nunca = false, ganadores = '{}', resuelta_en = null, resuelta_por = null where p.id = cual;
  delete from public.avisos a where a.origen = cual and a.tipo in ('porras-resultado', 'porras-pendiente');
  perform public.mod_apuntar('reabrir', 'porra', cual, k.pregunta, k.creador, 'Hasta el ' || public.mod_dia(cierre));
end $$;
create function public.mod_porra_resultado(cual uuid, numero numeric default null, fecha date default null, opcion integer default null, nunca boolean default false) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.porras; de text;
begin
  perform public.mod_admin();
  select * into k from public.porras p where p.id = cual for update;
  if not found then raise exception 'Esto ya no existe.'; end if;
  if k.estado = 'cancelada' then raise exception 'Está cancelada: vuelve a abrirla primero.'; end if;
  if k.estado = 'resuelta' then de := public.porra_respuesta(k, k.resultado_numero, k.resultado_fecha, k.resultado_opcion, k.resultado_nunca); end if;
  delete from public.avisos a where a.origen = cual and a.tipo in ('porras-resultado', 'porras-pendiente');
  perform public.porra_dar_resultado(k, numero, fecha, opcion, nunca);
  perform public.mod_apuntar('resultado', 'porra', cual, k.pregunta, k.creador, coalesce('«' || de || '» → ', '') || '«' || public.porra_respuesta(k, numero, fecha, opcion, nunca) || '»');
end $$;

-- Personas: todo lo suyo de golpe y los castigos.
create function public.mod_borrar_todo(persona uuid, nombre text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare r record; bien integer := 0; mal integer := 0; suyo text;
begin
  perform public.mod_admin();
  select u.nombre into suyo from public.usuarios u where u.id = persona;
  if suyo is null then raise exception 'Esa persona ya no existe.'; end if;
  if persona = auth.uid() then raise exception 'Lo tuyo se borra desde cada herramienta.'; end if;
  if public.normalizar_nombre(nombre) is distinct from public.normalizar_nombre(suyo) then raise exception 'El nombre no coincide.'; end if;
  for r in select * from public.mod_cosas() x where x.autor = persona order by array_position(array['contador', 'porra', 'carta', 'tier', 'juego', 'grupo'], x.t), x.en desc loop
    begin
      if r.t = 'entrada' and exists (select 1 from public.contador_entradas e where e.id = r.id and e.tipo <> 'nota') then
        update public.contador_entradas e set texto = null, imagen_url = null where e.id = r.id; -- la suma se queda; se va lo escrito
        bien := bien + 1;
      elsif public.mod_cosa(r.t, r.id) is not null then perform public.mod_quitar(r.t, r.id); bien := bien + 1;
      else bien := bien + 1; end if; -- se ha ido con algo suyo
    exception when raise_exception then mal := mal + 1;
    end;
  end loop;
  perform public.mod_apuntar('borrar_todo', null, null, 'Todo lo de ' || suyo, persona, bien || case bien when 1 then ' cosa borrada' else ' cosas borradas' end || case when mal > 0 then '; ' || mal || ' sin borrar' else '' end);
  return jsonb_build_object('borradas', bien, 'quedan', mal);
end $$;
create function public.mod_castigar(persona uuid, herramienta text, dias integer, motivo text default null) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare m text := nullif(btrim(coalesce(motivo, '')), '');
begin
  perform public.mod_admin();
  if dias is null or dias not between 1 and 365 then raise exception 'Entre 1 y 365 días.'; end if;
  if char_length(m) > 120 then raise exception 'El motivo, en 120 letras como mucho.'; end if;
  if not exists (select 1 from public.usuarios u where u.id = persona) then raise exception 'Esa persona ya no existe.'; end if;
  if exists (select 1 from public.usuarios u where u.id = persona and u.es_admin) then raise exception 'Al admin no se le castiga.'; end if;
  insert into public.castigos as c (usuario, herramienta, hasta, motivo) values (persona, herramienta, now() + make_interval(days => dias), m)
    on conflict on constraint castigos_pkey do update set hasta = excluded.hasta, motivo = excluded.motivo, creado_en = now();
  perform public.mod_apuntar('castigar', null, null, herramienta, persona, dias || case dias when 1 then ' día' else ' días' end || coalesce('. ' || m, ''));
end $$;
create function public.mod_levantar(persona uuid, herramienta text) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform public.mod_admin();
  delete from public.castigos c where c.usuario = persona and c.herramienta = herramienta;
  if found then perform public.mod_apuntar('levantar', null, null, herramienta, persona); end if;
end $$;
create function public.mod_resumen() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  return jsonb_build_object('castigos', (select coalesce(jsonb_agg(to_jsonb(c) order by c.hasta), '[]') from public.castigos c where c.hasta > now()),
    'por_persona', (select coalesce(jsonb_object_agg(autor, n), '{}') from (select autor, count(*) n from public.mod_cosas() where autor is not null group by 1) x),
    'por_herramienta', (select coalesce(jsonb_object_agg(h, n), '{}') from (select h, count(*) n from public.mod_cosas() group by 1) x));
end $$;
create function public.mod_registro_leer(antes bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  return (select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc), '[]') from (select * from public.mod_registro r where antes is null or r.id < antes order by r.id desc limit 60) r);
end $$;
-- Los botes enteros, para buscar repetidas.
create function public.mod_bote(b text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  return (select coalesce(jsonb_agg(to_jsonb(e) - 'normal' order by lower(e.texto)), '[]') from public.juegos_entradas e where e.bote = b);
end $$;

-- Lo que ya habia en Cartas, con el castigo nuevo y apuntado.
create or replace function public.cartas_admin_castigar(pista uuid, dias integer) returns void language plpgsql security definer set search_path = '' as $$
declare quien uuid; pal text; cual uuid;
begin
  perform public.mod_admin();
  select c.creador, p.palabra, c.id into quien, pal, cual from public.carta_pistas p join public.cartas c on c.id = p.carta_id where p.id = pista;
  if quien is null then raise exception 'Quien la creó ya no está en el grupo.'; end if;
  perform public.mod_castigar(quien, 'cartas', dias, 'Por la pista «' || pal || '»');
  update public.carta_pistas set revisada = true where carta_id = cual and palabra = pal;
end $$;
create or replace function public.cartas_admin_borrar(pista uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  perform public.mod_borrar('carta', (select carta_id from public.carta_pistas where id = pista));
end $$;
create or replace function public.cartas_admin_ver(pista uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  return public.mod_carta((select carta_id from public.carta_pistas where id = pista));
end $$;
create or replace function public.cartas_admin_ignorar(pista uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.carta_pistas;
begin
  perform public.mod_admin();
  select * into p from public.carta_pistas where id = pista;
  update public.carta_pistas q set revisada = true where q.carta_id = p.carta_id and q.palabra = p.palabra;
  perform public.mod_apuntar('ignorar', 'carta', p.carta_id, 'Avisos de «' || p.palabra || '»', null);
end $$;
drop function public.cartas_admin_levantar(uuid);
create or replace function public.cartas_admin() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  return jsonb_build_object(
    'reglas', (select to_jsonb(a) - 'id' from public.cartas_ajustes a),
    'sospechosas', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'palabra', s.palabra, 'avisos', s.n,
        'dias', extract(day from now() - c.creado_en)) order by s.n desc, s.turno desc), '[]')
      from (select p.carta_id, p.palabra, (array_agg(p.id order by p.turno desc, p.id))[1] id, max(p.turno) turno, count(distinct a.usuario) n
        from public.carta_avisos a join public.carta_pistas p on p.id = a.pista_id and not p.revisada group by p.carta_id, p.palabra) s
      join public.cartas c on c.id = s.carta_id),
    -- Las pistas de todos en este turno, cada palabra una vez y con quien la tiene.
    'de_todos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'palabra', x.palabra, 'personas', x.personas,
        'dias', extract(day from now() - c.creado_en), 'avisos', public.cartas_avisos_de(x.carta_id, x.palabra)) order by public.cartas_avisos_de(x.carta_id, x.palabra) desc, x.palabra), '[]')
      from (select q.carta_id, q.palabra, (array_agg(q.id order by q.id))[1] id, jsonb_agg(q.usuario order by u.nombre) personas
        from public.carta_pistas q join public.usuarios u on u.id = q.usuario and u.activo where q.turno = public.cartas_turno() group by q.carta_id, q.palabra) x
      join public.cartas c on c.id = x.carta_id));
end $$;

-- 5. Permisos: nada de esto es para public ni anon; dentro de cada mod_ se mira que sea el admin ----------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text n, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname ~ '^(mod|castigo|novedades)_' or p.proname in ('novedades', 'porra_ganadores', 'porra_respuesta', 'porra_dar_resultado', 'tier_comentario_quitar')) loop
    execute 'revoke execute on function ' || f.n || ' from public, anon, authenticated';
    if f.proname in ('novedades', 'novedades_entrar', 'mod_lista', 'mod_ver', 'mod_carta', 'mod_editar', 'mod_borrar', 'mod_porra_reabrir', 'mod_porra_resultado', 'mod_borrar_todo', 'mod_castigar', 'mod_levantar', 'mod_resumen', 'mod_registro_leer', 'mod_bote') then
      execute 'grant execute on function ' || f.n || ' to authenticated';
    end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
