-- Cinco juegos nuevos sobre las salas y los botes que ya habia: Sintonia, Ranking a ciegas, Telepatia, Contesta por otro y El impostor.
-- Lo que ve la sala va en juegos_salas.datos (llega a todos en directo). Lo secreto va en juegos_secretos, sin acceso desde la app:
-- cada uno pide lo suyo con juegos_sala_mio y lo demas se copia a "datos" cuando toca revelarlo.

-- BOTES ===================================================================
alter table public.juegos_entradas add column extra jsonb;
alter table public.juegos_entradas drop constraint juegos_entradas_bote_check;
alter table public.juegos_entradas add constraint juegos_entradas_bote_check check (bote in ('palabras', 'preguntas', 'bingo', 'diales', 'temas', 'contesta', 'impostor'));

create function public.juegos_texto(t text) returns text language sql immutable set search_path = '' as $$ select regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g') $$;

-- Interna. Deja una entrada lista para guardar ({texto, normal, extra}) o dice que le falta. La usan anadir, editar y el admin.
create function public.juegos_preparar(b text, t text, e jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n text; d text; k text; c text[]; tope integer := case b when 'bingo' then 40 when 'diales' then 30 when 'temas' then 50 when 'impostor' then 30 else 160 end;
begin
  t := public.juegos_texto(t);
  n := public.juegos_normal(t);
  if char_length(t) not between 1 and tope or n = '' then raise exception 'Escribe entre 1 y % letras.', tope; end if;
  if b = 'diales' then
    d := public.juegos_texto(e ->> 'der');
    if char_length(d) not between 1 and 30 or public.juegos_normal(d) = '' then raise exception 'Escribe los dos extremos, de 30 letras como mucho.'; end if;
    if public.juegos_normal(d) = n then raise exception 'Los dos extremos son iguales.'; end if;
    -- Al reves es el mismo dial.
    return jsonb_build_object('texto', t, 'normal', least(n collate "C", public.juegos_normal(d) collate "C") || ' | ' || greatest(n collate "C", public.juegos_normal(d) collate "C"), 'extra', jsonb_build_object('der', d));
  elsif b = 'temas' then
    select array_agg(x.c order by x.o) into c from (select distinct on (public.juegos_normal(q)) public.juegos_texto(q) c, o
      from jsonb_array_elements_text(case when jsonb_typeof(e -> 'cosas') = 'array' then e -> 'cosas' else '[]' end) with ordinality y(q, o) where public.juegos_normal(q) <> '' order by public.juegos_normal(q), o) x;
    if exists (select 1 from unnest(c) q where char_length(q) > 40) then raise exception 'Cada cosa, de 40 letras como mucho.'; end if;
    if coalesce(cardinality(c), 0) < 10 then raise exception 'Hacen falta al menos 10 cosas distintas.'; end if;
    if cardinality(c) > 60 then raise exception 'Como mucho, 60 cosas por tema.'; end if;
    return jsonb_build_object('texto', t, 'normal', n, 'extra', jsonb_build_object('cosas', to_jsonb(c)));
  elsif b = 'contesta' then
    t := regexp_replace(t, '\{\s*nombre\s*\}', '{nombre}', 'gi');
    if position('{nombre}' in t) = 0 then raise exception 'Pon {nombre} donde deba salir la persona.'; end if;
    return jsonb_build_object('texto', t, 'normal', public.juegos_normal(t), 'extra', null);
  elsif b = 'impostor' then
    d := public.juegos_texto(e ->> 'parecida'); k := public.juegos_texto(e ->> 'categoria');
    if char_length(d) not between 1 and 30 or public.juegos_normal(d) = '' then raise exception 'Escribe la palabra parecida, de 30 letras como mucho.'; end if;
    if char_length(k) not between 1 and 30 or public.juegos_normal(k) = '' then raise exception 'Elige o escribe la categoría.'; end if;
    if public.juegos_normal(d) = n then raise exception 'La palabra y la parecida son iguales.'; end if;
    -- La misma categoria, siempre escrita igual.
    k := coalesce((select x.extra ->> 'categoria' from public.juegos_entradas x where x.bote = 'impostor' and public.juegos_normal(x.extra ->> 'categoria') = public.juegos_normal(k) order by x.creado_en limit 1), k);
    return jsonb_build_object('texto', t, 'normal', n, 'extra', jsonb_build_object('categoria', k, 'parecida', d));
  end if;
  return jsonb_build_object('texto', t, 'normal', n, 'extra', null);
end $$;

drop function public.juegos_anadir(text, text, text, boolean);
create function public.juegos_anadir(b text, t text, tono text default null, forzar boolean default false, extra jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare p jsonb; n text; x public.juegos_entradas; nuevo uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if b is null or b not in ('palabras', 'preguntas', 'bingo', 'diales', 'temas', 'contesta', 'impostor') then raise exception 'Ese bote no existe.'; end if;
  p := public.juegos_preparar(b, t, extra);
  n := p ->> 'normal';
  if b = 'preguntas' and (tono is null or tono not in ('suave', 'picante', 'negro', 'verde')) then raise exception 'Elige el tono de la pregunta.'; end if;
  if b <> 'preguntas' then tono := null; end if;
  if exists (select 1 from public.juegos_entradas e where e.bote = b and e.normal = n) then return jsonb_build_object('estado', 'repetida'); end if;
  if not forzar then
    select * into x from public.juegos_entradas e where e.bote = b and public.juegos_parecidas(n, e.normal)
      order by extensions.levenshtein(left(n, 250), left(e.normal, 250)) limit 1;
    if found then return jsonb_build_object('estado', 'parecida', 'texto', x.texto || coalesce(' – ' || (x.extra ->> 'der'), '')); end if;
  end if;
  insert into public.juegos_entradas (bote, texto, normal, tono, extra) values (b, p ->> 'texto', n, tono, nullif(p -> 'extra', 'null'))
    on conflict do nothing returning id into nuevo;
  if nuevo is null then return jsonb_build_object('estado', 'repetida'); end if;
  return jsonb_build_object('estado', 'anadida', 'id', nuevo);
end $$;

-- Corregir algo propio.
create function public.juegos_editar(e uuid, t text, extra jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.juegos_entradas; p jsonb;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.juegos_entradas k where k.id = e and k.autor = auth.uid() for update;
  if not found then raise exception 'Eso ya no está en el bote.'; end if;
  p := public.juegos_preparar(x.bote, t, extra);
  if exists (select 1 from public.juegos_entradas k where k.bote = x.bote and k.normal = p ->> 'normal' and k.id <> e) then return jsonb_build_object('estado', 'repetida'); end if;
  update public.juegos_entradas k set texto = p ->> 'texto', normal = p ->> 'normal', extra = nullif(p -> 'extra', 'null') where k.id = e;
  return jsonb_build_object('estado', 'cambiada');
end $$;

-- Que juegos ha abierto ya cada uno (para quitar la marca "Nuevo").
create table public.juegos_vistos (
  usuario uuid not null references public.usuarios (id) on delete cascade,
  juego text not null,
  primary key (usuario, juego)
);
alter table public.juegos_vistos enable row level security;
revoke all on public.juegos_vistos from anon, authenticated;
grant all on public.juegos_vistos to service_role;

create or replace function public.juegos_totales() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('palabras', 0, 'preguntas', 0, 'bingo', 0, 'diales', 0, 'temas', 0, 'contesta', 0, 'impostor', 0)
    || coalesce((select jsonb_object_agg(bote, n) from (select bote, count(*) n from public.juegos_entradas group by bote) x), '{}')
    || jsonb_build_object(
      'tonos', coalesce((select jsonb_object_agg(tono, n) from (select tono, count(*) n from public.juegos_entradas where bote = 'preguntas' group by tono) x), '{}'),
      'categorias', coalesce((select jsonb_object_agg(c, n) from (select extra ->> 'categoria' c, count(*) n from public.juegos_entradas where bote = 'impostor' group by 1) x), '{}'),
      'vistos', coalesce((select jsonb_agg(juego) from public.juegos_vistos where usuario = auth.uid()), '[]'))
  where public.es_miembro()
$$;
-- Lo que se puede ordenar en Ranking a ciegas: los temas del bote (solo el nombre) y las tier lists que veo con 10 cosas o mas.
create function public.juegos_listas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'temas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'texto', texto, 'n', jsonb_array_length(extra -> 'cosas')) order by lower(texto)), '[]') from public.juegos_entradas where bote = 'temas'),
    'tiers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'texto', p.titulo, 'n', k.n, 'fotos', k.f > 0) order by p.creado_en desc), '[]') from public.tier_plantillas p,
      lateral (select count(*) n, count(coalesce(e.foto_url, u.foto_url)) f from public.tier_elementos e left join public.usuarios u on u.id = e.usuario_id where e.plantilla_id = p.id) k where k.n >= 10 and public.tier_ve(p.id)))
  where public.es_miembro()
$$;

drop function public.juegos_sacar_interno(text, uuid[], text[]);
create function public.juegos_sacar_interno(b text, excluir uuid[], tonos text[], categoria text default null) returns public.juegos_entradas
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas;
begin
  select * into x from public.juegos_entradas e
    where e.bote = b and not (e.id = any (coalesce(excluir, '{}'))) and (b <> 'preguntas' or e.tono = any (tonos))
      and (juegos_sacar_interno.categoria is null or e.extra ->> 'categoria' = juegos_sacar_interno.categoria)
    order by -ln(1 - random()) / public.juegos_peso(e.ultima_vez) limit 1 for update skip locked;
  if not found then return null; end if;
  update public.juegos_entradas set ultima_vez = now(), veces = veces + 1 where id = x.id;
  return x;
end $$;
-- El impostor con un solo movil: la palabra la lleva ese movil, que va pasando de mano en mano.
create function public.juegos_sacar_impostor(excluir uuid[] default '{}', categoria text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  x := public.juegos_sacar_interno('impostor', excluir, null, categoria);
  if x.id is null and cardinality(excluir) > 0 then x := public.juegos_sacar_interno('impostor', '{}', null, categoria); end if;
  if x.id is null then raise exception 'No hay palabras de esa categoría en el bote.'; end if;
  insert into public.juegos_vistos values (auth.uid(), 'impostor') on conflict do nothing;
  return jsonb_build_object('id', x.id, 'palabra', x.texto) || x.extra;
end $$;

-- SALAS ===================================================================
alter table public.juegos_salas drop constraint juegos_salas_tonos_check, drop constraint juegos_salas_estado_check;
alter table public.juegos_salas
  add column juego text not null default 'probable' check (juego in ('probable', 'sintonia', 'ranking', 'telepatia', 'contesta', 'impostor')),
  add column opciones jsonb not null default '{}',
  add column datos jsonb not null default '{}',
  add column v integer not null default 0,
  alter column tonos set default '{}',
  add constraint juegos_salas_tonos_check check (tonos <@ array['suave', 'picante', 'negro', 'verde'] and (juego <> 'probable' or cardinality(tonos) between 1 and 4)),
  add constraint juegos_salas_estado_check check (estado in ('esperando', 'votando', 'revelada', 'jugando', 'cerrada'));

create table public.juegos_secretos (
  sala uuid not null references public.juegos_salas (id) on delete cascade,
  ronda integer not null,
  clave text not null, -- 'punto', 'papel', 'grupos', 'cosas' o, de cada uno, 'r:<usuario>' (respuesta) y 'v:<usuario>' (voto)
  valor jsonb not null,
  primary key (sala, ronda, clave)
);
create table public.juegos_presencia (
  sala uuid not null references public.juegos_salas (id) on delete cascade,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  visto_en timestamptz not null default now(),
  primary key (sala, usuario)
);
-- El record de Telepatia: menos rondas, por numero de jugadores.
create table public.juegos_records (
  juego text not null,
  jugadores integer not null,
  rondas integer not null,
  quienes uuid[] not null default '{}',
  en timestamptz not null default now(),
  primary key (juego, jugadores)
);
alter table public.juegos_secretos enable row level security;
alter table public.juegos_presencia enable row level security;
alter table public.juegos_records enable row level security;
revoke all on public.juegos_secretos, public.juegos_presencia, public.juegos_records from anon, authenticated;
grant all on public.juegos_secretos, public.juegos_presencia, public.juegos_records to service_role;

create function public.juegos_nombre(j text) returns text language sql immutable set search_path = '' as $$
  select case j when 'sintonia' then 'Sintonía' when 'ranking' then 'Ranking a ciegas' when 'telepatia' then 'Telepatía' when 'contesta' then 'Contesta por otro' when 'impostor' then 'El impostor' else '¿Quién es más probable que…?' end $$;
create function public.juegos_minimo(j text) returns integer language sql immutable set search_path = '' as $$ select case when j in ('ranking', 'telepatia') then 2 else 3 end $$;
create function public.juegos_maximo(j text) returns integer language sql immutable set search_path = '' as $$ select case when j = 'impostor' then 10 else 8 end $$;
create function public.juegos_ids(j jsonb) returns uuid[] language sql immutable set search_path = '' as $$
  select array(select x::uuid from jsonb_array_elements_text(case when jsonb_typeof(j) = 'array' then j else '[]' end) with ordinality k(x, o) order by o) $$;
create function public.juegos_mezclar(a uuid[]) returns uuid[] language sql volatile set search_path = '' as $$ select array(select x from unnest(a) x order by random()) $$;
create function public.juegos_sumar(p jsonb, u uuid, n integer) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(p, '{}') || jsonb_build_object(u::text, coalesce((p ->> u::text)::integer, 0) + n) $$;
create function public.juegos_secreto(s uuid, r integer, c text) returns jsonb language sql stable set search_path = '' as $$
  select valor from public.juegos_secretos where sala = s and ronda = r and clave = c $$;
create function public.juegos_guardar(s uuid, r integer, c text, x jsonb) returns void language sql set search_path = '' as $$
  insert into public.juegos_secretos values (s, r, c, x) on conflict (sala, ronda, clave) do update set valor = excluded.valor $$;
create function public.juegos_poner(s uuid, d jsonb) returns void language sql set search_path = '' as $$
  update public.juegos_salas set datos = d, v = v + 1, actualizada_en = clock_timestamp() where id = s $$;
-- Lo que se conserva de una ronda a otra.
create function public.juegos_base(d jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(d) where key in ('orden', 'rondas', 'puntos', 'mejor', 'camino', 'marcas', 'tema') $$;

-- La misma palabra aunque cambien mayusculas, tildes o el plural.
create function public.juegos_igual(a text, b text) returns boolean language sql immutable set search_path = '' as $$
  with x as (select regexp_replace(translate(lower(a), 'áàäâãåéèëêíìïîóòöôõúùüûñç', 'aaaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', ' ', 'g') a,
    regexp_replace(translate(lower(b), 'áàäâãåéèëêíìïîóòöôõúùüûñç', 'aaaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', ' ', 'g') b),
  y as (select btrim(a) a, btrim(b) b from x)
  select a = b or public.juegos_normal(a) = public.juegos_normal(b) or a || 's' = b or b || 's' = a or a || 'es' = b or b || 'es' = a
    or regexp_replace(a, 'z$', 'ces') = b or regexp_replace(b, 'z$', 'ces') = a from y $$;
create function public.juegos_casi(a text, b text) returns boolean language sql immutable set search_path = '' as $$
  select public.juegos_igual(a, b) or public.juegos_parecidas(public.juegos_normal(a), public.juegos_normal(b))
    or (least(char_length(public.juegos_normal(a)), char_length(public.juegos_normal(b))) >= 4 and (starts_with(public.juegos_normal(a), public.juegos_normal(b)) or starts_with(public.juegos_normal(b), public.juegos_normal(a)))) $$;

-- Final de la partida.
create function public.juegos_fin(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; quien uuid[]; r jsonb; co jsonb; di jsonb;
begin
  select * into x from public.juegos_salas where id = s;
  d := public.juegos_base(x.datos);
  if x.juego = 'ranking' then
    -- Solo cuentan los que han colocado las diez.
    select coalesce(jsonb_object_agg(substr(k.clave, 3), (select jsonb_agg((k.valor ->> n::text)::integer order by n) from generate_series(1, 10) n)), '{}') into r
      from public.juegos_secretos k where k.sala = s and k.ronda = 0 and k.clave like 'r:%' and (select count(*) from jsonb_object_keys(k.valor)) = 10;
    with p as (select u.key u, n.o::integer n, n.v::integer v from jsonb_each(r) u, jsonb_array_elements_text(u.value) with ordinality n(v, o)),
      c as (select a.u a, b.u b, count(*) filter (where abs(a.v - b.v) <= 1) n, sum(abs(a.v - b.v)) t from p a join p b on b.n = a.n and a.u < b.u group by 1, 2 order by n desc, t, a, b limit 1),
      g as (select n, max(v) - min(v) d, min(v) menos, max(v) mas, sum(v) t from p group by n order by 2 desc, stddev(v) desc, n limit 1)
    select (select jsonb_build_object('a', c.a, 'b', c.b, 'n', c.n) from c),
      (select jsonb_build_object('n', g.n, 'd', g.d, 'alto', (select u from p where p.n = g.n and v = g.menos order by u limit 1), 'bajo', (select u from p where p.n = g.n and v = g.mas order by u limit 1), 'pa', g.menos, 'pb', g.mas) from g where g.d > 0)
      into co, di;
    d := d || jsonb_build_object('rankings', r, 'coincide', co, 'discute', di, 'cosas', x.datos -> 'cosas', 'imagen', x.datos -> 'imagen');
  elsif x.juego = 'telepatia' then
    d := d || jsonb_build_object('coincide', coalesce(x.datos -> 'coincide', 'false'), 'palabra', x.datos -> 'palabra', 'record', x.datos -> 'record', 'antes', x.datos -> 'antes', 'n', x.datos -> 'n');
  end if;
  perform public.juegos_poner(s, d || jsonb_build_object('fase', 'final', 'juegan', to_jsonb(x.dentro), 'listos', '[]'::jsonb));
end $$;

-- Ronda siguiente (o final, si no quedan rondas o gente).
create function public.juegos_ronda(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; k integer; o uuid[]; q uuid; p public.juegos_entradas; b text; cat text; j uuid[]; vu integer;
begin
  select * into x from public.juegos_salas where id = s;
  k := x.ronda; o := public.juegos_ids(x.datos -> 'orden');
  if cardinality(x.dentro) < (case when x.juego = 'sintonia' then 2 else public.juegos_minimo(x.juego) end) then perform public.juegos_fin(s); return; end if;
  loop
    k := k + 1;
    if k > (x.datos ->> 'rondas')::integer then perform public.juegos_fin(s); return; end if;
    q := o[1 + (k - 1) % cardinality(o)];
    exit when x.juego not in ('sintonia', 'contesta') or q = any (x.dentro); -- le toca a alguien que no esta: se salta
  end loop;
  d := public.juegos_base(x.datos) || jsonb_build_object('juegan', to_jsonb(x.dentro), 'listos', '[]'::jsonb);
  b := case x.juego when 'sintonia' then 'diales' when 'contesta' then 'contesta' when 'impostor' then 'impostor' end;
  if b is not null then
    cat := case when x.juego = 'impostor' then x.opciones ->> 'categoria' end;
    p := public.juegos_sacar_interno(b, x.usadas, null, cat);
    if p.id is null then p := public.juegos_sacar_interno(b, '{}', null, cat); end if;
    if p.id is null then raise exception 'No queda nada en el bote. Meted algo en Contenido.'; end if;
  end if;
  if x.juego = 'sintonia' then
    d := d || jsonb_build_object('fase', 'pista', 'da', q, 'dial', jsonb_build_object('izq', p.texto, 'der', p.extra ->> 'der'), 'cambiado', false);
    perform public.juegos_guardar(s, k, 'punto', to_jsonb(round((random() * 100)::numeric, 1)));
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

-- Suma los puntos de la ronda a los de la partida.
create function public.juegos_puntuar(p jsonb, s jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(p, '{}') || coalesce((select jsonb_object_agg(k, coalesce((p ->> k)::integer, 0) + n::integer) from jsonb_each_text(s) x(k, n)), '{}') $$;

-- Ranking a ciegas: la cosa siguiente, con donde puso cada uno la anterior.
create function public.juegos_cosa(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; k integer; todas jsonb; ant jsonb;
begin
  select * into x from public.juegos_salas where id = s;
  k := x.ronda + 1;
  if k > 10 then perform public.juegos_fin(s); return; end if;
  todas := public.juegos_secreto(s, 0, 'cosas');
  if k > 1 then
    select jsonb_build_object('n', k - 1, 'puestos', coalesce(jsonb_object_agg(substr(clave, 3), valor -> (k - 1)::text) filter (where valor ? (k - 1)::text), '{}')) into ant
      from public.juegos_secretos where sala = s and ronda = 0 and clave like 'r:%';
  end if;
  update public.juegos_salas set ronda = k where id = s;
  perform public.juegos_poner(s, x.datos || jsonb_build_object('cosas', (select jsonb_agg(c order by o) from jsonb_array_elements(todas) with ordinality z(c, o) where o <= k), 'anterior', ant, 'listos', '[]'::jsonb));
end $$;

create function public.juegos_tele_gana(s uuid, d jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; n integer; antes integer; j uuid[] := public.juegos_ids(d -> 'juegan');
begin
  select * into x from public.juegos_salas where id = s;
  n := cardinality(j);
  select rondas into antes from public.juegos_records where juego = 'telepatia' and jugadores = n;
  if antes is null or x.ronda < antes then
    insert into public.juegos_records values ('telepatia', n, x.ronda, j, now()) on conflict (juego, jugadores) do update set rondas = excluded.rondas, quienes = excluded.quienes, en = excluded.en;
  end if;
  perform public.juegos_poner(s, d || jsonb_build_object('coincide', true, 'casi', false, 'palabra', d -> 'palabras' -> (j[1]::text), 'n', n, 'antes', antes, 'record', least(coalesce(antes, x.ronda), x.ronda)));
end $$;

-- Mira si ya han hecho todos lo suyo y, si es asi, pasa a lo siguiente. Aqui se revela y se puntua.
create function public.juegos_avanza(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; f text; j uuid[]; l uuid[]; w uuid[]; q uuid; r jsonb; suma jsonb := '{}'; n numeric; m integer; g jsonb; det jsonb; u uuid; t text; iguales jsonb; casi boolean; todos boolean; pa jsonb; pill boolean; me jsonb;
begin
  select * into x from public.juegos_salas where id = s;
  d := x.datos; f := d ->> 'fase'; j := public.juegos_ids(d -> 'juegan'); l := public.juegos_ids(d -> 'listos');
  if x.estado <> 'jugando' then return; end if;

  if x.juego = 'sintonia' then
    q := (d ->> 'da')::uuid; w := array_remove(j, q);
    if f in ('pista', 'agujas') and (cardinality(w) = 0 or (f = 'pista' and not q = any (j))) then perform public.juegos_ronda(s); return; end if;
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

-- Las opciones de la sala, limpias. "para" son los que estan dentro: una tier list tiene que poder verla toda la sala.
create function public.juegos_opciones(j text, o jsonb, para uuid[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n text; k integer; f boolean; q uuid;
begin
  if j in ('sintonia', 'contesta') then return jsonb_build_object('porPersona', least(4, greatest(1, coalesce((o ->> 'porPersona')::integer, 2))));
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

create function public.juegos_visto(j text) returns void language sql security definer set search_path = '' as $$
  insert into public.juegos_vistos select auth.uid(), left(j, 20) where public.es_miembro() and j in ('sintonia', 'ranking', 'telepatia', 'contesta', 'impostor') on conflict do nothing $$;

create function public.juegos_sala_abrir(j text, jugadores uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare a uuid[]; c text; nueva uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if j is null or j not in ('sintonia', 'ranking', 'telepatia', 'contesta', 'impostor') then raise exception 'Ese juego no existe.'; end if;
  select array_agg(distinct u.id) into a from public.usuarios u where u.activo and (u.id = any (juegos_sala_abrir.jugadores) or u.id = auth.uid());
  loop
    c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4));
    exit when not exists (select 1 from public.juegos_salas where codigo = c);
  end loop;
  insert into public.juegos_salas (codigo, creador, jugadores, dentro, juego, opciones) values (c, auth.uid(), a, array[auth.uid()], j, public.juegos_opciones(j, '{}', '{}')) returning id into nueva;
  insert into public.juegos_presencia values (nueva, auth.uid());
  perform public.juegos_visto(j);
  perform public.avisar(a, 'juegos-invita', 'Te invitan a una sala', public.cuentas_nombre(auth.uid()) || ' ha abierto una sala de ' || public.juegos_nombre(j) || '. Entra a jugar.', '#/juegos/sala/' || nueva, nueva);
  return nueva;
end $$;

create or replace function public.juegos_sala_entrar(s uuid default null, codigo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; n integer; t integer;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.juegos_salas k where (k.id = s or k.codigo = upper(btrim(juegos_sala_entrar.codigo)))
    and k.estado <> 'cerrada' and k.actualizada_en > now() - interval '6 hours' for update;
  if not found then raise exception 'No hay ninguna sala abierta con ese código.'; end if;
  if s is not null and codigo is null and not (auth.uid() = any (x.jugadores)) then raise exception 'Esa sala no existe.'; end if;
  if x.juego <> 'probable' and not (auth.uid() = any (x.dentro)) then
    if cardinality(x.dentro) >= public.juegos_maximo(x.juego) then raise exception 'La sala está llena: caben %.', public.juegos_maximo(x.juego); end if;
    if x.opciones ->> 'fuente' = 'tier' and not public.tier_ve((x.opciones ->> 'lista')::uuid) then raise exception 'En esta sala se juega con una tier list que no puedes ver.'; end if;
  end if;
  update public.juegos_salas set
    jugadores = case when auth.uid() = any (jugadores) then jugadores else jugadores || auth.uid() end,
    dentro = case when auth.uid() = any (dentro) then dentro else dentro || auth.uid() end,
    actualizada_en = now()
  where id = x.id;
  if x.juego <> 'probable' then
    insert into public.juegos_presencia values (x.id, auth.uid()) on conflict (sala, usuario) do update set visto_en = clock_timestamp();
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

-- Interna. Saca a alguien de la sala: porque se va o porque los demas siguen sin el.
create function public.juegos_sin(s uuid, u uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; d jsonb; j uuid[]; n integer; p integer; t integer; f text;
begin
  update public.juegos_salas set dentro = array_remove(dentro, u), actualizada_en = clock_timestamp() where id = s returning * into x;
  if cardinality(x.dentro) = 0 then
    update public.juegos_salas set estado = 'cerrada' where id = s;
    delete from public.juegos_secretos where sala = s;
    return;
  end if;
  if x.creador = u then
    update public.juegos_salas set creador = (select k.a from unnest(x.dentro) with ordinality k(a, o) left join public.juegos_presencia p on p.sala = s and p.usuario = k.a order by coalesce(p.visto_en > now() - interval '25 seconds', false) desc, k.o limit 1) where id = s;
  end if;
  d := x.datos; f := d ->> 'fase'; j := public.juegos_ids(d -> 'juegan');
  if x.estado <> 'jugando' or not (u = any (j)) or f not in ('pista', 'agujas', 'colocando', 'escribiendo', 'papel', 'pistas', 'votando', 'adivina') then return; end if;
  if f = 'pistas' then
    n := cardinality(j); p := array_position(j, u) - 1; t := (d ->> 'turno')::integer;
    d := d || jsonb_build_object('turno', (t / n) * (n - 1) + t % n - case when p < t % n then 1 else 0 end);
  end if;
  perform public.juegos_poner(s, d || jsonb_build_object('juegan', to_jsonb(array_remove(j, u)), 'sin', coalesce(d -> 'sin', '[]') || to_jsonb(u)));
  perform public.juegos_avanza(s);
end $$;

create or replace function public.juegos_sala_salir(s uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas := public.juegos_sala_mia(s);
begin
  if x.juego <> 'probable' then
    delete from public.juegos_presencia where sala = s and usuario = auth.uid();
    if auth.uid() = any (x.dentro) then perform public.juegos_sin(s, auth.uid()); end if;
  elsif x.creador = auth.uid() then
    update public.juegos_salas set estado = 'cerrada', actualizada_en = now() where id = s;
    delete from public.juegos_votos where sala = s;
  else
    update public.juegos_salas set dentro = array_remove(dentro, auth.uid()), actualizada_en = now() where id = s returning * into x;
    if x.estado = 'votando' and cardinality(x.votaron) > 0 and x.dentro <@ x.votaron then perform public.juegos_sala_contar(s); end if;
  end if;
end $$;

-- Todo lo que se hace dentro de una sala. "r" es la ronda en la que se cree estar el movil: si ya ha pasado, no cuenta.
create function public.juegos_sala_jugar(s uuid, accion text, d jsonb default '{}', r integer default null) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.juegos_salas := public.juegos_sala_mia(s); yo uuid := auth.uid(); q jsonb; f text; j uuid[]; t text; p public.juegos_entradas; o jsonb; k integer; m jsonb; b text; jefe boolean; u uuid; us uuid[];
begin
  if x.juego = 'probable' then raise exception 'Esto no va en esta sala.'; end if;
  if not yo = any (x.dentro) then raise exception 'Has salido de la sala. Vuelve a entrar.'; end if;
  jefe := x.creador = yo; q := x.datos; f := coalesce(q ->> 'fase', ''); j := public.juegos_ids(q -> 'juegan');
  if accion in ('opciones', 'empezar', 'siguiente', 'sin', 'otra', 'dar', 'rendirse') and not jefe then raise exception 'Eso lo hace quien lleva la sala.' using errcode = '42501'; end if;
  if r is not null and r <> x.ronda then
    if accion in ('siguiente', 'sin', 'dicha') then return; end if; -- dos toques seguidos: ya esta hecho
    raise exception 'Esa ronda ya ha pasado.';
  end if;

  if accion = 'sin' then
    u := (d ->> 'u')::uuid;
    if u = yo then raise exception 'Para salir, usa el botón de atrás.'; end if;
    if u = any (x.dentro) then perform public.juegos_sin(s, u); end if;
    return;
  elsif accion = 'opciones' then
    if x.estado <> 'esperando' then raise exception 'La partida ya ha empezado.'; end if;
    o := public.juegos_opciones(x.juego, (x.opciones - case when d ? 'fuente' then 'imagen' else '' end) || d, x.dentro);
    -- Quien no puede ver la tier list deja de estar en la lista de invitados: ni el titulo le llega.
    update public.juegos_salas set opciones = o, jugadores = case when o ->> 'fuente' = 'tier' then array(select a from unnest(x.jugadores) a where public.tier_puede((o ->> 'lista')::uuid, a)) else x.jugadores end, actualizada_en = now() where id = s;
    return;
  elsif accion = 'otra' then
    if f <> 'final' then return; end if;
    update public.juegos_salas set estado = 'esperando', ronda = 0, datos = '{}', actualizada_en = now() where id = s;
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
    if f <> 'pista' or q ->> 'da' <> yo::text then raise exception 'Ahora no te toca dar la pista.'; end if;
    if accion = 'pista' then
      if char_length(t) not between 1 and 60 then raise exception 'La pista, de 60 letras como mucho.'; end if;
      perform public.juegos_poner(s, q || jsonb_build_object('fase', 'agujas', 'pista', t));
      return;
    end if;
    if (q ->> 'cambiado')::boolean then raise exception 'El dial solo se puede cambiar una vez.'; end if;
    p := public.juegos_sacar_interno('diales', x.usadas, null);
    if p.id is null then raise exception 'No queda otro dial en el bote.'; end if;
    update public.juegos_salas set usadas = usadas || p.id where id = s;
    perform public.juegos_guardar(s, x.ronda, 'punto', to_jsonb(round((random() * 100)::numeric, 1)));
    perform public.juegos_poner(s, q || jsonb_build_object('dial', jsonb_build_object('izq', p.texto, 'der', p.extra ->> 'der'), 'cambiado', true));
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

-- Lo mio: mi parte secreta de la ronda. De paso dice que sigo aqui y quien no da senales. Con "va" (la version que tengo) trae la sala solo si ha cambiado.
create function public.juegos_sala_mio(s uuid, va integer default -1) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.juegos_salas; yo uuid := auth.uid(); m jsonb := '{}'; k jsonb; f text;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.juegos_salas c where c.id = s and yo = any (c.jugadores) and c.juego <> 'probable';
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
  if x.estado = 'jugando' then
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
      if x.juego = 'sintonia' and x.datos ->> 'da' = yo::text then m := m || jsonb_build_object('punto', public.juegos_secreto(s, x.ronda, 'punto')); end if;
      if x.juego = 'contesta' and f = 'votando' then
        select m || jsonb_build_object('mia', o - 1, 'acierta', (e -> 'verdad')::boolean and x.datos ->> 'prota' <> yo::text) into k from jsonb_array_elements(public.juegos_secreto(s, x.ronda, 'grupos')) with ordinality z(e, o) where e -> 'autores' ? yo::text limit 1;
        m := coalesce(k, m);
      end if;
    end if;
  end if;
  return jsonb_build_object('v', x.v, 'ronda', x.ronda, 'mi', m, 'sala', case when x.v is distinct from va then to_jsonb(x) - 'usadas' end,
    'fuera', (select coalesce(jsonb_agg(a), '[]') from unnest(x.dentro) a where a <> yo and not exists (select 1 from public.juegos_presencia p where p.sala = s and p.usuario = a and p.visto_en > now() - interval '25 seconds')));
end $$;

-- Cada cambio de una sala sube su version: el movil sabe si se ha perdido algo.
create function public.juegos_salas_version() returns trigger language plpgsql set search_path = '' as $$ begin new.v := old.v + 1; return new; end $$;
create trigger juegos_salas_version before update on public.juegos_salas for each row execute function public.juegos_salas_version();

-- Las salas en las que hace media hora que no hay nadie se cierran solas.
create function public.juegos_salas_cerrar() returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.juegos_salas s set estado = 'cerrada' where s.juego <> 'probable' and s.estado <> 'cerrada' and s.actualizada_en < now() - interval '30 minutes'
    and not exists (select 1 from public.juegos_presencia p where p.sala = s.id and p.visto_en > now() - interval '30 minutes');
  delete from public.juegos_secretos k using public.juegos_salas s where s.id = k.sala and s.estado = 'cerrada';
end $$;
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('juegos-salas', '*/10 * * * *', 'select public.juegos_salas_cerrar()'); end if; end $$;

-- De lo mio en los botes no hace falta saber si acaba de salir.
revoke select on public.juegos_entradas from authenticated;
grant select (id, bote, texto, tono, extra, autor, creado_en) on public.juegos_entradas to authenticated;

-- MODERACION ==============================================================
do $m$
declare f text; a text; b text; par text[]; pares text[][] := array[
  ['mod_cosas', $x$case e.bote when 'bingo' then 'Frases' when 'palabras' then 'Palabras' else 'Preguntas' end, 'bote', e.id, null, e.texto,$x$,
    $x$case e.bote when 'bingo' then 'Frases' when 'palabras' then 'Palabras' when 'diales' then 'Diales' when 'temas' then 'Temas' when 'contesta' then 'Contesta por otro' when 'impostor' then 'El impostor' else 'Preguntas' end, 'bote', e.id, null, e.texto || coalesce(' – ' || (e.extra ->> 'der'), ''),$x$],
  ['mod_cosas', $x$coalesce(initcap(e.tono) || ' · ', '') ||$x$, $x$coalesce(initcap(e.tono) || ' · ', (e.extra ->> 'categoria') || ' · parecida: ' || (e.extra ->> 'parecida') || ' · ', jsonb_array_length(e.extra -> 'cosas') || ' cosas · ', '') ||$x$],
  ['mod_cosas', $x$'Sala ' || s.codigo,$x$, $x$'Sala ' || s.codigo || ' · ' || public.juegos_nombre(s.juego),$x$],
  ['mod_campos', $x$case bote when 'palabras' then 'Palabra' when 'preguntas' then 'Pregunta' else 'Frase' end, 'texto', to_jsonb(texto), case bote when 'bingo' then 40 else 160 end,$x$,
    $x$case bote when 'palabras' then 'Palabra' when 'impostor' then 'Palabra' when 'diales' then 'Extremo izquierdo' when 'temas' then 'Tema' when 'bingo' then 'Frase' else 'Pregunta' end, 'texto', to_jsonb(texto), case bote when 'bingo' then 40 when 'diales' then 30 when 'impostor' then 30 when 'temas' then 50 else 160 end,$x$],
  ['mod_campos', $x$union all select 2, 'tono', 'Tono',$x$, $x$union all select 3, 'der', 'Extremo derecho', 'texto', extra -> 'der', 30, false from public.juegos_entradas where mod_campos.tipo = 'bote' and id = cual and bote = 'diales'
    union all select 3, 'parecida', 'Parecida', 'texto', extra -> 'parecida', 30, false from public.juegos_entradas where mod_campos.tipo = 'bote' and id = cual and bote = 'impostor'
    union all select 4, 'categoria', 'Categoría', 'texto', extra -> 'categoria', 30, false from public.juegos_entradas where mod_campos.tipo = 'bote' and id = cual and bote = 'impostor'
    union all select 3, 'cosas', 'Cosas, una por línea (al menos 10)', 'lineas', to_jsonb((select string_agg(c, E'\n' order by o) from jsonb_array_elements_text(extra -> 'cosas') with ordinality z(c, o))), 3000, false from public.juegos_entradas where mod_campos.tipo = 'bote' and id = cual and bote = 'temas'
    union all select 2, 'tono', 'Tono',$x$],
  ['mod_editar', $x$nom := regexp_replace(btrim(coalesce(d ->> 'texto', b.texto)), '\s+', ' ', 'g');$x$,
    $x$b.extra := public.juegos_preparar(b.bote, coalesce(d ->> 'texto', b.texto), coalesce(b.extra, '{}') || (d - 'cosas') || case when d ? 'cosas' then jsonb_build_object('cosas', to_jsonb(string_to_array(replace(d ->> 'cosas', E'\r', ''), E'\n'))) else '{}' end);
    nom := b.extra ->> 'texto';$x$],
  ['mod_editar', $x$if public.juegos_normal(nom) = '' or char_length(nom) > (case b.bote when 'bingo' then 40 else 160 end) then raise exception 'Ese texto no vale.'; end if;$x$, ''],
  ['mod_editar', $x$e.normal = public.juegos_normal(nom) and e.id <> cual$x$, $x$e.normal = b.extra ->> 'normal' and e.id <> cual$x$],
  ['mod_editar', $x$set texto = nom, normal = public.juegos_normal(nom), tono = coalesce(d ->> 'tono', e.tono) where$x$, $x$set texto = nom, normal = b.extra ->> 'normal', extra = nullif(b.extra -> 'extra', 'null'), tono = coalesce(d ->> 'tono', e.tono) where$x$]];
begin
  for i in 1 .. array_length(pares, 1) loop
    select pg_get_functiondef(p.oid) into f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = pares[i][1];
    if (length(f) - length(replace(f, pares[i][2], ''))) <> length(pares[i][2]) then raise exception 'No encaja: % %', pares[i][1], pares[i][2]; end if;
    execute replace(f, pares[i][2], pares[i][3]);
  end loop;
end $m$;

do $$ declare f record; abiertas text[] := array['juegos_anadir', 'juegos_editar', 'juegos_listas', 'juegos_sacar_impostor', 'juegos_visto', 'juegos_sala_abrir', 'juegos_sala_jugar', 'juegos_sala_mio'];
  internas text[] := array['juegos_texto', 'juegos_preparar', 'juegos_sacar_interno', 'juegos_nombre', 'juegos_minimo', 'juegos_maximo', 'juegos_ids', 'juegos_mezclar', 'juegos_sumar', 'juegos_secreto', 'juegos_guardar', 'juegos_poner', 'juegos_base',
    'juegos_igual', 'juegos_casi', 'juegos_fin', 'juegos_ronda', 'juegos_puntuar', 'juegos_cosa', 'juegos_tele_gana', 'juegos_avanza', 'juegos_opciones', 'juegos_sin', 'juegos_salas_version', 'juegos_salas_cerrar'];
begin
  for f in select p.oid::regprocedure n, p.proname = any (abiertas) abierta from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (abiertas || internas) loop
    execute 'revoke execute on function ' || f.n || ' from public, anon, authenticated';
    if f.abierta then execute 'grant execute on function ' || f.n || ' to authenticated'; end if;
  end loop;
end $$;
