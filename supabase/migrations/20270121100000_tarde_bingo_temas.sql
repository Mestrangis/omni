-- Un tema por modo, Contadores (anotar tarde, ganadores con empates, foto siempre, intensidad y detalles) y Bingo con
-- cartones que escribe cada uno.

-- 1. TEMA DE LA BASE: uno para el modo claro y otro para el oscuro ------------------------------------------------------
-- "tema" se sigue guardando: es el que leen las versiones anteriores y el que vale si no hay uno propio del modo.
alter table public.usuarios drop constraint usuarios_apariencia_ok;
update public.usuarios set apariencia = apariencia || jsonb_build_object('tema_claro', apariencia -> 'tema', 'tema_oscuro', apariencia -> 'tema')
  where apariencia ? 'tema' and not apariencia ? 'tema_claro' and not apariencia ? 'tema_oscuro';
alter table public.usuarios add constraint usuarios_apariencia_ok check (
  jsonb_typeof(apariencia) = 'object' and pg_column_size(apariencia) < 2000
  and coalesce(apariencia ->> 'tema', 'clasico') in ('clasico', 'grafito', 'tapete', 'cartel', 'nacar', 'atardecer', 'neon', 'papel', 'foto')
  and coalesce(apariencia ->> 'tema_claro', 'clasico') in ('clasico', 'grafito', 'tapete', 'cartel', 'nacar', 'atardecer', 'neon', 'papel', 'foto')
  and coalesce(apariencia ->> 'tema_oscuro', 'clasico') in ('clasico', 'grafito', 'tapete', 'cartel', 'nacar', 'atardecer', 'neon', 'papel', 'foto')
  and coalesce(apariencia ->> 'acento', '#000000') ~ '^#[0-9A-Fa-f]{6}$'
  and coalesce(apariencia ->> 'foto', 'https://res.cloudinary.com/x') ~ '^https://res\.cloudinary\.com/[^"''()\\[:space:]]+$'
  and coalesce(apariencia ->> 'textos', 'auto') in ('auto', 'claro', 'oscuro')
  and (not apariencia ? 'velo' or (jsonb_typeof(apariencia -> 'velo') = 'number' and (apariencia ->> 'velo')::numeric between 0 and 80))
);

-- 2. CONTADORES --------------------------------------------------------------------------------------------------------
alter table public.contadores
  add column margen_horas integer not null default 24 check (margen_horas between 0 and 720), -- para anotar tarde; 0: sin margen
  add column foto_siempre boolean not null default false,   -- el gesto corto tambien abre la camara
  add column tema_intensidad integer not null default 50 check (tema_intensidad between 0 and 100),
  add column tema_detalles boolean not null default true,   -- los dibujos de los temas que los tienen
  add column color_auto boolean not null default false;     -- color_numero lo ha elegido la app segun el fondo
grant insert (margen_horas, foto_siempre, tema_intensidad, tema_detalles, color_auto),
  update (margen_horas, foto_siempre, tema_intensidad, tema_detalles, color_auto) on public.contadores to authenticated;
-- Contadores en los que cada uno ha apagado "foto siempre" para si mismo.
alter table public.usuarios add column contadores_sin_foto uuid[] not null default '{}' check (cardinality(contadores_sin_foto) <= 500);
grant update (contadores_sin_foto) on public.usuarios to authenticated;

-- Anotado tarde: creado_en es la hora aproximada de esa noche y anotado_en, cuando se apunto de verdad. Nadie puede
-- escribir estas columnas desde la app: solo las pone contador_anotar_tarde().
alter table public.contador_entradas
  add column tarde boolean not null default false,
  add column anotado_en timestamptz;

