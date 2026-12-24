-- Juegos: partidas ligeras (el aviso lleva la sala entera y casi nadie pregunta), 15 personas, salas que se cierran solas y a la vista,
-- las pistas de Sintonia al principio, datos de cada partida para el admin y lotes de palabras para ¿Quien soy?.

-- Lo que quedara abierto se cierra.
update public.juegos_salas set estado = 'cerrada' where estado <> 'cerrada';
delete from public.juegos_secretos where true;
delete from public.juegos_votos where true;

create or replace function public.juegos_maximo(j text) returns integer language sql immutable set search_path = '' as $$ select 15 $$;

-- abrio: quien creo la sala (creador es quien la lleva ahora). esperando_desde: para cerrar las que no empiezan.
alter table public.juegos_salas
  add column abrio uuid default auth.uid() references public.usuarios (id) on delete set null,
  add column esperando_desde timestamptz not null default now();
create index juegos_entradas_bote on public.juegos_entradas (bote);

-- DATOS DE CADA PARTIDA ====================================================
create table public.juegos_partidas (
  id uuid primary key default gen_random_uuid(),
  sala uuid not null, -- sin referencia: las salas cerradas se borran y esto se queda
  juego text not null,
  jugadores integer not null default 0,
  rondas integer not null default 0,
  empezo timestamptz not null default now(),
  acabo timestamptz,
  completa boolean not null default false,
  avisos integer not null default 0,   -- mensajes de Realtime (uno por movil que lo recibe)
  pico integer not null default 0      -- los de su segundo con mas
);
create index juegos_partidas_sala on public.juegos_partidas (sala, empezo desc);
create table public.juegos_partidas_gente (
  partida uuid not null references public.juegos_partidas (id) on delete cascade,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  movil text not null default '',
  jugadas integer not null default 0,
  retraso integer,   -- ms de media desde que toca hasta que el servidor contesta
  peor integer,
  llegada integer,   -- ms de media que tarda en llegarle lo que hacen los demas
  reconexiones integer not null default 0,
  errores integer not null default 0,
  primary key (partida, usuario)
);
-- Lo ultimo que se ha avisado de cada sala.
create table public.juegos_avisadas (
  sala uuid primary key references public.juegos_salas (id) on delete cascade,
  v integer not null,
  firma text not null,
  lista text not null,
  en timestamptz not null,
  segundo timestamptz,
  cuantos integer not null default 0
);
-- Palabras de ¿Quien soy? que tiene guardadas cada movil.
create table public.juegos_repartos (
  entrada uuid not null references public.juegos_entradas (id) on delete cascade,
  movil text not null,
  en timestamptz not null default now(),
  primary key (entrada, movil)
);
create index juegos_repartos_movil on public.juegos_repartos (movil);
do $$ declare t text; begin
  foreach t in array array['juegos_partidas', 'juegos_partidas_gente', 'juegos_avisadas', 'juegos_repartos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

create function public.juegos_apunta() returns trigger language plpgsql security definer set search_path = '' as $$
declare q uuid;
begin
  if old.estado = 'esperando' and new.estado in ('jugando', 'votando') then
    insert into public.juegos_partidas (sala, juego, jugadores) values (new.id, new.juego, cardinality(new.dentro));
    return null;
  end if;
  if new.ronda is not distinct from old.ronda and new.estado = old.estado and cardinality(new.dentro) <= cardinality(old.dentro)
    and (new.datos ->> 'fase') is not distinct from (old.datos ->> 'fase') then return null; end if;
  select p.id into q from public.juegos_partidas p where p.sala = new.id order by p.empezo desc limit 1;
  update public.juegos_partidas p set rondas = greatest(p.rondas, least(new.ronda, 999)), jugadores = greatest(p.jugadores, cardinality(new.dentro)),
    completa = p.completa or coalesce(new.datos ->> 'fase' = 'final', false),
    acabo = case when p.acabo is null and (new.datos ->> 'fase' = 'final' or new.estado in ('cerrada', 'esperando')) then clock_timestamp() else p.acabo end
    where p.id = q and p.acabo is null;
  return null;
end $$;
create trigger juegos_salas_apunta after update on public.juegos_salas for each row execute function public.juegos_apunta();

-- AVISAR A LA SALA =========================================================
-- Un aviso por cambio, con la sala entera: quien lo recibe no tiene que preguntar. Si solo cambia quien esta listo, uno cada medio
-- segundo como mucho (el plan gratuito da 100 mensajes por segundo). Devuelve si ha quedado algo sin avisar.
create function public.juegos_difunde(s uuid, forzar boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; a public.juegos_avisadas; f text; li text; n integer; seg timestamptz := date_trunc('second', clock_timestamp()); hay boolean := to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null;
begin
  select * into x from public.juegos_salas where id = s;
  if not found then return false; end if;
  select * into a from public.juegos_avisadas where sala = s;
  if a.v >= x.v then return false; end if;
  f := md5(((to_jsonb(x) - array['v', 'actualizada_en', 'votaron', 'usadas']) || jsonb_build_object('datos', x.datos - 'listos'))::text);
  if not forzar and a.firma = f and a.en > clock_timestamp() - interval '500 milliseconds' then return true; end if;
  li := md5(x.estado || x.dentro::text);
  if hay then
    if a.v is not null then execute 'select realtime.send($1, $2, $3, true)' using jsonb_build_object('sala', to_jsonb(x) - 'usadas', 't', floor(extract(epoch from clock_timestamp()) * 1000)), 'cambio', 'sala:' || s; end if;
    if a.lista is distinct from li then execute 'select realtime.send($1, $2, $3, true)' using '{}'::jsonb, 'cambio', 'salas'; end if;
  end if;
  n := 1 + cardinality(x.dentro);
  insert into public.juegos_avisadas values (s, x.v, f, li, clock_timestamp(), seg, n)
    on conflict (sala) do update set v = excluded.v, firma = excluded.firma, lista = excluded.lista, en = excluded.en, segundo = excluded.segundo,
      cuantos = case when juegos_avisadas.segundo = excluded.segundo then juegos_avisadas.cuantos else 0 end + excluded.cuantos
    returning cuantos into n;
  if x.estado not in ('esperando', 'cerrada') then
    update public.juegos_partidas p set avisos = p.avisos + 1 + cardinality(x.dentro), pico = greatest(p.pico, n) where p.sala = s and p.acabo is null;
  end if;
  return false;
end $$;
create function public.juegos_avisa() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform public.juegos_difunde(new.id); return null; end $$;
-- Al acabar la operacion, aunque la sala se haya tocado varias veces, sale un solo aviso.
create constraint trigger juegos_salas_avisa after insert or update on public.juegos_salas deferrable initially deferred for each row execute function public.juegos_avisa();

-- Quien puede escuchar: la lista, todo el grupo; una sala, quien esta dentro. Nadie puede enviar desde el movil.
create function public.juegos_oye(t text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and (t = 'salas' or exists (select 1 from public.juegos_salas s where 'sala:' || s.id = t and auth.uid() = any (s.dentro))) $$;
do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy "avisos de las salas de juegos" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select public.juegos_oye((select realtime.topic()))))$p$;
  end if;
end $$;
-- Ya no hace falta que Realtime mire cada cambio de la tabla movil por movil.
alter publication supabase_realtime drop table public.juegos_salas;

-- SINTONIA: cada cual recibe sus diales al empezar =========================
-- Interna. n diales con su punto para una persona. Sin repetir mientras queden; si no llegan, se repite el que menos ha salido y nunca dos iguales a la misma.
create function public.juegos_diales(s uuid, u uuid, n integer, dadas uuid[]) returns uuid[] language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; p public.juegos_entradas; mias uuid[] := '{}'; l jsonb := '[]';
begin
  select * into x from public.juegos_salas where id = s;
  for i in 1 .. n loop
    p := public.juegos_sacar_interno('diales', x.usadas || dadas, null);
    if p.id is null then
      select e.* into p from public.juegos_entradas e where e.bote = 'diales'
        order by e.id = any (mias), (select count(*) from unnest(dadas) k where k = e.id), random() limit 1;
    end if;
    if p.id is null then raise exception 'No queda nada en el bote. Meted algo en Contenido.'; end if;
    dadas := dadas || p.id; mias := mias || p.id;
    l := l || jsonb_build_array(jsonb_build_object('id', p.id, 'izq', p.texto, 'der', p.extra ->> 'der', 'punto', round((random() * 100)::numeric, 1), 'pista', null, 'cambiado', false));
  end loop;
  perform public.juegos_guardar(s, 0, 'd:' || u, l);
  return dadas;
end $$;
-- Interna. Ya estan las pistas: se ponen en fila (una de cada persona y luego la segunda) y sale la primera.
create function public.juegos_pistas_listas(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; c jsonb;
begin
  select * into x from public.juegos_salas where id = s;
  select coalesce(jsonb_agg(jsonb_build_object('u', k.u, 'i', z.i - 1) order by z.i, k.o), '[]') into c
    from unnest(public.juegos_ids(x.datos -> 'orden')) with ordinality k(u, o)
    join public.juegos_secretos g on g.sala = s and g.ronda = 0 and g.clave = 'd:' || k.u,
    jsonb_array_elements(g.valor) with ordinality z(e, i) where z.e ->> 'pista' is not null;
  if jsonb_array_length(c) = 0 then perform public.juegos_fin(s); return; end if;
  perform public.juegos_guardar(s, 0, 'cola', c);
  perform public.juegos_poner(s, x.datos || jsonb_build_object('rondas', jsonb_array_length(c)));
  perform public.juegos_ronda(s);
end $$;

create or replace function public.juegos_ronda(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; k integer; o uuid[]; q uuid; p public.juegos_entradas; b text; cat text; j uuid[]; vu integer; co jsonb; di jsonb;
begin
  select * into x from public.juegos_salas where id = s;
  k := x.ronda; o := public.juegos_ids(x.datos -> 'orden');
  if cardinality(x.dentro) < (case when x.juego = 'sintonia' then 2 else public.juegos_minimo(x.juego) end) then perform public.juegos_fin(s); return; end if;
  loop
    k := k + 1;
    if k > (x.datos ->> 'rondas')::integer then perform public.juegos_fin(s); return; end if;
    if x.juego = 'sintonia' then
      co := coalesce(co, public.juegos_secreto(s, 0, 'cola')); q := (co -> (k - 1) ->> 'u')::uuid;
    else q := o[1 + (k - 1) % cardinality(o)]; end if;
    exit when x.juego not in ('sintonia', 'contesta') or q = any (x.dentro); -- le toca a alguien que no esta: se salta
  end loop;
  d := public.juegos_base(x.datos) || jsonb_build_object('juegan', to_jsonb(x.dentro), 'listos', '[]'::jsonb);
  b := case x.juego when 'contesta' then 'contesta' when 'impostor' then 'impostor' end;
  if b is not null then
    cat := case when x.juego = 'impostor' then x.opciones ->> 'categoria' end;
    p := public.juegos_sacar_interno(b, x.usadas, null, cat);
    if p.id is null then p := public.juegos_sacar_interno(b, '{}', null, cat); end if;
    if p.id is null then raise exception 'No queda nada en el bote. Meted algo en Contenido.'; end if;
  end if;
  if x.juego = 'sintonia' then
    di := public.juegos_secreto(s, 0, 'd:' || q) -> (co -> (k - 1) ->> 'i')::integer;
    d := d || jsonb_build_object('fase', 'agujas', 'da', q, 'dial', jsonb_build_object('izq', di -> 'izq', 'der', di -> 'der'), 'pista', di -> 'pista');
    perform public.juegos_guardar(s, k, 'punto', di -> 'punto');
  elsif x.juego = 'contesta' then
    d := d || jsonb_build_object('fase', 'escribiendo', 'prota', q, 'pregunta', p.texto, 'cambiado', false);
  elsif x.juego = 'telepatia' then
    d := d || jsonb_build_object('fase', 'escribiendo');
  elsif x.juego = 'impostor' then
    j := public.juegos_mezclar(x.dentro);
    vu := coalesce((x.opciones ->> 'vueltas')::integer, case when cardinality(j) = 3 then 2 else 1 end);
    d := d || jsonb_build_object('fase', 'papel', 'juegan', to_jsonb(j), 'turno', 0, 'vueltas', vu);
    perform public.juegos_guardar(s, k, 'papel', jsonb_build_object('palabra', p.texto, 'impostor', j[1 + floor(random() * cardinality(j))::integer]) || p.extra);
  end if;
  update public.juegos_salas set ronda = k, usadas = case when p.id is null or p.id = any (usadas) then usadas else usadas || p.id end where id = s;
  perform public.juegos_poner(s, d);
end $$;
create or replace function public.juegos_avanza(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; f text; j uuid[]; l uuid[]; w uuid[]; q uuid; r jsonb; suma jsonb := '{}'; n numeric; m integer; g jsonb; det jsonb; u uuid; t text; iguales jsonb; casi boolean; todos boolean; pa jsonb; pill boolean; me jsonb;
begin
  select * into x from public.juegos_salas where id = s;
  d := x.datos; f := d ->> 'fase'; j := public.juegos_ids(d -> 'juegan'); l := public.juegos_ids(d -> 'listos');
  if x.estado <> 'jugando' then return; end if;

  if x.juego = 'sintonia' then
    if f = 'escribiendo' then
      if cardinality(j) < 2 then perform public.juegos_fin(s); elsif j <@ l then perform public.juegos_pistas_listas(s); end if;
      return;
    end if;
    q := (d ->> 'da')::uuid; w := array_remove(j, q);
    if f = 'agujas' and cardinality(w) = 0 then perform public.juegos_ronda(s); return; end if;
    if f <> 'agujas' or not (w <@ l) then return; end if;
    n := (public.juegos_secreto(s, x.ronda, 'punto') #>> '{}')::numeric;
    -- La esfera va de 0 a 100. Las franjas miden lo que en el diseno: 8 grados la del centro y 7 cada una de las otras.
    select jsonb_object_agg(k.u, jsonb_build_object('v', k.a, 'p', k.p)), max(k.p) into r, m from (
      select substr(clave, 3) u, (valor #>> '{}')::numeric a, case when abs((valor #>> '{}')::numeric - n) <= 2.23 then 4 when abs((valor #>> '{}')::numeric - n) <= 6.12 then 3 when abs((valor #>> '{}')::numeric - n) <= 10 then 2 else 0 end p
      from public.juegos_secretos where sala = s and ronda = x.ronda and clave like 'r:%' and substr(clave, 3)::uuid = any (w)) k;
    select jsonb_object_agg(key, value -> 'p') into suma from jsonb_each(r);
    suma := suma || jsonb_build_object(q::text, m);
    select jsonb_build_object('u', key, 'da', q, 'dial', d -> 'dial', 'd', abs((value ->> 'v')::numeric - n)) into me from jsonb_each(r) where (value ->> 'p')::integer > 0 order by abs((value ->> 'v')::numeric - n), key limit 1;
    if me is not null and ((d -> 'mejor' ->> 'd') is null or (me ->> 'd')::numeric < (d -> 'mejor' ->> 'd')::numeric) then d := d || jsonb_build_object('mejor', me); end if;
    perform public.juegos_poner(s, d || jsonb_build_object('fase', 'resultado', 'punto', n, 'agujas', r, 'sumas', suma, 'puntos', public.juegos_puntuar(d -> 'puntos', suma)));

  elsif x.juego = 'ranking' then
    if f <> 'colocando' then return; end if;
    if cardinality(j) < 2 then perform public.juegos_fin(s); return; end if;
    if j <@ l then perform public.juegos_cosa(s); end if;

  elsif x.juego = 'telepatia' then
    if f <> 'escribiendo' then return; end if;
    if cardinality(j) < 2 then perform public.juegos_fin(s); return; end if;
    if not (j <@ l) then return; end if;
    select jsonb_object_agg(k.a, public.juegos_secreto(s, x.ronda, 'r:' || k.a)) into pa from unnest(j) k(a);
    select bool_and(public.juegos_igual(a.value, b.value)), bool_and(public.juegos_casi(a.value, b.value)) into todos, casi from jsonb_each_text(pa) a, jsonb_each_text(pa) b;
    -- El grupo mas grande que ha escrito lo mismo (si son al menos dos).
    select case when k.c > 1 then k.g else '[]' end into iguales from (select a.key, jsonb_agg(b.key) g, count(*) c from jsonb_each_text(pa) a join jsonb_each_text(pa) b on public.juegos_igual(a.value, b.value) group by a.key order by 3 desc, 1 limit 1) k;
    d := d || jsonb_build_object('fase', 'resultado', 'palabras', pa, 'iguales', iguales, 'coincide', false, 'casi', casi and not todos,
      'camino', coalesce(d -> 'camino', '[]') || jsonb_build_array(jsonb_build_object('r', x.ronda, 'palabras', pa)));
    if todos then perform public.juegos_tele_gana(s, d); else perform public.juegos_poner(s, d); end if;

  elsif x.juego = 'contesta' then
    q := (d ->> 'prota')::uuid; w := array_remove(j, q);
    if f = 'escribiendo' then
      if cardinality(w) = 0 or not (q = any (j) or q = any (l)) then perform public.juegos_ronda(s); return; end if;
      if not (j <@ l) then return; end if;
      -- Se juntan las que dicen lo mismo y se barajan. Cual es de quien no sale de aqui.
      g := jsonb_build_array(jsonb_build_object('t', public.juegos_secreto(s, x.ronda, 'r:' || q), 'autores', jsonb_build_array(q), 'verdad', true));
      for u, t in select substr(clave, 3)::uuid, valor #>> '{}' from public.juegos_secretos where sala = s and ronda = x.ronda and clave like 'r:%' and clave <> 'r:' || q order by clave loop
        select o - 1 into m from jsonb_array_elements(g) with ordinality z(e, o) where public.juegos_igual(e ->> 't', t) or public.juegos_normal(e ->> 't') = public.juegos_normal(t) order by o limit 1;
        if m is null then g := g || jsonb_build_array(jsonb_build_object('t', t, 'autores', jsonb_build_array(u), 'verdad', false));
        else g := jsonb_set(g, array[m::text, 'autores'], (g -> m -> 'autores') || to_jsonb(u)); end if;
      end loop;
      select jsonb_agg(e order by random()) into g from jsonb_array_elements(g) e;
      perform public.juegos_guardar(s, x.ronda, 'grupos', g);
      d := d || jsonb_build_object('fase', 'votando', 'listos', '[]'::jsonb, 'respuestas', (select jsonb_agg(e -> 't' order by o) from jsonb_array_elements(g) with ordinality z(e, o)));
      perform public.juegos_poner(s, d);
      if jsonb_array_length(g) > 1 then return; end if;
      f := 'votando'; l := j; -- todos han escrito la verdad: no hay nada que votar
    end if;
    if f <> 'votando' or not (w <@ l) then return; end if;
    g := public.juegos_secreto(s, x.ronda, 'grupos');
    select jsonb_agg(e || jsonb_build_object('votos', coalesce((select jsonb_agg(substr(k.clave, 3) order by k.clave) from public.juegos_secretos k where k.sala = s and k.ronda = x.ronda and k.clave like 'v:%' and k.valor = to_jsonb(o - 1)), '[]')) order by o)
      into g from jsonb_array_elements(g) with ordinality z(e, o);
    det := '[]';
    for r in select e from jsonb_array_elements(g) e loop
      m := jsonb_array_length(r -> 'votos');
      if (r ->> 'verdad')::boolean then
        for t in select jsonb_array_elements_text(r -> 'votos') loop suma := public.juegos_sumar(suma, t::uuid, 3); det := det || jsonb_build_array(jsonb_build_object('u', t, 'p', 3, 'por', 'acierta')); end loop;
        for t in select a from jsonb_array_elements_text(r -> 'autores') a where a::uuid <> q loop suma := public.juegos_sumar(suma, t::uuid, 3); det := det || jsonb_build_array(jsonb_build_object('u', t, 'p', 3, 'por', 'misma')); end loop;
      elsif m > 0 then
        for t in select jsonb_array_elements_text(r -> 'autores') loop suma := public.juegos_sumar(suma, t::uuid, 2 * m); det := det || jsonb_build_array(jsonb_build_object('u', t, 'p', 2 * m, 'por', 'engana', 'n', m)); end loop;
        suma := public.juegos_sumar(suma, q, m);
        if m > coalesce((d -> 'mejor' ->> 'n')::integer, 0) then d := d || jsonb_build_object('mejor', jsonb_build_object('us', r -> 'autores', 't', r -> 't', 'n', m, 'prota', q)); end if;
      end if;
    end loop;
    m := coalesce((suma ->> q::text)::integer, 0);
    if m > 0 then det := det || jsonb_build_array(jsonb_build_object('u', q, 'p', m, 'por', 'fallan', 'n', m)); end if;
    perform public.juegos_poner(s, d || jsonb_build_object('fase', 'resultado', 'revelado', g, 'sumas', suma, 'detalle', det, 'puntos', public.juegos_puntuar(d -> 'puntos', suma)));

  elsif x.juego = 'impostor' then
    pa := public.juegos_secreto(s, x.ronda, 'papel'); q := (pa ->> 'impostor')::uuid;
    if f not in ('papel', 'pistas', 'votando', 'adivina') then return; end if;
    if cardinality(j) < 3 or not q = any (j) then
      perform public.juegos_poner(s, d || jsonb_build_object('fase', 'resultado', 'anulada', true, 'impostor', q, 'palabra', pa -> 'palabra', 'parecida', case when x.opciones ->> 'modo' = 'parecida' then pa -> 'parecida' end, 'sumas', '{}'::jsonb));
      return;
    end if;
    if f = 'papel' and j <@ l then perform public.juegos_poner(s, d || jsonb_build_object('fase', 'pistas', 'turno', 0, 'listos', '[]'::jsonb));
    elsif f = 'pistas' and (d ->> 'turno')::integer >= cardinality(j) * (d ->> 'vueltas')::integer then perform public.juegos_poner(s, d || jsonb_build_object('fase', 'votando', 'listos', '[]'::jsonb));
    elsif f = 'votando' and j <@ l then
      select jsonb_object_agg(substr(clave, 3), valor) into r from public.juegos_secretos where sala = s and ronda = x.ronda and clave like 'v:%' and substr(clave, 3)::uuid = any (j) and (valor #>> '{}')::uuid = any (j);
      select k.n > coalesce((select max(c) from (select count(*) c from jsonb_each_text(coalesce(r, '{}')) where value <> q::text group by value) z), 0) into pill from (select count(*) n from jsonb_each_text(coalesce(r, '{}')) where value = q::text) k;
      if pill then select jsonb_object_agg(key, 1) into suma from jsonb_each_text(r) where value = q::text;
      else suma := jsonb_build_object(q::text, 3); d := d || jsonb_build_object('marcas', public.juegos_sumar(d -> 'marcas', q, 1)); end if;
      d := d || jsonb_build_object('votos', coalesce(r, '{}'), 'impostor', q, 'pillado', pill, 'sumas', suma, 'puntos', public.juegos_puntuar(d -> 'puntos', suma));
      if pill and x.opciones ->> 'modo' = 'sin' then d := d || jsonb_build_object('fase', 'adivina'); -- la palabra no se ensena hasta que lo intente
      else d := d || jsonb_build_object('fase', 'resultado', 'palabra', pa -> 'palabra', 'parecida', case when x.opciones ->> 'modo' = 'parecida' then pa -> 'parecida' end); end if;
      perform public.juegos_poner(s, d);
    end if;
  end if;
end $$;
create or replace function public.juegos_opciones(j text, o jsonb, para uuid[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n text; k integer; f boolean; q uuid;
begin
  if j in ('sintonia', 'contesta') then return jsonb_build_object('porPersona', least(4, greatest(1, coalesce((o ->> 'porPersona')::integer, case when j = 'sintonia' then 1 else 2 end))));
  elsif j = 'impostor' then
    return jsonb_build_object('modo', case when o ->> 'modo' = 'parecida' then 'parecida' else 'sin' end, 'rondas', least(12, greatest(1, coalesce((o ->> 'rondas')::integer, 4))),
      'vueltas', case when (o ->> 'vueltas')::integer between 1 and 3 then (o ->> 'vueltas')::integer end,
      'categoria', (select e.extra ->> 'categoria' from public.juegos_entradas e where e.bote = 'impostor' and e.extra ->> 'categoria' = o ->> 'categoria' limit 1));
  elsif j = 'ranking' then
    if o ->> 'fuente' = 'tema' then
      select texto into n from public.juegos_entradas where id = (o ->> 'lista')::uuid and bote = 'temas';
      if n is null then raise exception 'Ese tema ya no está en el bote.'; end if;
      return jsonb_build_object('fuente', 'tema', 'lista', o -> 'lista', 'nombre', n, 'fotos', false, 'imagen', false);
    elsif o ->> 'fuente' = 'tier' then
      if not public.tier_ve((o ->> 'lista')::uuid) then raise exception 'Esa tier list ya no existe.'; end if;
      select u into q from unnest(para) u where not public.tier_puede((o ->> 'lista')::uuid, u) limit 1;
      if q is not null then raise exception '% no puede ver esa tier list. Elige otra.', public.cuentas_nombre(q); end if;
      select p.titulo, count(*), bool_or(coalesce(e.foto_url, u.foto_url) is not null) into n, k, f from public.tier_plantillas p join public.tier_elementos e on e.plantilla_id = p.id left join public.usuarios u on u.id = e.usuario_id where p.id = (o ->> 'lista')::uuid group by p.titulo;
      if coalesce(k, 0) < 10 then raise exception 'Esa tier list tiene menos de 10 cosas.'; end if;
      return jsonb_build_object('fuente', 'tier', 'lista', o -> 'lista', 'nombre', n, 'fotos', f, 'imagen', f and coalesce((o ->> 'imagen')::boolean, true));
    end if;
    return jsonb_build_object('fuente', 'azar', 'fotos', false, 'imagen', false);
  end if;
  return '{}';
end $$;
-- Lo que se hace en la sala (interna: se llama desde juegos_sala_jugar).
create function public.juegos_hacer(s uuid, accion text, d jsonb, r integer) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.juegos_salas := public.juegos_sala_mia(s); yo uuid := auth.uid(); q jsonb; f text; j uuid[]; t text; p public.juegos_entradas; o jsonb; k integer; m jsonb; b text; jefe boolean; u uuid; us uuid[]; us2 uuid[];
begin
  if x.juego = 'probable' then
    if accion = 'voto' then perform public.juegos_sala_votar(s, (d ->> 'u')::uuid);
    elsif accion = 'siguiente' then
      if r is null or r = x.ronda then perform public.juegos_sala_siguiente(s); end if; -- dos toques seguidos: ya esta hecho
    elsif accion = 'revelar' then perform public.juegos_sala_revelar(s);
    else raise exception 'Esto no va en esta sala.'; end if;
    return;
  end if;
  if not yo = any (x.dentro) then raise exception 'Has salido de la sala. Vuelve a entrar.'; end if;
  jefe := x.creador = yo; q := x.datos; f := coalesce(q ->> 'fase', ''); j := public.juegos_ids(q -> 'juegan');
  if accion in ('opciones', 'empezar', 'siguiente', 'sin', 'sinpista', 'otra', 'dar', 'rendirse') and not jefe then raise exception 'Eso lo hace quien lleva la sala.' using errcode = '42501'; end if;
  if r is not null and r <> x.ronda then
    if accion in ('siguiente', 'sin', 'sinpista', 'dicha') then return; end if; -- dos toques seguidos: ya esta hecho
    raise exception 'Esa ronda ya ha pasado.';
  end if;

  if accion = 'sin' then
    u := (d ->> 'u')::uuid;
    if u = yo then raise exception 'Para salir, usa el botón de atrás.'; end if;
    if u = any (x.dentro) then perform public.juegos_sin(s, u); end if;
    return;
  elsif accion = 'sinpista' then
    -- Sintonia: empezar sin la pista de alguien. Si sigue ahi, jugara con su aguja; si se ha caido, sale de la sala.
    u := (d ->> 'u')::uuid;
    if x.juego <> 'sintonia' or f <> 'escribiendo' or not u = any (j) then return; end if;
    if u <> yo and not exists (select 1 from public.juegos_presencia w where w.sala = s and w.usuario = u and w.visto_en > now() - interval '30 seconds') then perform public.juegos_sin(s, u); return; end if;
    perform public.juegos_poner(s, q || jsonb_build_object('listos', (coalesce(q -> 'listos', '[]') - u::text) || to_jsonb(u)));
    perform public.juegos_avanza(s);
    return;
  elsif accion = 'opciones' then
    if x.estado <> 'esperando' then raise exception 'La partida ya ha empezado.'; end if;
    o := public.juegos_opciones(x.juego, (x.opciones - case when d ? 'fuente' then 'imagen' else '' end) || d, x.dentro);
    -- Quien no puede ver la tier list deja de estar en la lista de invitados: ni el titulo le llega.
    update public.juegos_salas set opciones = o, jugadores = case when o ->> 'fuente' = 'tier' then array(select a from unnest(x.jugadores) a where public.tier_puede((o ->> 'lista')::uuid, a)) else x.jugadores end, actualizada_en = now() where id = s;
    return;
  elsif accion = 'otra' then
    if f <> 'final' then return; end if;
    update public.juegos_salas set estado = 'esperando', ronda = 0, datos = '{}', actualizada_en = now(), esperando_desde = clock_timestamp() where id = s;
    delete from public.juegos_secretos where sala = s;
    return;
  elsif accion = 'empezar' then
    if x.estado <> 'esperando' then return; end if;
    k := cardinality(x.dentro);
    if k < public.juegos_minimo(x.juego) then raise exception 'Hacen falta al menos % personas dentro.', public.juegos_minimo(x.juego); end if;
    o := public.juegos_opciones(x.juego, x.opciones, x.dentro);
    us := public.juegos_mezclar(x.dentro);
    delete from public.juegos_secretos where sala = s;
    q := jsonb_build_object('orden', to_jsonb(us), 'puntos', (select jsonb_object_agg(a, 0) from unnest(us) a), 'rondas',
      case when x.juego in ('sintonia', 'contesta') then k * (o ->> 'porPersona')::integer when x.juego = 'impostor' then (o ->> 'rondas')::integer when x.juego = 'ranking' then 10 else 9999 end);
    update public.juegos_salas set estado = 'jugando', ronda = 0, opciones = o, datos = q, usadas = case when cardinality(usadas) > 300 then '{}' else usadas end, actualizada_en = now() where id = s;
    if x.juego = 'sintonia' then
      us2 := '{}';
      foreach u in array us loop us2 := public.juegos_diales(s, u, (o ->> 'porPersona')::integer, us2); end loop;
      update public.juegos_salas set usadas = usadas || us2 where id = s;
      perform public.juegos_poner(s, q || jsonb_build_object('fase', 'escribiendo', 'juegan', to_jsonb(us), 'listos', '[]'::jsonb, 'cada', o -> 'porPersona'));
      return;
    end if;
    if x.juego <> 'ranking' then perform public.juegos_ronda(s); return; end if;
    if o ->> 'fuente' = 'tier' then
      select jsonb_agg(z.c) into m from (select jsonb_build_object('t', coalesce(nullif(btrim(e.nombre), ''), w.nombre, ''), 'f', case when (o ->> 'imagen')::boolean then coalesce(e.foto_url, w.foto_url) end) c
        from public.tier_elementos e left join public.usuarios w on w.id = e.usuario_id where e.plantilla_id = (o ->> 'lista')::uuid order by (not (o ->> 'imagen')::boolean and btrim(e.nombre) = '' and w.id is null), random() limit 10) z;
    else
      if o ->> 'fuente' = 'tema' then update public.juegos_entradas e set veces = e.veces + 1, ultima_vez = now() where e.id = (o ->> 'lista')::uuid returning * into p;
      else p := public.juegos_sacar_interno('temas', x.usadas, null); if p.id is null then p := public.juegos_sacar_interno('temas', '{}', null); end if; end if;
      if p.id is null then raise exception 'No hay ningún tema en el bote. Meted alguno en Contenido.'; end if;
      select jsonb_agg(jsonb_build_object('t', z.c)) into m from (select c from jsonb_array_elements_text(p.extra -> 'cosas') c order by random() limit 10) z;
      update public.juegos_salas set usadas = usadas || p.id where id = s;
    end if;
    -- El orden sale al azar.
    select jsonb_agg(c order by random()) into m from jsonb_array_elements(m) c;
    perform public.juegos_guardar(s, 0, 'cosas', m);
    perform public.juegos_poner(s, q || jsonb_build_object('fase', 'colocando', 'juegan', to_jsonb(us), 'tema', coalesce(p.texto, o ->> 'nombre'), 'imagen', o -> 'imagen'));
    perform public.juegos_cosa(s);
    return;
  end if;

  if x.estado <> 'jugando' then raise exception 'La partida no ha empezado.'; end if;
  if accion = 'siguiente' then
    if f <> 'resultado' then return; end if;
    if x.juego = 'telepatia' and (q ->> 'coincide')::boolean then perform public.juegos_fin(s); else perform public.juegos_ronda(s); end if;
    return;
  elsif accion = 'rendirse' then
    if x.juego <> 'telepatia' or x.ronda < 8 or f not in ('escribiendo', 'resultado') then raise exception 'Todavía no os podéis rendir.'; end if;
    perform public.juegos_fin(s); return;
  elsif accion = 'dar' then
    if x.juego <> 'telepatia' or f <> 'resultado' or not coalesce((q ->> 'casi')::boolean, false) then raise exception 'Esas palabras no se parecen lo bastante.'; end if;
    perform public.juegos_tele_gana(s, q); return;
  end if;

  if not yo = any (j) then raise exception 'Entras en la ronda siguiente.'; end if;
  t := public.juegos_texto(d ->> 't');

  if x.juego = 'sintonia' and accion in ('cambiar', 'pista') then
    if f <> 'escribiendo' then raise exception 'Las pistas ya están dadas.'; end if;
    m := public.juegos_secreto(s, 0, 'd:' || yo); k := coalesce((d ->> 'i')::integer, 0);
    if m -> k is null or k < 0 then raise exception 'Ese dial no es tuyo.'; end if;
    if accion = 'pista' then
      if char_length(t) not between 1 and 60 then raise exception 'La pista, de 60 letras como mucho.'; end if;
      m := jsonb_set(m, array[k::text, 'pista'], to_jsonb(t));
      perform public.juegos_guardar(s, 0, 'd:' || yo, m);
      if exists (select 1 from jsonb_array_elements(m) e where e ->> 'pista' is null) then return; end if; -- le falta la otra
      perform public.juegos_poner(s, q || jsonb_build_object('listos', (coalesce(q -> 'listos', '[]') - yo::text) || to_jsonb(yo)));
      perform public.juegos_avanza(s);
      return;
    end if;
    if (m -> k ->> 'cambiado')::boolean then raise exception 'El dial solo se puede cambiar una vez.'; end if;
    if m -> k ->> 'pista' is not null then raise exception 'Ya has dado esa pista.'; end if;
    p := public.juegos_sacar_interno('diales', x.usadas, null);
    if p.id is null then
      select e.* into p from public.juegos_entradas e where e.bote = 'diales' and not exists (select 1 from jsonb_array_elements(m) z where z ->> 'id' = e.id::text) order by random() limit 1;
    end if;
    if p.id is null then raise exception 'No queda otro dial en el bote.'; end if;
    update public.juegos_salas set usadas = usadas || p.id where id = s;
    perform public.juegos_guardar(s, 0, 'd:' || yo, jsonb_set(m, array[k::text], jsonb_build_object('id', p.id, 'izq', p.texto, 'der', p.extra ->> 'der', 'punto', round((random() * 100)::numeric, 1), 'pista', null, 'cambiado', true)));
    return;
  elsif x.juego = 'contesta' and accion = 'cambiar' then
    if f <> 'escribiendo' or q ->> 'prota' <> yo::text then raise exception 'La pregunta la cambia su protagonista.'; end if;
    if (q ->> 'cambiado')::boolean then raise exception 'La pregunta solo se puede cambiar una vez.'; end if;
    p := public.juegos_sacar_interno('contesta', x.usadas, null);
    if p.id is null then raise exception 'No queda otra pregunta en el bote.'; end if;
    update public.juegos_salas set usadas = usadas || p.id where id = s;
    delete from public.juegos_secretos where sala = s and ronda = x.ronda;
    perform public.juegos_poner(s, q || jsonb_build_object('pregunta', p.texto, 'cambiado', true, 'listos', '[]'::jsonb));
    return;
  elsif x.juego = 'impostor' and accion = 'dicha' then
    -- La dice a quien le toca. Quien lleva la sala puede pasar el turno.
    if f <> 'pistas' then return; end if;
    k := (q ->> 'turno')::integer;
    if d ? 'turno' and (d ->> 'turno')::integer <> k then return; end if;
    if j[1 + k % cardinality(j)] <> yo and not jefe then raise exception 'Todavía no te toca.'; end if;
    perform public.juegos_poner(s, q || jsonb_build_object('turno', k + 1));
    perform public.juegos_avanza(s);
    return;
  elsif x.juego = 'impostor' and accion = 'adivina' then
    if f <> 'adivina' then return; end if;
    if q ->> 'impostor' = yo::text then raise exception 'Eso lo marca el resto.'; end if;
    m := public.juegos_secreto(s, x.ronda, 'papel');
    q := q || jsonb_build_object('fase', 'resultado', 'acierta', coalesce((d ->> 'si')::boolean, false), 'palabra', m -> 'palabra');
    if (q ->> 'acierta')::boolean then q := q || jsonb_build_object('sumas', public.juegos_sumar(q -> 'sumas', (q ->> 'impostor')::uuid, 1), 'puntos', public.juegos_sumar(q -> 'puntos', (q ->> 'impostor')::uuid, 1)); end if;
    perform public.juegos_poner(s, q);
    return;
  end if;

  -- Lo que hace cada uno por su cuenta: queda guardado sin que lo vea nadie y se apunta que ya esta.
  if x.juego = 'sintonia' and accion = 'aguja' and f = 'agujas' then
    if q ->> 'da' = yo::text then raise exception 'Has dado la pista: tú no mueves aguja.'; end if;
    b := 'r:'; m := to_jsonb(round(least(100, greatest(0, (d ->> 'v')::numeric)), 1));
  elsif x.juego = 'ranking' and accion = 'puesto' and f = 'colocando' then
    m := coalesce(public.juegos_secreto(s, 0, 'r:' || yo), '{}');
    if m ->> (d ->> 'n') = d ->> 'p' then return; end if; -- llega dos veces: ya estaba
    k := (select min(n) from generate_series(1, x.ronda) n where not m ? n::text);
    if k is null or k <> (d ->> 'n')::integer then raise exception 'Eso ya lo has colocado.'; end if;
    if (d ->> 'p')::integer not between 1 and 10 or exists (select 1 from jsonb_each_text(m) where value = d ->> 'p') then raise exception 'Ese puesto ya está ocupado.'; end if;
    perform public.juegos_guardar(s, 0, 'r:' || yo, m || jsonb_build_object(k::text, (d ->> 'p')::integer));
    if k < x.ronda then update public.juegos_salas set actualizada_en = clock_timestamp() where id = s; return; end if; -- iba con retraso: le faltan mas
  elsif x.juego = 'telepatia' and accion = 'palabra' and f = 'escribiendo' then
    if char_length(t) not between 1 and 30 or public.juegos_normal(t) = '' then raise exception 'Escribe una palabra, de 30 letras como mucho.'; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(q -> 'camino', '[]')) c, jsonb_each_text(c -> 'palabras') w where public.juegos_igual(w.value, t)) then raise exception '«%» ya ha salido. Busca otra.', t; end if;
    b := 'r:'; m := to_jsonb(t);
  elsif x.juego = 'contesta' and accion = 'respuesta' and f = 'escribiendo' then
    if char_length(t) not between 1 and 120 or public.juegos_normal(t) = '' then raise exception 'Escribe una respuesta, de 120 letras como mucho.'; end if;
    b := 'r:'; m := to_jsonb(t);
  elsif x.juego = 'contesta' and accion = 'voto' and f = 'votando' then
    if q ->> 'prota' = yo::text then raise exception 'La pregunta va sobre ti: tú no votas.'; end if;
    o := public.juegos_secreto(s, x.ronda, 'grupos'); k := (d ->> 'i')::integer;
    -- Quien ha escrito la verdad ya la sabe: no vota.
    if exists (select 1 from jsonb_array_elements(o) e where (e ->> 'verdad')::boolean and e -> 'autores' ? yo::text) then b := 'x:'; m := 'true';
    elsif k is null or k not between 0 and jsonb_array_length(o) - 1 then raise exception 'Elige una respuesta.';
    elsif o -> k -> 'autores' ? yo::text then raise exception 'Esa es la tuya: no puedes votarla.';
    else b := 'v:'; m := to_jsonb(k); end if;
  elsif x.juego = 'impostor' and accion = 'lista' and f = 'papel' then b := 'x:'; m := 'true';
  elsif x.juego = 'impostor' and accion = 'voto' and f = 'votando' then
    u := (d ->> 'u')::uuid;
    if u = yo then raise exception 'A ti no puedes votarte.'; end if;
    if not u = any (j) then raise exception 'Esa persona no está en la ronda.'; end if;
    b := 'v:'; m := to_jsonb(u);
  else raise exception 'Eso ya no toca.'; end if;
  if b is not null then perform public.juegos_guardar(s, x.ronda, b || yo, m); end if;
  perform public.juegos_poner(s, q || jsonb_build_object('listos', (coalesce(q -> 'listos', '[]') - yo::text) || to_jsonb(yo)));
  perform public.juegos_avanza(s);
end $$;
-- Interna. Lo que ve cada uno: lo suyo, quien no da senales y la sala si no tiene ya esa version ("va"). De paso dice que sigue aqui.
create function public.juegos_estado(s uuid, va integer) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.juegos_salas; yo uuid := auth.uid(); m jsonb := '{}'; k jsonb; f text;
begin
  select * into x from public.juegos_salas c where c.id = s and yo = any (c.jugadores);
  if not found then return null; end if;
  if yo = any (x.dentro) and x.estado <> 'cerrada' then
    insert into public.juegos_presencia values (s, yo, clock_timestamp()) on conflict (sala, usuario) do update set visto_en = clock_timestamp();
    -- Si quien lleva la sala no da senales, la lleva otro.
    if x.creador <> yo and not exists (select 1 from public.juegos_presencia p where p.sala = s and p.usuario = x.creador and p.visto_en > now() - interval '60 seconds') then
      update public.juegos_salas c set creador = yo where c.id = s and c.creador = x.creador;
      select * into x from public.juegos_salas c where c.id = s;
    end if;
  end if;
  f := x.datos ->> 'fase';
  if x.juego = 'probable' then
    m := jsonb_build_object('voto', (select w.votado from public.juegos_votos w where w.sala = s and w.ronda = x.ronda and w.votante = yo));
  elsif x.estado = 'jugando' then
    if x.juego = 'ranking' then m := jsonb_build_object('puestos', coalesce(public.juegos_secreto(s, 0, 'r:' || yo), '{}'));
    elsif x.juego = 'impostor' then
      k := public.juegos_secreto(s, x.ronda, 'papel');
      if yo = any (public.juegos_ids(x.datos -> 'juegan')) then
        m := jsonb_build_object('categoria', k -> 'categoria', 'voto', public.juegos_secreto(s, x.ronda, 'v:' || yo));
        if k ->> 'impostor' <> yo::text then m := m || jsonb_build_object('palabra', k -> 'palabra');
        elsif x.opciones ->> 'modo' = 'parecida' then m := m || jsonb_build_object('palabra', k -> 'parecida'); -- no se le avisa
        else m := m || jsonb_build_object('impostor', true); end if;
      end if;
    else
      m := jsonb_build_object('respuesta', public.juegos_secreto(s, x.ronda, 'r:' || yo), 'voto', public.juegos_secreto(s, x.ronda, 'v:' || yo));
      if x.juego = 'sintonia' and f = 'escribiendo' and yo = any (public.juegos_ids(x.datos -> 'juegan')) then m := jsonb_build_object('mias', (select jsonb_agg(e - 'id' order by o) from jsonb_array_elements(public.juegos_secreto(s, 0, 'd:' || yo)) with ordinality z(e, o)));
      elsif x.juego = 'sintonia' and x.datos ->> 'da' = yo::text then m := m || jsonb_build_object('punto', public.juegos_secreto(s, x.ronda, 'punto')); end if;
      if x.juego = 'contesta' and f = 'votando' then
        select m || jsonb_build_object('mia', o - 1, 'acierta', (e -> 'verdad')::boolean and x.datos ->> 'prota' <> yo::text) into k from jsonb_array_elements(public.juegos_secreto(s, x.ronda, 'grupos')) with ordinality z(e, o) where e -> 'autores' ? yo::text limit 1;
        m := coalesce(k, m);
      end if;
    end if;
  end if;
  return jsonb_build_object('v', x.v, 'ronda', x.ronda, 'mi', m, 't', floor(extract(epoch from clock_timestamp()) * 1000), 'sala', case when x.v is distinct from va then to_jsonb(x) - 'usadas' end,
    'fuera', (select coalesce(jsonb_agg(a), '[]') from unnest(x.dentro) a where a <> yo and not exists (select 1 from public.juegos_presencia p where p.sala = s and p.usuario = a and p.visto_en > now() - interval '30 seconds')));
end $$;

-- Ponerse al dia. "m": como va la partida en este movil, para el panel de admin.
drop function public.juegos_sala_mio(uuid, integer);
create function public.juegos_sala_mio(s uuid, va integer default -1, m jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare q uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if m is not null and jsonb_typeof(m) = 'object' then
    select p.id into q from public.juegos_partidas p join public.juegos_salas x on x.id = p.sala and auth.uid() = any (x.dentro) where p.sala = s order by p.empezo desc limit 1;
    if q is not null then
      insert into public.juegos_partidas_gente values (q, auth.uid(), left(coalesce(m ->> 'movil', ''), 20), least((m ->> 'jugadas')::numeric, 99999)::integer, least((m ->> 'retraso')::numeric, 999999)::integer,
          least((m ->> 'peor')::numeric, 999999)::integer, greatest(0, least((m ->> 'llegada')::numeric, 999999))::integer, least((m ->> 'reconexiones')::numeric, 99999)::integer, least((m ->> 'errores')::numeric, 99999)::integer)
        on conflict (partida, usuario) do update set movil = excluded.movil, jugadas = excluded.jugadas, retraso = excluded.retraso, peor = excluded.peor, llegada = excluded.llegada,
          reconexiones = greatest(juegos_partidas_gente.reconexiones, excluded.reconexiones), errores = greatest(juegos_partidas_gente.errores, excluded.errores);
    end if;
  end if;
  return public.juegos_estado(s, va);
end $$;

-- Hacer algo en la sala. Contesta ya con como queda, para no tener que preguntar despues. "pendiente": hay que llamar luego a juegos_sala_avisar.
drop function public.juegos_sala_jugar(uuid, text, jsonb, integer);
create function public.juegos_sala_jugar(s uuid, accion text, d jsonb default '{}', r integer default null) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare e jsonb;
begin
  perform public.juegos_hacer(s, accion, coalesce(d, '{}'), r);
  e := public.juegos_estado(s, -1);
  set constraints public.juegos_salas_avisa immediate;
  return e || jsonb_build_object('pendiente', exists (select 1 from public.juegos_avisadas a join public.juegos_salas x on x.id = a.sala where a.sala = s and a.v < x.v));
end $$;
create function public.juegos_sala_avisar(s uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_miembro() or not exists (select 1 from public.juegos_salas x where x.id = s and auth.uid() = any (x.dentro) for update) then return; end if;
  perform public.juegos_difunde(s, true);
end $$;

-- SALAS ====================================================================
-- Todas las abiertas, para todo el grupo: el aviso es solo un aviso y entra quien quiera. Solo se cuenta a quien sigue conectado.
create function public.juegos_salas_abiertas() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'juego', s.juego, 'abrio', coalesce(s.abrio, s.creador), 'creada_en', s.creada_en, 'jugando', s.estado <> 'esperando',
      'dentro', auth.uid() = any (s.dentro), 'llena', cardinality(s.dentro) >= public.juegos_maximo(s.juego), 'gente', to_jsonb(k.g)) order by auth.uid() = any (s.dentro) desc, s.creada_en desc), '[]')
  from public.juegos_salas s, lateral (select array(select a from unnest(s.dentro) with ordinality z(a, o) where exists (select 1 from public.juegos_presencia p where p.sala = s.id and p.usuario = a and p.visto_en > now() - interval '30 seconds') order by o) g) k
  where public.es_miembro() and s.estado <> 'cerrada' $$;
create function public.juegos_sala_juego(s uuid) returns text language sql stable security definer set search_path = '' as $$
  select x.juego from public.juegos_salas x where x.id = s and public.es_miembro() $$;

create or replace function public.juegos_sala_entrar(s uuid default null, codigo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; n integer; t integer;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.juegos_salas k where (k.id = s or k.codigo = upper(btrim(juegos_sala_entrar.codigo)))
    and k.estado <> 'cerrada' and k.actualizada_en > now() - interval '6 hours' for update;
  if not found then raise exception '%', case when codigo is null then 'Esa sala ya no está abierta.' else 'No hay ninguna sala abierta con ese código.' end; end if;
  if not (auth.uid() = any (x.dentro)) then
    if cardinality(x.dentro) >= public.juegos_maximo(x.juego) then raise exception 'La sala está llena: caben %.', public.juegos_maximo(x.juego); end if;
    if x.opciones ->> 'fuente' = 'tier' and not public.tier_ve((x.opciones ->> 'lista')::uuid) then raise exception 'En esta sala se juega con una tier list que no puedes ver.'; end if;
  end if;
  update public.juegos_salas set
    jugadores = case when auth.uid() = any (jugadores) then jugadores else jugadores || auth.uid() end,
    dentro = case when auth.uid() = any (dentro) then dentro else dentro || auth.uid() end,
    actualizada_en = now()
  where id = x.id;
  insert into public.juegos_presencia values (x.id, auth.uid()) on conflict (sala, usuario) do update set visto_en = clock_timestamp();
  if x.juego <> 'probable' then
    perform public.juegos_visto(x.juego);
    -- Si han seguido sin mi y la ronda no ha acabado, vuelvo a mi sitio.
    d := x.datos;
    if x.estado = 'jugando' and d -> 'sin' ? auth.uid()::text and d ->> 'fase' in ('pista', 'agujas', 'colocando', 'escribiendo', 'papel', 'pistas', 'votando') then
      if d ->> 'fase' = 'pistas' then
        n := jsonb_array_length(d -> 'juegan'); t := (d ->> 'turno')::integer;
        d := d || jsonb_build_object('turno', (t / n) * (n + 1) + t % n);
      end if;
      perform public.juegos_poner(x.id, d || jsonb_build_object('juegan', (d -> 'juegan') || to_jsonb(auth.uid()), 'sin', (d -> 'sin') - auth.uid()::text));
    end if;
  end if;
  return x.id;
end $$;
-- Al salir el ultimo se cierra. Si sale quien la lleva, pasa a otra persona (tambien en "¿Quien es mas probable?").
create or replace function public.juegos_sala_salir(s uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas := public.juegos_sala_mia(s);
begin
  delete from public.juegos_presencia where sala = s and usuario = auth.uid();
  if not auth.uid() = any (x.dentro) then return; end if;
  perform public.juegos_sin(s, auth.uid());
  if x.juego = 'probable' then
    select * into x from public.juegos_salas where id = s;
    if x.estado = 'votando' and cardinality(x.votaron) > 0 and x.dentro <@ x.votaron then perform public.juegos_sala_contar(s); end if;
  end if;
end $$;

-- Se cierran las que llevan 10 minutos sin nadie conectado o 30 sin empezar.
create or replace function public.juegos_salas_cerrar() returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.juegos_salas s set estado = 'cerrada' where s.estado <> 'cerrada' and ((s.estado = 'esperando' and s.esperando_desde < now() - interval '30 minutes')
    or greatest(s.creada_en, s.actualizada_en, (select max(p.visto_en) from public.juegos_presencia p where p.sala = s.id)) < now() - interval '10 minutes');
  delete from public.juegos_secretos k using public.juegos_salas s where s.id = k.sala and s.estado = 'cerrada';
  delete from public.juegos_votos k using public.juegos_salas s where s.id = k.sala and s.estado = 'cerrada';
  delete from public.juegos_partidas where empezo < now() - interval '90 days';
  delete from public.juegos_repartos where en < now() - interval '7 days';
end $$;
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('juegos-salas', '*/2 * * * *', 'select public.juegos_salas_cerrar()'); end if; end $$;

-- ¿QUIEN SOY? ==============================================================
-- Un lote de palabras para este movil: quita las borradas, apunta las que ya han salido y repone. Lo que tienen otros moviles, solo si no queda nada mas.
create function public.juegos_lote(movil text, tengo uuid[] default '{}', usadas uuid[] default '{}', vistas uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare q text := auth.uid() || ':' || left(movil, 40); total integer; faltan integer; quedan uuid[]; nuevas uuid[];
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if movil is null or cardinality(tengo) > 200 or cardinality(usadas) > 500 or cardinality(vistas) > 2000 then raise exception 'Algo ha fallado. Prueba otra vez.'; end if;
  perform pg_advisory_xact_lock(hashtext('juegos_lote'));
  -- "Al fondo del bote": solo las que se le dieron a este movil, asi que repetir la llamada no cuenta dos veces.
  with b as (delete from public.juegos_repartos r where r.movil = q and r.entrada = any (usadas) returning r.entrada)
    update public.juegos_entradas e set ultima_vez = now(), veces = e.veces + 1 from b where e.id = b.entrada;
  select count(*) into total from public.juegos_entradas e where e.bote = 'palabras';
  select coalesce(array_agg(e.id order by array_position(tengo, e.id)), '{}') into quedan from public.juegos_entradas e where e.bote = 'palabras' and e.id = any (tengo) and not e.id = any (usadas);
  delete from public.juegos_repartos r where r.movil = q and not r.entrada = any (quedan);
  faltan := least(40, greatest(8, total / 3)) - cardinality(quedan);
  select coalesce(array_agg(k.id), '{}') into nuevas from (
    select e.id from public.juegos_entradas e where e.bote = 'palabras' and not e.id = any (quedan || usadas || vistas)
      order by exists (select 1 from public.juegos_repartos r where r.entrada = e.id and r.en > now() - interval '12 hours'), -ln(1 - random()) / public.juegos_peso(e.ultima_vez) limit greatest(faltan, 0)) k;
  insert into public.juegos_repartos (entrada, movil) select a, q from unnest(quedan || nuevas) a on conflict on constraint juegos_repartos_pkey do update set en = now();
  return jsonb_build_object('total', total, 'palabras', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto) order by k.o), '[]') from unnest(quedan || nuevas) with ordinality k(id, o) join public.juegos_entradas e on e.id = k.id));
end $$;

-- ADMIN ====================================================================
create function public.juegos_partidas_ver() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo el admin puede ver esto.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('gente', (select coalesce(jsonb_agg(to_jsonb(g) - 'partida' order by g.retraso desc nulls last), '[]') from public.juegos_partidas_gente g where g.partida = p.id)) order by p.empezo desc), '[]')
    from (select * from public.juegos_partidas order by empezo desc limit 40) p);
end $$;

do $$ declare f text; begin
  foreach f in array array['juegos_apunta()', 'juegos_difunde(uuid, boolean)', 'juegos_avisa()', 'juegos_diales(uuid, uuid, integer, uuid[])', 'juegos_pistas_listas(uuid)', 'juegos_hacer(uuid, text, jsonb, integer)', 'juegos_estado(uuid, integer)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['juegos_oye(text)', 'juegos_sala_mio(uuid, integer, jsonb)', 'juegos_sala_jugar(uuid, text, jsonb, integer)', 'juegos_sala_avisar(uuid)', 'juegos_salas_abiertas()', 'juegos_sala_juego(uuid)', 'juegos_lote(text, uuid[], uuid[], uuid[])', 'juegos_partidas_ver()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
