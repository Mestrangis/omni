-- Lo que se guarda en el movil se actualiza solo si ha cambiado, y las salas de Juegos llevan preparado todo su contenido desde que empiezan.

-- 1. Copias del movil ------------------------------------------------------------------------------------------------------------
-- Lo que hay ahora de una copia. Con los permisos de quien pregunta: lo que no puede ver, no sale.
create function public.una_copia(k text, zona text) returns jsonb language plpgsql stable set search_path = '' as $$
declare m text[] := regexp_match(k, '^(cuentas|tierlists2|contador|lote|bote)-([0-9a-z-]{1,40})$'); c public.contadores;
begin
  case k
    when 'gente' then return (select coalesce(jsonb_agg(to_jsonb(u) order by u.id), '[]') from public.usuarios u);
    when 'contadores' then return public.contadores_todo();
    when 'porras' then return public.porras_todo();
    when 'encuestas' then return public.encuestas_lista();
    when 'cuentas' then return public.cuentas_resumen();
    when 'tierlists2' then return public.tier_resumen();
    when 'piques' then return jsonb_build_object('juegos', (select coalesce(jsonb_agg(to_jsonb(j) order by j.creado_en, j.id), '[]') from public.piques_juegos j),
      'duelos', (select coalesce(jsonb_agg(to_jsonb(d) order by d.creado_en, d.id), '[]') from public.piques_duelos d));
    when 'capsulas' then return jsonb_build_object(
      'capsulas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'autor', x.autor, 'para', x.para, 'creado_en', x.creado_en, 'abre', x.abre, 'abierta_en', x.abierta_en, 'abierta_por', x.abierta_por) order by x.abre, x.id), '[]') from public.capsulas x),
      'abiertas', (select coalesce(jsonb_object_agg(a.capsula, a.abierta_en), '{}') from public.capsulas_aperturas a),
      'mudas', (select coalesce(jsonb_agg(s.capsula order by s.capsula), '[]') from public.capsulas_sin_aviso s),
      'max', (select a.max_anos from public.capsulas_ajustes a where a.id = 1));
    when 'capsulas-dentro' then return (select coalesce(jsonb_agg(to_jsonb(x) order by x.capsula), '[]') from public.capsulas_contenido x);
    when 'azar-listas' then return (select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object('miembros', (select coalesce(jsonb_agg(w.usuario_id order by w.usuario_id), '[]') from public.azar_listas_miembros w where w.lista_id = l.id)) order by l.nombre, l.id), '[]') from public.azar_listas l);
    -- Las noches acabadas se guardan en el movil; las que se estan jugando, no.
    when 'bingo', 'bingo-abiertas' then return (select coalesce(jsonb_agg(to_jsonb(p) - 'n' order by p.creada_en desc, p.id), '[]') from (
      select b.id, b.nombre, b.creador, b.lado, b.jugadores, b.marcas, b.premios, b.estado, b.creada_en, b.terminada_en from public.bingo_partidas b order by b.creada_en desc, b.id limit 60) p where (p.estado = 'abierta') = (k = 'bingo-abiertas'));
    when 'bingo-ideas' then return public.bingo_frases();
    when 'juegos' then return public.juegos_totales();
    when 'juegos-salas' then return public.juegos_salas_abiertas();
    else null;
  end case;
  case m[1]
    when 'cuentas' then return public.cuentas_detalle(m[2]::uuid);
    when 'tierlists2' then return public.tier_detalle(m[2]::uuid);
    when 'contador' then
      select * into c from public.contadores x where x.id = m[2]::uuid;
      if not found then return null; end if;
      return jsonb_build_object('entradas', (select coalesce(jsonb_agg(to_jsonb(e) order by e.creado_en desc), '[]') from (select * from public.contador_entradas z where z.contador_id = c.id order by z.creado_en desc limit 6) e),
        'est', case when c.tipo = 'contador' then public.contador_estadisticas(c.id, zona) end,
        'rachas', case when c.tipo = 'tiempo' then (select coalesce(jsonb_agg(to_jsonb(e) order by e.creado_en desc), '[]') from public.contador_entradas e where e.contador_id = c.id and e.tipo = 'reinicio') end);
    when 'bote' then return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto, 'tono', e.tono, 'extra', e.extra, 'creado_en', e.creado_en, 'apartada_en', e.apartada_en) order by e.creado_en desc, e.id), '[]')
      from public.juegos_entradas e where e.bote = m[2] and e.autor = auth.uid());
    when 'lote' then return public.juegos_lote_vale(m[2]);
    else raise exception 'Algo ha fallado. Prueba otra vez.';
  end case;
