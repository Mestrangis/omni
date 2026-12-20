-- Herramienta Bingo (Putebingo): frases en el mismo motor de botes de Juegos, partidas con un carton por persona y marcas comunes.

-- BOTE DE FRASES ===========================================================
alter table public.juegos_entradas drop constraint juegos_entradas_bote_check;
alter table public.juegos_entradas add constraint juegos_entradas_bote_check check (bote in ('palabras', 'preguntas', 'bingo'));

-- Como antes, con el bote nuevo: sus frases son de 40 letras como mucho, que es lo que cabe en una casilla.
create or replace function public.juegos_anadir(b text, t text, tono text default null, forzar boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text := public.juegos_normal(t); x public.juegos_entradas; nuevo uuid; tope integer := case when b = 'bingo' then 40 else 160 end;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  t := regexp_replace(btrim(t), '\s+', ' ', 'g');
  if b is null or b not in ('palabras', 'preguntas', 'bingo') then raise exception 'Ese bote no existe.'; end if;
  if char_length(t) not between 1 and tope or n = '' then raise exception 'Escribe entre 1 y % letras.', tope; end if;
  if b = 'preguntas' and (tono is null or tono not in ('suave', 'picante', 'negro', 'verde')) then raise exception 'Elige el tono de la pregunta.'; end if;
  if b <> 'preguntas' then tono := null; end if;
  if exists (select 1 from public.juegos_entradas e where e.bote = b and e.normal = n) then return jsonb_build_object('estado', 'repetida'); end if;
  if not forzar then
    select * into x from public.juegos_entradas e where e.bote = b and public.juegos_parecidas(n, e.normal)
      order by extensions.levenshtein(left(n, 250), left(e.normal, 250)) limit 1;
    if found then return jsonb_build_object('estado', 'parecida', 'texto', x.texto); end if;
  end if;
  insert into public.juegos_entradas (bote, texto, normal, tono) values (b, t, n, tono)
    on conflict do nothing returning id into nuevo;
  if nuevo is null then return jsonb_build_object('estado', 'repetida'); end if;
  return jsonb_build_object('estado', 'anadida', 'id', nuevo);
end $$;

create or replace function public.juegos_totales() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'palabras', (select count(*) from public.juegos_entradas where bote = 'palabras'),
    'preguntas', (select count(*) from public.juegos_entradas where bote = 'preguntas'),
    'bingo', (select count(*) from public.juegos_entradas where bote = 'bingo'),
    'tonos', coalesce((select jsonb_object_agg(tono, n) from (select tono, count(*) n from public.juegos_entradas where bote = 'preguntas' group by tono) x), '{}'))
  where public.es_miembro()
$$;

-- PARTIDAS =================================================================
-- Toda la partida esta en su fila: asi cada cambio se hace con la fila bloqueada y todos ven siempre un estado entero.
--   frases:   [{ id, texto }]           las que estan en algun carton; en el resto se nombran por su posicion (desde 0)
--   cartones: { usuario: [posiciones] } por filas, lado x lado
--   marcas:   [{ id, f, u, c }]         frase, quien la ha marcado y cuando, en orden
--   premios:  [{ u, tipo, m, c, puesto }] linea y bingo de cada uno, con la marca que se lo dio. Empate si es la misma marca.
create table public.bingo_partidas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 40),
  creador uuid references public.usuarios (id) on delete set null,
  lado integer not null check (lado in (4, 5)),
  diagonales boolean not null default false,
  jugadores uuid[] not null,
  frases jsonb not null,
  cartones jsonb not null,
  marcas jsonb not null default '[]',
  premios jsonb not null default '[]',
  estado text not null default 'abierta' check (estado in ('abierta', 'terminada')),
  cambios integer not null default 0,
  creada_en timestamptz not null default now(),
  terminada_en timestamptz
);
create index on public.bingo_partidas using gin (jugadores);
alter table public.bingo_partidas enable row level security;
create policy "la partida la ven sus jugadores" on public.bingo_partidas for select to authenticated
  using ((select auth.uid()) = any (jugadores) and (select public.es_miembro()));
revoke all on public.bingo_partidas from anon, authenticated;
grant select on public.bingo_partidas to authenticated;
grant all on public.bingo_partidas to service_role;
alter publication supabase_realtime add table public.bingo_partidas;