create or replace function public.guardar_contador(d jsonb, miembros jsonb default '[]') returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid := (d ->> 'id')::uuid;
begin
  if exists (select 1 from public.contadores where id = v_id) then
    update public.contadores set titulo = d ->> 'titulo', sujeto_usuario = (d ->> 'sujeto_usuario')::uuid,
      sujeto_texto = d ->> 'sujeto_texto', valor_inicial = coalesce((d ->> 'valor_inicial')::integer, 0),
      desde = (d ->> 'desde')::timestamptz, hasta = (d ->> 'hasta')::timestamptz, imagen_url = d ->> 'imagen_url',
      color_fondo = d ->> 'color_fondo', color_numero = d ->> 'color_numero', tipografia = d ->> 'tipografia',
      visibilidad = d ->> 'visibilidad', grupo_permiso = d ->> 'grupo_permiso',
      mostrar_desde = coalesce((d ->> 'mostrar_desde')::boolean, mostrar_desde),
      abierta = coalesce((d ->> 'abierta')::boolean, abierta), periodo = coalesce(d ->> 'periodo', periodo),
      periodo_inicio = coalesce((d ->> 'periodo_inicio')::integer, periodo_inicio),
      periodo_fin = coalesce((d ->> 'periodo_fin')::integer, periodo_fin), zona = coalesce(d ->> 'zona', zona),
      tema = case when d ? 'tema' then d ->> 'tema' else tema end,
      tema_letra = coalesce((d ->> 'tema_letra')::boolean, tema_letra),
      tema_suma = coalesce((d ->> 'tema_suma')::boolean, tema_suma),
      tema_quieto = coalesce((d ->> 'tema_quieto')::boolean, tema_quieto),
      margen_horas = coalesce((d ->> 'margen_horas')::integer, margen_horas),
      foto_siempre = coalesce((d ->> 'foto_siempre')::boolean, foto_siempre),
      tema_intensidad = coalesce((d ->> 'tema_intensidad')::integer, tema_intensidad),
      tema_detalles = coalesce((d ->> 'tema_detalles')::boolean, tema_detalles),
      color_auto = coalesce((d ->> 'color_auto')::boolean, false) -- una version vieja elige el color a mano
    where id = v_id;
    if not found then raise exception 'No puedes editar este marcador'; end if;
  else
    insert into public.contadores (id, titulo, tipo, sujeto_usuario, sujeto_texto, valor_inicial, desde, hasta,
      imagen_url, color_fondo, color_numero, tipografia, visibilidad, grupo_permiso, mostrar_desde,
      abierta, periodo, periodo_inicio, periodo_fin, zona, tema, tema_letra, tema_suma, tema_quieto,
      margen_horas, foto_siempre, tema_intensidad, tema_detalles, color_auto)
    values (v_id, d ->> 'titulo', d ->> 'tipo', (d ->> 'sujeto_usuario')::uuid, d ->> 'sujeto_texto',
      coalesce((d ->> 'valor_inicial')::integer, 0), (d ->> 'desde')::timestamptz, (d ->> 'hasta')::timestamptz,
      d ->> 'imagen_url', d ->> 'color_fondo', d ->> 'color_numero', d ->> 'tipografia',
      d ->> 'visibilidad', d ->> 'grupo_permiso', coalesce((d ->> 'mostrar_desde')::boolean, true),
      coalesce((d ->> 'abierta')::boolean, true), coalesce(d ->> 'periodo', 'noche'),
      coalesce((d ->> 'periodo_inicio')::integer, 1080), coalesce((d ->> 'periodo_fin')::integer, 480),
      coalesce(d ->> 'zona', 'Europe/Madrid'), d ->> 'tema', coalesce((d ->> 'tema_letra')::boolean, true),
      coalesce((d ->> 'tema_suma')::boolean, true), coalesce((d ->> 'tema_quieto')::boolean, false),
      coalesce((d ->> 'margen_horas')::integer, 24), coalesce((d ->> 'foto_siempre')::boolean, false),
      coalesce((d ->> 'tema_intensidad')::integer, 50), coalesce((d ->> 'tema_detalles')::boolean, true),
      coalesce((d ->> 'color_auto')::boolean, false));
  end if;
  delete from public.contador_miembros where contador_id = v_id;
  insert into public.contador_miembros (contador_id, usuario_id, permiso)
    select v_id, (m ->> 'usuario_id')::uuid, m ->> 'permiso' from jsonb_array_elements(miembros) m;
  if jsonb_typeof(d -> 'participantes') = 'array' then
    delete from public.contador_participantes where contador_id = v_id
      and usuario_id not in (select (x #>> '{}')::uuid from jsonb_array_elements(d -> 'participantes') x);
    insert into public.contador_participantes (contador_id, usuario_id)
      select v_id, (x #>> '{}')::uuid from jsonb_array_elements(d -> 'participantes') x on conflict do nothing;
  end if;
  return v_id;
end $$;

-- Noches (o dias) ya cerradas en las que todavia se puede anotar, con su hora limite. Si se cambio el horario despues,
-- una noche con anotaciones conserva el cierre que tenia. No cuentan las que acabaron antes de crear la competicion.
create function public.competicion_tardias(c uuid) returns table (clave date, desde timestamptz, hasta timestamptz, limite timestamptz)
language sql stable set search_path = '' as $$
  select x.clave, x.desde, x.hasta, x.hasta + make_interval(hours => x.margen_horas)
  from (select k.margen_horas, k.creado_en, d::date clave, public.competicion_inicio(k.periodo, k.periodo_inicio, k.zona, d::date) desde,
      coalesce((select max(e.periodo_fin) from public.contador_entradas e where e.contador_id = k.id and e.periodo = d::date),
        public.competicion_fin(k.periodo, k.periodo_inicio, k.periodo_fin, k.zona, d::date)) hasta
    from public.contadores k, generate_series((now() at time zone k.zona)::date - (k.margen_horas / 24 + 3), (now() at time zone k.zona)::date, interval '1 day') d
    where k.id = c and k.tipo = 'competicion' and k.periodo <> 'ninguno' and k.margen_horas > 0) x
  where x.hasta <= now() and now() < x.hasta + make_interval(hours => x.margen_horas) and x.hasta > x.creado_en
  order by x.clave desc
$$;

-- Como antes; las anotadas tarde traen ya su hora y su noche, y se cuelan en su sitio de la cuenta de esa persona.
create or replace function public.entradas_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.contadores; delta integer := 0; suyo integer;
begin
  new.autor := auth.uid();
  new.texto := nullif(btrim(new.texto), '');
  select * into c from public.contadores where id = new.contador_id for update;
  if not found then raise exception 'No existe el marcador'; end if;
  if new.tarde then new.anotado_en := clock_timestamp();
  else new.creado_en := clock_timestamp(); new.anotado_en := null; end if;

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
      if new.tarde then
        -- Dos a la misma hora se separan un poco: el orden de la cuenta va por creado_en.
        while exists (select 1 from public.contador_entradas where contador_id = c.id and creado_en = new.creado_en) loop
          new.creado_en := new.creado_en + interval '1 millisecond';
        end loop;
        select count(*)::integer + 1 into new.valor from public.contador_entradas
          where contador_id = c.id and para = new.para and tipo = 'suma' and creado_en < new.creado_en;
        update public.contador_entradas set valor = valor + 1
          where contador_id = c.id and para = new.para and creado_en > new.creado_en and valor is not null;
      else
        select count(*)::integer + 1 into new.valor from public.contador_entradas
          where contador_id = c.id and para = new.para and tipo = 'suma';
        new.periodo := public.competicion_periodo(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.creado_en);
        new.periodo_fin := public.competicion_fin(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.periodo);
      end if;
    end if;
    update public.contadores set valor = c.valor + delta, ultima_en = greatest(c.ultima_en, new.creado_en) where id = c.id;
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
end $$;
-- Las tardias no avisan: ni adelantan a nadie en la noche en curso ni son de ahora.
drop trigger avisar on public.contador_entradas;
create trigger avisar after insert on public.contador_entradas for each row when (new.tipo = 'suma' and not new.tarde) execute function public.entradas_avisar();

-- Anotar una olvidada, de una en una y solo para uno mismo. minuto: hora aproximada, en minutos del dia (0 a 1439) y en la
-- hora de la competicion. id: para que un reintento no la apunte dos veces.
create function public.contador_anotar_tarde(c uuid, noche date, minuto integer, nota text default null, imagen text default null, id uuid default gen_random_uuid()) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.contadores; n record; t timestamptz;
begin
  if not public.contador_ve(c) or not exists (select 1 from public.contador_participantes p where p.contador_id = c and p.usuario_id = auth.uid()) then
    raise exception 'No participas en esta competición.' using errcode = 'P0001';
  end if;
  select * into k from public.contadores x where x.id = c for update;
  if k.archivado then raise exception 'Esta competición está archivada.'; end if;
  if exists (select 1 from public.contador_entradas e where e.id = id and e.contador_id = c and e.autor = auth.uid()) then return id; end if;
  select * into n from public.competicion_tardias(c) x where x.clave = noche;
  if not found then raise exception 'Ya no se puede anotar en esa noche.'; end if;
  if minuto is null or minuto not between 0 and 1439 then raise exception 'Pon una hora aproximada.'; end if;
  t := (noche::timestamp + make_interval(mins => minuto)) at time zone k.zona;
  if t < n.desde then t := ((noche + 1)::timestamp + make_interval(mins => minuto)) at time zone k.zona; end if;
  if t < n.desde or t >= n.hasta then raise exception 'Esa hora no entra en el horario de esa noche.'; end if;
  insert into public.contador_entradas (id, contador_id, tipo, texto, imagen_url, para, tarde, creado_en, periodo, periodo_fin)
    values (id, c, 'suma', nota, nullif(imagen, ''), auth.uid(), true, t, noche, n.hasta);
  return id;
end $$;

-- Como antes, y ademas: todos los ganadores de cada noche ("usuarios"; "usuario" es el primero, para versiones anteriores),
-- si aun es provisional (sigue abierto el margen) y las noches en las que se puede anotar tarde.
create or replace function public.competiciones_estado(ids uuid[] default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with k as (select * from public.contadores where tipo = 'competicion' and (ids is null or id = any (ids))),
  act as (select k.id, public.competicion_actual(k.periodo, k.periodo_inicio, k.periodo_fin, k.zona) a from k),
  e as (select contador_id, para, periodo, periodo_fin, creado_en, case tipo when 'suma' then 1 else -1 end d
    from public.contador_entradas where tipo in ('suma', 'resta') and contador_id in (select id from k)),
  tot as (select contador_id, para, sum(d)::integer n from e group by 1, 2),
  ahora as (select e.contador_id, e.para, sum(e.d)::integer n from e join act on act.id = e.contador_id
    where e.periodo = (act.a ->> 'clave')::date group by 1, 2),
  por as (select contador_id, periodo, para, sum(d)::integer n, max(creado_en) ultima, max(periodo_fin) fin
    from e where periodo is not null and para is not null group by 1, 2, 3),
  pos as (select *, rank() over (partition by contador_id, periodo order by n desc) puesto,
    max(fin) over (partition by contador_id, periodo) cierre from por where n > 0),
  gan as (select contador_id, periodo, max(n) n, max(cierre) fin, jsonb_agg(para order by ultima) usuarios
    from pos where puesto = 1 and cierre <= now() group by 1, 2)
  select coalesce(jsonb_object_agg(k.id, jsonb_build_object(
    'actual', (select a from act where act.id = k.id),
    'participantes', (select coalesce(jsonb_agg(jsonb_build_object('usuario', p.usuario_id, 'unido_en', p.unido_en,
        'total', coalesce(t.n, 0), 'actual', coalesce(h.n, 0)) order by coalesce(h.n, 0) desc, coalesce(t.n, 0) desc, p.unido_en), '[]')
      from public.contador_participantes p
      left join tot t on t.contador_id = k.id and t.para = p.usuario_id
      left join ahora h on h.contador_id = k.id and h.para = p.usuario_id
      where p.contador_id = k.id),
    'ganadores', (select coalesce(jsonb_agg(jsonb_build_object('periodo', g.periodo, 'usuario', g.usuarios -> 0, 'usuarios', g.usuarios, 'n', g.n, 'fin', g.fin,
        'provisional', now() < g.fin + make_interval(hours => k.margen_horas)) order by g.periodo desc), '[]')
      from (select * from gan where gan.contador_id = k.id order by periodo desc limit 60) g),
    'tardias', (select coalesce(jsonb_agg(to_jsonb(t) order by t.clave desc), '[]') from public.competicion_tardias(k.id) t))), '{}')
  from k
$$;

revoke execute on function public.competicion_tardias(uuid), public.contador_anotar_tarde(uuid, date, integer, text, text, uuid) from public, anon;
grant execute on function public.competicion_tardias(uuid), public.contador_anotar_tarde(uuid, date, integer, text, text, uuid) to authenticated;

-- 3. BINGO: cada uno escribe su carton ----------------------------------------------------------------------------------
-- La fila sigue igual por fuera: cartones { usuario: [posiciones] } y marcas por posicion en "frases". Ahora cada casilla de
-- cada persona tiene su propia posicion, asi que lo que marca uno no toca el carton de los demas.
--   frases: [{ id, texto }]  texto null: casilla sin escribir; id: la idea del bote de la que salio, si no se ha cambiado.
drop function public.bingo_crear(text, uuid[], integer, boolean, uuid[], boolean);
create function public.bingo_crear(nombre text, jugadores uuid[], lado integer, diagonales boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare yo uuid := auth.uid(); n integer := lado * lado; j uuid[]; nueva uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  nombre := regexp_replace(btrim(coalesce(nombre, '')), '\s+', ' ', 'g');
  if char_length(nombre) not between 1 and 40 then raise exception 'Ponle un nombre a la partida (máximo 40 letras).'; end if;
  if lado is null or lado not in (4, 5) then raise exception 'El cartón es de 4×4 o de 5×5.'; end if;
  select array_agg(x.id order by x.id = yo desc, x.nombre) into j from public.usuarios x where x.activo and (x.id = any (jugadores) or x.id = yo);
  if cardinality(j) < 2 then raise exception 'Elige al menos a otra persona.'; end if;
  insert into public.bingo_partidas (nombre, creador, lado, diagonales, jugadores, frases, cartones) values (nombre, yo, lado, coalesce(diagonales, false), j,
    (select jsonb_agg('{"id": null, "texto": null}'::jsonb) from generate_series(1, n * cardinality(j))),
    (select jsonb_object_agg(q.u, (select jsonb_agg((q.o - 1) * n + i order by i) from generate_series(0, n - 1) i)) from unnest(j) with ordinality q(u, o)))
    returning id into nueva;
  perform public.avisar(j, 'bingo-invita', nombre, (select x.nombre from public.usuarios x where x.id = yo) || ' te ha metido en un bingo: escribe tu cartón', '#/bingo/' || nueva, nueva);
  return nueva;
end $$;
-- La llamada de las versiones anteriores, que repartian los cartones desde el bote.
create function public.bingo_crear(nombre text, jugadores uuid[], lado integer, diagonales boolean, elegidas uuid[], resto boolean) returns uuid
language plpgsql set search_path = '' as $$
begin raise exception 'El bingo ha cambiado: cierra Putedex y vuelve a abrirlo para actualizarlo.'; end $$;

-- Escribe casillas de mi carton: [{ i: casilla (desde 0), texto, id }]. Texto vacio: la deja en blanco. Se puede hasta que
-- marco la primera; desde entonces mi carton no cambia.
create function public.bingo_escribir(p uuid, casillas jsonb) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.bingo_partidas := public.bingo_mia(p); yo text := auth.uid()::text; mio jsonb; f jsonb; k jsonb; i integer; t text; idea uuid; n integer;
begin
  perform public.castigo_mirar('bingo');
  mio := x.cartones -> yo; n := x.lado * x.lado; f := x.frases;
  if exists (select 1 from jsonb_array_elements(x.marcas) m where mio @> (m -> 'f')) then raise exception 'Ya has marcado alguna: tu cartón no se puede cambiar.'; end if;
  if jsonb_typeof(casillas) is distinct from 'array' or jsonb_array_length(casillas) not between 1 and n then raise exception 'No hay nada que guardar.'; end if;
  for k in select * from jsonb_array_elements(casillas) loop
    i := (k ->> 'i')::integer;
    if i is null or i not between 0 and n - 1 then raise exception 'Esa casilla no existe.'; end if;
    t := nullif(regexp_replace(btrim(coalesce(k ->> 'texto', '')), '\s+', ' ', 'g'), '');
    if char_length(t) > 40 then raise exception 'En cada casilla caben 40 letras.'; end if;
    select e.id into idea from public.juegos_entradas e where e.bote = 'bingo' and e.id = (k ->> 'id')::uuid and e.texto = t;
    if idea is not null and f -> ((mio ->> i)::integer) ->> 'id' is distinct from idea::text then
      update public.juegos_entradas e set veces = e.veces + 1, ultima_vez = now() where e.id = idea;
    end if;
    f := jsonb_set(f, array[mio ->> i], jsonb_build_object('id', idea, 'texto', t));
  end loop;
  if exists (select 1 from jsonb_array_elements_text(mio) c where f -> (c::integer) ->> 'texto' is not null
      group by public.juegos_normal(f -> (c::integer) ->> 'texto') having count(*) > 1) then
    raise exception 'Eso ya está en otra casilla de tu cartón.';
  end if;
  update public.bingo_partidas set frases = f, cambios = cambios + 1 where id = p;
end $$;

-- "Ha pasado": cada uno marca en su carton, cuando lo tiene entero escrito.
create or replace function public.bingo_marcar(p uuid, f integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.bingo_partidas := public.bingo_mia(p); mio jsonb; ya jsonb; marca jsonb; todas jsonb; gana jsonb; t record; quien text;
begin
  mio := x.cartones -> (auth.uid()::text);
  if f is null or not mio @> to_jsonb(f) then raise exception 'Esa casilla no es de tu cartón.'; end if;
  if exists (select 1 from jsonb_array_elements_text(mio) c where x.frases -> (c::integer) ->> 'texto' is null) then
    raise exception 'Termina de escribir tu cartón para empezar a marcar.';
  end if;
  select m into ya from jsonb_array_elements(x.marcas) m where (m ->> 'f')::int = f;
  if ya is not null then return jsonb_build_object('estado', 'ya', 'marca', ya, 'cartones', 1); end if;
  marca := jsonb_build_object('id', gen_random_uuid(), 'f', f, 'u', auth.uid(), 'c', now());
  todas := x.marcas || marca;
  gana := public.bingo_premios(x.cartones, todas, x.lado, x.diagonales);
  update public.bingo_partidas set marcas = todas, premios = gana, cambios = cambios + 1 where id = p;
  -- Un aviso por premio nuevo; si alguien hace linea y bingo a la vez, solo el bingo.
  for t in select r ->> 'u' u, max(r ->> 'tipo') filter (where r ->> 'tipo' = 'bingo') bingo from jsonb_array_elements(gana) r where r -> 'm' = marca -> 'id' group by 1 loop
    quien := coalesce((select nombre from public.usuarios where id = t.u::uuid), 'Alguien');
    perform public.avisar(array_remove(x.jugadores, t.u::uuid), 'bingo-canta', x.nombre,
      quien || case when t.bingo is null then ' ha cantado línea' else ' ha cantado ¡BINGO!' end, '#/bingo/' || p, p, (marca ->> 'id')::uuid);
    perform public.avisar(array[t.u::uuid], 'bingo-canta', x.nombre,
      case when t.bingo is null then '¡Línea! La has cantado tú' else '¡BINGO! Lo has cantado tú' end, '#/bingo/' || p, p, (marca ->> 'id')::uuid);
  end loop;
  return jsonb_build_object('estado', 'marcada', 'marca', marca, 'cartones', 1);
end $$;

-- El bote es inspiracion para todos: lo ve entero cualquiera. Las noches se cuentan por partida, no por casilla.
create or replace function public.bingo_frases() returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (
    select (f.x ->> 'id')::uuid id, count(distinct p.id) noches, count(distinct p.id) filter (where p.marcas @> jsonb_build_array(jsonb_build_object('f', f.n - 1))) pasadas
    from public.bingo_partidas p, jsonb_array_elements(p.frases) with ordinality f(x, n) where f.x ->> 'id' is not null group by 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto, 'autor', e.autor, 'noches', coalesce(s.noches, 0), 'pasadas', coalesce(s.pasadas, 0))
    order by coalesce(e.autor = auth.uid(), false) desc, e.creado_en desc, e.texto), '[]')
  from public.juegos_entradas e left join s on s.id = e.id
  where e.bote = 'bingo' and public.es_miembro()
$$;

revoke execute on function public.bingo_crear(text, uuid[], integer, boolean), public.bingo_crear(text, uuid[], integer, boolean, uuid[], boolean),
  public.bingo_escribir(uuid, jsonb) from public, anon;
grant execute on function public.bingo_crear(text, uuid[], integer, boolean), public.bingo_crear(text, uuid[], integer, boolean, uuid[], boolean),
  public.bingo_escribir(uuid, jsonb) to authenticated;

-- Las primeras ideas. Son una fila mas del bote: se editan y se quitan desde Moderacion.
insert into public.juegos_entradas (bote, texto, normal, autor)
select 'bingo', t, public.juegos_normal(t), null from unnest(array[
  'Alguien pierde el móvil', 'Alguien se va sin despedirse', 'Alguien escribe a su ex', 'Alguien se queda dormido en el sitio', 'Se rompe un vaso',
  'Alguien pierde la chaqueta', 'Acabamos comiendo un kebab', 'Alguien dice «la última y nos vamos»', 'Suena la misma canción dos veces', 'Alguien liga',
  'Alguien recibe calabazas', 'Alguien llora', 'Alguien se cae', 'Nos echan de un sitio', 'Alguien invita a una ronda', 'Alguien hace un amigo desconocido',
  'Alguien se pone a cantar', 'Alguien promete no volver a beber', 'Discutimos por adónde ir', 'Alguien llega más de una hora tarde',
  'Alguien manda un audio larguísimo', 'Vemos amanecer']) t
on conflict do nothing;

-- 4. TUTORIALES --------------------------------------------------------------------------------------------------------
insert into public.tutoriales (id, nombre, pantallas, defecto)
select id, nombre, p, p from (values
('contadores', 'Contadores · Cómo se usan', $j$[
  {"id": "corto", "titulo": "Desliza un poco: +1", "texto": "Arrastra la franja a la derecha y suéltala al ver el +1. Queda apuntado al momento y tienes unos segundos para deshacerlo."},
  {"id": "largo", "titulo": "Desliza más: +1 y foto", "texto": "Si sigues arrastrando, la franja cambia y sale una cámara: al soltar se apunta el +1 y se abre la cámara. Si no haces la foto, el +1 se queda."},
  {"id": "dentro", "titulo": "Toca para entrar", "texto": "Dentro están el registro, las fotos y las noches anteriores. En las competiciones también puedes anotar lo que se te olvidó anoche."}
]$j$::jsonb),
('contadores-crear', 'Contadores · Foto siempre y margen', $j$[
  {"id": "foto", "titulo": "Foto siempre", "texto": "Si la activas, el gesto corto también abre la cámara. Cada uno puede quitárselo para sí mismo desde el menú del contador."},
  {"id": "margen", "titulo": "Margen para lo olvidado", "texto": "En las competiciones por noches, eliges cuántas horas hay para anotar lo olvidado cuando se cierra la noche. Mientras tanto, el ganador es provisional."}
]$j$::jsonb)
) v(id, nombre, p);