end $$;
-- De las palabras repartidas a este movil, las que siguen valiendo: las borradas o apartadas se quitan tambien alli.
create function public.juegos_lote_vale(movil text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r.entrada order by r.entrada), '[]') from public.juegos_repartos r join public.juegos_entradas e on e.id = r.entrada and e.apartada_en is null
    where r.movil = auth.uid() || ':' || left(juegos_lote_vale.movil, 40) and public.es_miembro() $$;

-- pide: { copia: huella de la que tiene el movil, o null }. Devuelve { copia: { h, v } }, sin v si no ha cambiado.
create function public.copias(pide jsonb, zona text default 'Europe/Madrid') returns jsonb language plpgsql stable set search_path = '' as $$
declare r jsonb := '{}'; k text; h text; v jsonb; n text; x jsonb;
begin
  if (select count(*) from jsonb_object_keys(pide)) > 40 then raise exception 'Algo ha fallado. Prueba otra vez.'; end if;
  for k, h in select * from jsonb_each_text(pide) loop
    v := public.una_copia(k, zona); x := '{}';
    if k = 'encuestas' then x := jsonb_build_object('t', v -> 't'); v := v - 't'; end if; -- la hora del servidor cambia siempre
    -- Que alguien abra la app cambia su ultima vez: eso solo no cuenta como cambio.
    n := md5(coalesce(case when k = 'gente' then (select jsonb_agg(e - 'ultima_vez') from jsonb_array_elements(v) e) else v end, 'null')::text);
    r := r || jsonb_build_object(k, x || jsonb_build_object('h', n) || case when n is distinct from h then jsonb_build_object('v', v) else '{}' end);
  end loop;
  return r;
end $$;

-- El inicio, igual: con "tengo", lo que no ha cambiado no viaja.
drop function public.inicio_todo(timestamptz, jsonb, boolean);
create function public.inicio_todo(desde timestamptz default null, usos jsonb default null, abre boolean default false, tengo jsonb default null) returns jsonb language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare r jsonb := '{}'; k text; v jsonb;
begin
  if not public.es_miembro() then return jsonb_build_object('gente', case when tengo is null then '[]'::jsonb else public.copias('{"gente": null}') -> 'gente' end); end if;
  foreach k in array array['usos', 'orden', 'contadores', 'porras', 'novedades', 'enlaces', 'encuestas', 'tablon', 'cartas'] || case when abre then array['latido', 'gente', 'avisos', 'push'] else '{}' end loop
    begin
      v := null;
      if tengo is not null and k in ('contadores', 'porras', 'encuestas', 'gente') then v := public.copias(jsonb_build_object(k, tengo -> k)) -> k;
      else case k
        when 'usos' then if usos is not null then perform public.herramientas_usar(usos); v := 'true'; end if;
        when 'orden' then v := (select jsonb_build_object('usos', o.usos, 'orden', o.orden, 'inicio', o.inicio) from public.herramientas_orden o where o.usuario = auth.uid()); v := coalesce(v, '{}');
        when 'contadores' then v := public.contadores_todo();
        when 'porras' then v := public.porras_todo();
        when 'novedades' then v := to_jsonb(public.novedades());
        when 'enlaces' then v := public.enlaces_mios();
        when 'encuestas' then v := public.encuestas_lista();
        when 'tablon' then v := public.cartas_tablon();
        when 'cartas' then v := public.cartas_novedades(desde);
        when 'latido' then perform public.latido();
        when 'gente' then v := (select coalesce(jsonb_agg(to_jsonb(u)), '[]') from public.usuarios u);
        when 'avisos' then v := (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (select a.id, a.tipo, a.titulo, a.texto, a.ruta, a.origen from public.avisos a where not a.visto order by a.id desc limit 50) x);
        when 'push' then v := jsonb_build_object('app', public.push_app());
      end case; end if;
      if v is not null then r := r || jsonb_build_object(k, v); end if;
    exception when others then raise warning 'inicio_todo %: %', k, sqlerrm;
    end;
  end loop;
  return r;
end $$;