-- Avisos
alter table public.avisos drop constraint avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago',
  'tierlists-nueva', 'porras-nueva', 'porras-resultado', 'bingo-invita', 'bingo-canta'));
alter table public.avisos_apagados drop constraint avisos_apagados_tipo_check;
alter table public.avisos_apagados add constraint avisos_apagados_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago',
  'tierlists-nueva', 'porras-nueva', 'porras-resultado', 'bingo-invita', 'bingo-canta'));

-- Crea la partida y reparte. Entran todas las frases del bote o una seleccion: las elegidas (de las que uno puede ver)
-- y, con "resto", todas las que no ve. Salen 1,5 veces las de un carton, para que coincidan entre jugadores.
create function public.bingo_crear(nombre text, jugadores uuid[], lado integer, diagonales boolean default false,
  elegidas uuid[] default null, resto boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  yo uuid := auth.uid(); admin boolean := public.es_admin(); n integer := lado * lado;
  j uuid[]; candidatas uuid[]; baraja uuid[]; usadas uuid[]; mano uuid[]; manos jsonb := '{}'; u uuid; nueva uuid; hechos text[] := '{}'; firma text;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  nombre := regexp_replace(btrim(coalesce(nombre, '')), '\s+', ' ', 'g');
  if char_length(nombre) not between 1 and 40 then raise exception 'Ponle un nombre a la partida (máximo 40 letras).'; end if;
  if lado is null or lado not in (4, 5) then raise exception 'El cartón es de 4×4 o de 5×5.'; end if;
  select array_agg(x.id order by x.id = yo desc, x.nombre) into j from public.usuarios x where x.activo and (x.id = any (jugadores) or x.id = yo);
  if cardinality(j) < 2 then raise exception 'Elige al menos a otra persona.'; end if;

  select array_agg(e.id) into candidatas from public.juegos_entradas e where e.bote = 'bingo'
    and (elegidas is null or e.id = any (elegidas) and (admin or e.autor = yo) or resto and not (admin or coalesce(e.autor = yo, false)));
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
end $$;

-- Quien ha cantado que, calculado siempre entero desde las marcas (asi deshacer no deja nada a medias).
create function public.bingo_premios(cartones jsonb, marcas jsonb, lado integer, diagonales boolean) returns jsonb
language sql immutable set search_path = '' as $$
  with m as (select (x ->> 'f')::int f, n, x from jsonb_array_elements(marcas) with ordinality y(x, n)),
  c as (select k.key u, (p.n - 1)::int pos, p.f::int f from jsonb_each(cartones) k, jsonb_array_elements_text(k.value) with ordinality p(f, n)),
  l as (
    select u, f, 'linea' tipo, 'f' || pos / lado cual from c
    union all select u, f, 'linea', 'c' || pos % lado from c
    union all select u, f, 'linea', 'd1' from c where diagonales and pos % (lado + 1) = 0
    union all select u, f, 'linea', 'd2' from c where diagonales and pos % (lado - 1) = 0 and pos between 1 and lado * lado - 2
    union all select u, f, 'bingo', 'todo' from c),
  h as (select l.u, l.tipo, l.cual, max(m.n) n from l left join m on m.f = l.f group by 1, 2, 3 having count(m.n) = lado * case l.tipo when 'bingo' then lado else 1 end),
  p as (select u, tipo, min(n) n from h group by 1, 2)
  select coalesce(jsonb_agg(jsonb_build_object('u', p.u, 'tipo', p.tipo, 'm', m.x -> 'id', 'c', m.x -> 'c', 'puesto', p.puesto) order by p.n, p.tipo desc, p.u), '[]')
  from (select *, dense_rank() over (partition by tipo order by n) puesto from p) p join m on m.n = p.n
$$;

-- La partida, bloqueada, si juego en ella y sigue abierta.
create function public.bingo_mia(p uuid) returns public.bingo_partidas
language plpgsql security definer set search_path = '' as $$
declare x public.bingo_partidas;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.bingo_partidas where id = p for update;
  if not found or not (auth.uid() = any (x.jugadores)) then raise exception 'Esa partida no existe.'; end if;
  if x.estado <> 'abierta' then raise exception 'Esta partida ya ha terminado.'; end if;
  return x;
end $$;

-- "Ha pasado": se tacha en todos los cartones. Devuelve { estado: 'marcada' | 'ya', marca, cartones }.
create function public.bingo_marcar(p uuid, f integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.bingo_partidas := public.bingo_mia(p); ya jsonb; marca jsonb; todas jsonb; gana jsonb; en integer; t record; quien text;
begin
  if f is null or f < 0 or f >= jsonb_array_length(x.frases) then raise exception 'Esa frase no está en la partida.'; end if;
  select count(*) into en from jsonb_each(x.cartones) c where c.value @> to_jsonb(f);
  select m into ya from jsonb_array_elements(x.marcas) m where (m ->> 'f')::int = f;
  if ya is not null then return jsonb_build_object('estado', 'ya', 'marca', ya, 'cartones', en); end if;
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
  return jsonb_build_object('estado', 'marcada', 'marca', marca, 'cartones', en);
end $$;

-- Deshacer lo que uno acaba de marcar: 10 segundos (y 5 de margen por la conexion). Se lleva los premios y avisos que dio.
create function public.bingo_deshacer(p uuid, marca uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare x public.bingo_partidas := public.bingo_mia(p); m jsonb; quedan jsonb;
begin
  select k into m from jsonb_array_elements(x.marcas) k where k ->> 'id' = marca::text;
  if m is null then return; end if;
  if m ->> 'u' <> auth.uid()::text then raise exception 'Solo puede deshacerlo quien lo ha marcado.' using errcode = '42501'; end if;
  if (m ->> 'c')::timestamptz < now() - interval '15 seconds' then raise exception 'Ya no se puede deshacer.'; end if;
  select coalesce(jsonb_agg(k order by n), '[]') into quedan from jsonb_array_elements(x.marcas) with ordinality y(k, n) where k ->> 'id' <> marca::text;
  update public.bingo_partidas set marcas = quedan, premios = public.bingo_premios(x.cartones, quedan, x.lado, x.diagonales), cambios = cambios + 1 where id = p;
  delete from public.avisos a where a.origen = p and a.detalle = marca;
end $$;

create function public.bingo_terminar(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.bingo_partidas := public.bingo_mia(p);
begin
  if x.creador is distinct from auth.uid() and not public.es_admin() then raise exception 'Solo quien creó la partida puede terminarla.'; end if;
  update public.bingo_partidas set estado = 'terminada', terminada_en = now(), cambios = cambios + 1 where id = p;
end $$;
create function public.bingo_borrar(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.bingo_partidas where id = p and public.es_miembro() and (creador = auth.uid() or public.es_admin());
  if not found then raise exception 'Solo quien creó la partida puede borrarla.'; end if;
  delete from public.avisos where origen = p;
end $$;

-- Las frases que puedo ver (las mias; el admin, todas), con las noches en que han salido y en las que han pasado.
create function public.bingo_frases() returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (
    select (f.x ->> 'id')::uuid id, count(*) noches, count(*) filter (where p.marcas @> jsonb_build_array(jsonb_build_object('f', f.n - 1))) pasadas
    from public.bingo_partidas p, jsonb_array_elements(p.frases) with ordinality f(x, n) group by 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto, 'autor', e.autor, 'noches', coalesce(s.noches, 0), 'pasadas', coalesce(s.pasadas, 0))
    order by e.creado_en desc, e.id), '[]')
  from public.juegos_entradas e left join s on s.id = e.id
  where e.bote = 'bingo' and public.es_miembro() and (e.autor = auth.uid() or public.es_admin())
$$;

revoke execute on function public.bingo_crear(text, uuid[], integer, boolean, uuid[], boolean), public.bingo_marcar(uuid, integer), public.bingo_deshacer(uuid, uuid),
  public.bingo_terminar(uuid), public.bingo_borrar(uuid), public.bingo_frases() from public, anon;
grant execute on function public.bingo_crear(text, uuid[], integer, boolean, uuid[], boolean), public.bingo_marcar(uuid, integer), public.bingo_deshacer(uuid, uuid),
  public.bingo_terminar(uuid), public.bingo_borrar(uuid), public.bingo_frases() to authenticated;
revoke execute on function public.bingo_premios(jsonb, jsonb, integer, boolean), public.bingo_mia(uuid) from public, anon, authenticated;