-- 2. Juegos de sala: el mazo -----------------------------------------------------------------------------------------------------
-- Al empezar se eligen las entradas de todas las rondas y se guardan donde nadie las ve (juegos_secretos, ronda 0). Cada una sale, y
-- cuenta como usada, al llegar su ronda. Se evitan las que esperan en el mazo de otra sala.
create function public.juegos_mazo(s uuid, b text, n integer, tonos text[], categoria text) returns void language sql security definer set search_path = '' as $$
  select public.juegos_guardar(s, 0, 'mazo', (select coalesce(jsonb_agg(k.id order by k.o), '[]') from (
    select e.id, row_number() over (order by exists (select 1 from public.juegos_secretos z where z.clave = 'mazo' and z.sala <> juegos_mazo.s and z.valor ? e.id::text), e.ultima_vez nulls first, random()) o
      from public.juegos_entradas e where e.bote = b and e.apartada_en is null and (b <> 'preguntas' or e.tono = any (tonos))
        and (juegos_mazo.categoria is null or e.extra ->> 'categoria' = juegos_mazo.categoria)) k where k.o <= n)) $$;
-- La de la ronda k. Si entretanto la han borrado o apartado, otra que no este en el mazo.
create function public.juegos_del_mazo(s uuid, k integer, b text, tonos text[], categoria text) returns public.juegos_entradas language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas; m jsonb := coalesce(public.juegos_secreto(s, 0, 'mazo'), '[]'); u uuid[];
begin
  select usadas into u from public.juegos_salas where id = s;
  update public.juegos_entradas e set ultima_vez = clock_timestamp(), veces = e.veces + 1
    where e.id = (m ->> (k - 1))::uuid and e.apartada_en is null and not e.id = any (u) returning * into x;
  if x.id is null then x := public.juegos_sacar_interno(b, u || public.juegos_ids(m), tonos, categoria); end if;
  return x;
end $$;

do $$ declare c record; def text; begin
  for c in select * from (values
    ('public.juegos_ronda(uuid)', $a$p := public.juegos_sacar_interno(b, x.usadas, null, cat);$a$, $a$p := public.juegos_del_mazo(s, k, b, null, cat);$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$    if x.juego <> 'ranking' then perform public.juegos_ronda(s); return; end if;$a$,
     $a$    if x.juego in ('contesta', 'impostor') then perform public.juegos_mazo(s, x.juego, (q ->> 'rondas')::integer, null, case when x.juego = 'impostor' then o ->> 'categoria' end); end if;
    if x.juego <> 'ranking' then perform public.juegos_ronda(s); return; end if;$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$public.juegos_sacar_interno('contesta', x.usadas, null)$a$, $a$public.juegos_sacar_interno('contesta', x.usadas || public.juegos_ids(public.juegos_secreto(s, 0, 'mazo')), null)$a$),
    ('public.juegos_sala_siguiente(uuid)', $a$  p := public.juegos_sacar_interno('preguntas', x.usadas, x.tonos);$a$, $a$  if x.ronda = 0 then perform public.juegos_mazo(s, 'preguntas', 100, x.tonos, null); end if;
  p := public.juegos_del_mazo(s, x.ronda + 1, 'preguntas', x.tonos, null);$a$),
    -- ¿Quien soy?: primero, las que no tiene ningun otro movil.
    ('public.juegos_lote(text,uuid[],uuid[],uuid[])', $a$order by exists (select 1 from public.juegos_repartos r where r.entrada = e.id and r.en > now() - interval '12 hours'), e.ultima_vez$a$,
     $a$order by (select count(*) from public.juegos_repartos r where r.entrada = e.id and r.movil <> q), e.ultima_vez$a$)
  ) as x(f, viejo, nuevo) loop
    def := replace(pg_get_functiondef(c.f::regprocedure), E'\r', '');
    if position(c.viejo in def) = 0 then raise exception 'No esta lo que habia que cambiar en %: %', c.f, left(c.viejo, 80); end if;
    execute replace(def, c.viejo, c.nuevo);
  end loop;
end $$;

-- 3. Permisos --------------------------------------------------------------------------------------------------------------------
revoke execute on function public.una_copia(text, text), public.copias(jsonb, text), public.inicio_todo(timestamptz, jsonb, boolean, jsonb), public.juegos_lote_vale(text),
  public.juegos_mazo(uuid, text, integer, text[], text), public.juegos_del_mazo(uuid, integer, text, text[], text) from public, anon, authenticated;
grant execute on function public.una_copia(text, text), public.copias(jsonb, text), public.inicio_todo(timestamptz, jsonb, boolean, jsonb), public.juegos_lote_vale(text) to authenticated;
