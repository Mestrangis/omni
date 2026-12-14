-- Herramienta Cartas. Ninguna tabla se puede leer ni escribir desde la app (salvo el pulso):
-- todo pasa por las funciones de abajo, que deciden que puede ver cada uno.
create extension if not exists fuzzystrmatch with schema extensions;

create table public.cartas (
  id uuid primary key,
  numero integer not null unique,
  creador uuid references public.usuarios (id) on delete set null,
  nombre text not null check (char_length(nombre) between 1 and 40),
  descripcion text not null default '' check (char_length(descripcion) <= 180),
  foto_url text not null check (foto_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  rareza text not null check (rareza in ('comun', 'rara', 'epica', 'legendaria', 'mitica')),
  estadisticas jsonb not null default '[]',
  fecha timestamptz not null,
  lugar text check (char_length(lugar) <= 40),
  comunitaria boolean not null default false,
  claves_total integer not null,
  claves_necesarias integer not null,
  -- descubierta_en manda: si se borra la cuenta de quien la descubrio, sigue estando descubierta.
  descubierta_por uuid references public.usuarios (id) on delete set null,
  descubierta_en timestamptz,
  creado_en timestamptz not null default now(),
  check (claves_necesarias between 1 and claves_total)
);
create index on public.cartas (creador);

-- SECRETO. Las variantes de la misma clave comparten el numero de "clave".
create table public.carta_variantes (
  carta_id uuid not null references public.cartas (id) on delete cascade,
  clave integer not null,
  orden integer not null,
  texto text not null,
  palabras text[] not null, -- ya normalizadas
  primary key (carta_id, clave, orden)
);

create table public.carta_coleccion (
  usuario uuid not null references public.usuarios (id) on delete cascade,
  carta_id uuid not null references public.cartas (id) on delete cascade,
  origen text not null check (origen in ('creada', 'descubierta', 'regalada', 'comunitaria')),
  de uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  primary key (usuario, carta_id)
);
create index on public.carta_coleccion (carta_id);

create table public.carta_casi (
  usuario uuid not null references public.usuarios (id) on delete cascade,
  carta_id uuid not null references public.cartas (id) on delete cascade,
  aciertos integer not null,
  palabras text not null,
  creado_en timestamptz not null default now(),
  primary key (usuario, carta_id)
);
create index on public.carta_casi (carta_id);

create table public.carta_busquedas (
  id bigint generated always as identity primary key,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  creado_en timestamptz not null default now()
);
create index on public.carta_busquedas (usuario, creado_en);

create table public.carta_pistas (
  id uuid primary key default gen_random_uuid(),
  semana date not null,
  carta_id uuid not null references public.cartas (id) on delete cascade,
  palabra text not null,
  revisada boolean not null default false, -- el admin ya ha decidido sobre sus avisos
  unique (semana, carta_id)
);
create table public.carta_avisos (
  pista_id uuid not null references public.carta_pistas (id) on delete cascade,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  primary key (pista_id, usuario)
);
create table public.carta_castigos (
  usuario uuid primary key references public.usuarios (id) on delete cascade,
  hasta timestamptz not null,
  palabra text not null
);
create table public.cartas_ajustes (
  id integer primary key default 1 check (id = 1),
  palabras integer not null default 6 check (palabras between 1 and 20),
  busquedas integer not null default 10 check (busquedas between 1 and 200),
  pistas integer not null default 3 check (pistas between 0 and 20),
  antiguedad integer not null default 30 check (antiguedad between 0 and 365)
);
insert into public.cartas_ajustes default values;

-- Senal sin datos: cambia cuando pasa algo, para que las apps abiertas vuelvan a preguntar.
create table public.cartas_pulso (
  id integer primary key default 1 check (id = 1),
  en timestamptz not null default now()
);
insert into public.cartas_pulso default values;
create function public.cartas_pulsar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin update public.cartas_pulso set en = clock_timestamp() where id = 1; return null; end $$;
create trigger pulso after insert or update or delete on public.cartas for each statement execute function public.cartas_pulsar();
create trigger pulso after insert or delete on public.carta_coleccion for each statement execute function public.cartas_pulsar();
create trigger pulso after insert or update or delete on public.carta_pistas for each statement execute function public.cartas_pulsar();
create trigger pulso after insert or update or delete on public.carta_castigos for each statement execute function public.cartas_pulsar();
create trigger pulso after update on public.cartas_ajustes for each statement execute function public.cartas_pulsar();

alter table public.cartas enable row level security;
alter table public.carta_variantes enable row level security;
alter table public.carta_coleccion enable row level security;
alter table public.carta_casi enable row level security;
alter table public.carta_busquedas enable row level security;
alter table public.carta_pistas enable row level security;
alter table public.carta_avisos enable row level security;
alter table public.carta_castigos enable row level security;
alter table public.cartas_ajustes enable row level security;
alter table public.cartas_pulso enable row level security;
create policy "el grupo nota los cambios" on public.cartas_pulso for select to authenticated
  using ((select public.es_miembro()));
revoke all on public.cartas, public.carta_variantes, public.carta_coleccion, public.carta_casi, public.carta_busquedas,
  public.carta_pistas, public.carta_avisos, public.carta_castigos, public.cartas_ajustes, public.cartas_pulso
  from anon, authenticated;
grant select on public.cartas_pulso to authenticated;
alter publication supabase_realtime add table public.cartas_pulso;

-- Quien llama -------------------------------------------------------------
create function public.cartas_yo() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_miembro() then raise exception 'No tienes permiso.' using errcode = '42501'; end if;
  return auth.uid();
end $$;
create function public.cartas_soy_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo el admin puede hacer esto.' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- Comparar palabras -------------------------------------------------------
-- "¡En Llamas!" -> {en,llamas}
create function public.cartas_palabras(t text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(p order by n), '{}') from regexp_split_to_table(
    regexp_replace(translate(lower(t), 'áàäâãåéèëêíìïîóòöôõúùüûñç', 'aaaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', ' ', 'g'),
    '\s+') with ordinality x(p, n) where p <> ''
$$;
-- La palabra y sus posibles singulares: flores -> flore, flor; luces -> luce, luc, luz.
create function public.cartas_formas(p text) returns text[]
language sql immutable set search_path = '' as $$
  select array_remove(array[p,
    case when p ~ '^.{3,}s$' then left(p, -1) end,
    case when p ~ '^.{3,}es$' then left(p, -2) end,
    case when p ~ '^.{2,}ces$' then left(p, -3) || 'z' end], null)
$$;
create function public.cartas_palabra_igual(escrita text, buena text) returns boolean
language sql immutable set search_path = '' as $$
  select escrita = buena or case when escrita ~ '^[0-9]+$' or buena ~ '^[0-9]+$' then false else
    public.cartas_formas(escrita) && public.cartas_formas(buena)
    or exists (select 1 from unnest(public.cartas_formas(escrita)) a, unnest(public.cartas_formas(buena)) b
      where char_length(b) >= 5 and char_length(a) >= 4 and abs(char_length(a) - char_length(b)) <= 1
        and extensions.levenshtein(a, b) <= 1) end
$$;
-- La variante aparece entera y seguida dentro de lo escrito.
create function public.cartas_contiene(escrito text[], variante text[]) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select 1 from generate_series(0, cardinality(escrito) - cardinality(variante)) d
    where not exists (select 1 from generate_subscripts(variante, 1) i
      where not public.cartas_palabra_igual(escrito[d + i], variante[i])))
$$;

-- Lo que ve quien tiene la carta (sin claves).
create function public.cartas_ficha(c public.cartas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) || jsonb_build_object('tienen',
    (select count(*) from public.carta_coleccion k join public.usuarios u on u.id = k.usuario and u.activo where k.carta_id = c.id))
$$;
create function public.cartas_claves_de(c uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(v order by clave), '[]') from (
    select clave, jsonb_agg(texto order by orden) v from public.carta_variantes where carta_id = c group by clave) x
$$;
create function public.cartas_quedan(u uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('quedan', greatest(0, (select busquedas from public.cartas_ajustes) - count(*)),
    -- segundos hasta recuperar una busqueda
    'espera', coalesce(ceil(extract(epoch from min(creado_en) + interval '1 hour' - now())), 0))
  from public.carta_busquedas where usuario = u and creado_en > now() - interval '1 hour'
$$;

create function public.cartas_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  return jsonb_build_object(
    'total', (select count(*) from public.cartas),
    'maximo', (select coalesce(max(numero), 0) from public.cartas),
    'rarezas', (select coalesce(jsonb_object_agg(rareza, n), '{}') from (select rareza, count(*) n from public.cartas group by rareza) x),
    'personas', (select count(*) from public.usuarios where activo),
    'reglas', (select to_jsonb(a) - 'id' from public.cartas_ajustes a),
    'castigo', (select jsonb_build_object('hasta', hasta, 'palabra', palabra) from public.carta_castigos where usuario = yo and hasta > now()),
    'cartas', (select coalesce(jsonb_agg(public.cartas_ficha(c) || jsonb_build_object('origen', k.origen, 'de', k.de, 'conseguida_en', k.creado_en)
        order by k.creado_en desc, c.numero desc), '[]')
      from public.carta_coleccion k join public.cartas c on c.id = k.carta_id where k.usuario = yo),
    'casi', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', k.aciertos,
        'necesarias', c.claves_necesarias, 'palabras', k.palabras, 'fecha', k.creado_en) order by k.creado_en desc, c.id), '[]')
      from public.carta_casi k join public.cartas c on c.id = k.carta_id where k.usuario = yo)
  ) || public.cartas_quedan(yo);
end $$;

-- Crear y editar ----------------------------------------------------------
create function public.cartas_guardar(d jsonb) returns uuid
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
  perform pg_advisory_xact_lock(73120); -- numeros de carta seguidos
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

  insert into public.cartas as c (id, numero, creador, nombre, descripcion, foto_url, rareza, estadisticas, fecha, lugar,
    comunitaria, claves_total, claves_necesarias)
  values (cid, (select coalesce(max(numero), 0) + 1 from public.cartas), yo, btrim(d ->> 'nombre'), btrim(coalesce(d ->> 'descripcion', '')),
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

create function public.cartas_para_editar(c uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo(); k public.cartas;
begin
  select * into k from public.cartas where id = c and creador = yo;
  if k.id is null then raise exception 'Solo puede editarla quien la creó.' using errcode = '42501'; end if;
  return to_jsonb(k) || jsonb_build_object('claves', public.cartas_claves_de(c));
end $$;

-- La borra el admin, o quien la creo mientras no la tenga nadie mas.
create function public.cartas_borrar(c uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  if not public.es_admin() then
    if not exists (select 1 from public.cartas where id = c and creador = yo) then
      raise exception 'Solo puede borrarla quien la creó.' using errcode = '42501';
    end if;
    if exists (select 1 from public.carta_coleccion where carta_id = c and usuario <> yo) then
      raise exception 'Ya la tiene más gente: solo puede borrarla el admin.';
    end if;
  elsif not exists (select 1 from public.carta_coleccion where carta_id = c and usuario = yo) then
    raise exception 'No tienes esa carta.' using errcode = '42501';
  end if;
  delete from public.cartas where id = c;
end $$;

-- Regalar -----------------------------------------------------------------
create function public.cartas_quien_tiene(c uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  if not exists (select 1 from public.cartas where id = c and creador = yo) then
    raise exception 'Solo puede regalarla quien la creó.' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(usuario), '[]') from public.carta_coleccion where carta_id = c);
end $$;
create function public.cartas_regalar(c uuid, personas jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo(); n integer;
begin
  if not exists (select 1 from public.cartas where id = c and creador = yo) then
    raise exception 'Solo puede regalarla quien la creó.' using errcode = '42501';
  end if;
  insert into public.carta_coleccion (usuario, carta_id, origen, de)
    select u.id, c, 'regalada', yo from public.usuarios u
    where u.activo and u.id in (select x::uuid from jsonb_array_elements_text(personas) x)
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
-- Conseguir una carta, sea como sea, la quita de "casi encontradas".
create function public.carta_coleccion_despues() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.carta_casi where usuario = new.usuario and carta_id = new.carta_id;
  return null;
end $$;
create trigger despues after insert on public.carta_coleccion for each row execute function public.carta_coleccion_despues();
-- Quien llega nuevo recibe las comunitarias ya desbloqueadas.
create function public.cartas_bienvenida() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.carta_coleccion (usuario, carta_id, origen, de)
    select new.id, id, 'comunitaria', descubierta_por from public.cartas where comunitaria and descubierta_en is not null;
  return null;
end $$;
create trigger cartas_bienvenida after insert on public.usuarios for each row execute function public.cartas_bienvenida();

-- Revelar -----------------------------------------------------------------
create function public.cartas_revelar(texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  aj public.cartas_ajustes;
  escrito text[] := public.cartas_palabras(left(texto, 300));
  q jsonb; elegida public.cartas; parciales jsonb; nueva boolean := false;
begin
  select * into aj from public.cartas_ajustes;
  if cardinality(escrito) = 0 then raise exception 'Escribe alguna palabra.'; end if;
  if cardinality(escrito) > aj.palabras then raise exception 'Como mucho, % palabras por búsqueda.', aj.palabras; end if;

  perform pg_advisory_xact_lock(73121, hashtext(yo::text)); -- una busqueda a la vez por persona
  q := public.cartas_quedan(yo);
  if (q ->> 'quedan')::integer = 0 then return jsonb_build_object('resultado', 'limite') || q; end if;
  delete from public.carta_busquedas where usuario = yo and creado_en < now() - interval '1 day';
  insert into public.carta_busquedas (usuario) values (yo);
  q := public.cartas_quedan(yo);

  create temp table if not exists cartas_aciertos (carta uuid, n integer, hacen_falta integer) on commit delete rows;
  delete from pg_temp.cartas_aciertos;
  insert into pg_temp.cartas_aciertos
    select c.id, count(distinct v.clave), c.claves_necesarias
    from public.cartas c join public.carta_variantes v on v.carta_id = c.id
    where not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = yo)
      and public.cartas_contiene(escrito, v.palabras)
    group by c.id;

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
    return jsonb_build_object('resultado', 'carta', 'desbloqueada', nueva,
      'carta', public.cartas_ficha(elegida) || jsonb_build_object('origen', 'descubierta', 'de', null, 'conseguida_en', now())) || q;
  end if;

  insert into public.carta_casi as k (usuario, carta_id, aciertos, palabras)
    select yo, carta, n, btrim(left(texto, 300)) from pg_temp.cartas_aciertos
    on conflict (usuario, carta_id) do update
      set aciertos = excluded.aciertos, palabras = excluded.palabras, creado_en = now()
      where excluded.aciertos >= k.aciertos;
  select jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', a.n, 'necesarias', a.hacen_falta)
    order by a.n::numeric / a.hacen_falta desc, c.id) into parciales
    from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta;
  return (case when parciales is null then jsonb_build_object('resultado', 'nada')
    else jsonb_build_object('resultado', 'casi', 'parciales', parciales) end) || q;
end $$;

-- Pistas ------------------------------------------------------------------
create function public.cartas_semana() returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'Europe/Madrid')::date
$$;
-- La llama pg_cron los lunes. Si se repite en la misma semana no hace nada.
create function public.cartas_publicar_pistas() returns void
language plpgsql security definer set search_path = '' as $$
declare aj public.cartas_ajustes; sem date := public.cartas_semana();
begin
  perform pg_advisory_xact_lock(73122);
  if exists (select 1 from public.carta_pistas where semana = sem) then return; end if;
  select * into aj from public.cartas_ajustes;
  insert into public.carta_pistas (semana, carta_id, palabra)
    select sem, carta_id, texto from (
      select distinct on (palabras) * from (
        -- Una por carta; mejor una palabra suelta que una frase, y nunca una ya publicada.
        select distinct on (v.carta_id) v.carta_id, v.texto, v.palabras
        from public.carta_variantes v join public.cartas c on c.id = v.carta_id
        where c.descubierta_en is null and c.creado_en <= now() - make_interval(days => aj.antiguedad)
          and not exists (select 1 from public.carta_pistas p where p.carta_id = c.id
            and public.cartas_palabras(p.palabra) = v.palabras)
        order by v.carta_id, (cardinality(v.palabras) > 1), random()) una_por_carta
      order by palabras, random()) sin_repetir
    order by random() limit aj.pistas;
end $$;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- Domingo 23:10 UTC: ya es lunes en Espana, en invierno y en verano.
    perform cron.schedule('cartas-pistas', '10 23 * * 0', 'select public.cartas_publicar_pistas()');
  end if;
end $$;

create function public.cartas_tablon() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo(); admin boolean := public.es_admin();
begin
  -- Ni rastro de a que carta pertenece cada palabra.
  return jsonb_build_object('semana', public.cartas_semana(), 'pistas', (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'semana', p.semana, 'palabra', p.palabra,
        'descubierta', c.descubierta_en is not null, 'por', c.descubierta_por,
        'avisada', exists (select 1 from public.carta_avisos a where a.pista_id = p.id and a.usuario = yo))
      || case when admin then jsonb_build_object('dias', extract(day from now() - c.creado_en),
        'avisos', case when p.revisada then 0 else (select count(*) from public.carta_avisos a where a.pista_id = p.id) end)
        else '{}' end
      order by p.semana desc, p.id), '[]')
    from public.carta_pistas p join public.cartas c on c.id = p.carta_id));
end $$;
create function public.cartas_avisar(pista uuid, si boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  if si then insert into public.carta_avisos values (pista, yo) on conflict do nothing;
  else delete from public.carta_avisos where pista_id = pista and usuario = yo; end if;
end $$;

-- Mis cartas creadas ------------------------------------------------------
create function public.cartas_creadas() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id,
      'descubierta', (select count(*) from public.carta_coleccion k where k.carta_id = c.id and k.origen = 'descubierta'),
      'a_medias', (select count(*) from public.carta_casi k where k.carta_id = c.id),
      'regaladas', (select count(*) from public.carta_coleccion k where k.carta_id = c.id and k.origen = 'regalada'),
      'dias_para_pistas', case when c.descubierta_en is null then greatest(0, ceil(extract(epoch from
        c.creado_en + make_interval(days => (select antiguedad from public.cartas_ajustes)) - now()) / 86400)) end)
    order by c.numero desc), '[]') from public.cartas c where c.creador = yo);
end $$;

-- Actividad: nombre e id solo si quien mira tiene la carta.
create function public.cartas_actividad(cuantas integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.tipo || x.carta_id || coalesce(x.autor::text, ''), 'tipo', x.tipo,
      'autor', x.autor, 'creado_en', x.en, 'rareza', c.rareza)
      || case when k.carta_id is null then '{}' else jsonb_build_object('carta_id', c.id, 'nombre', c.nombre) end
    order by x.en desc), '[]')
  from (
    select * from (
      select 'creada' tipo, id carta_id, creador autor, creado_en en from public.cartas
      union all select 'comunitaria', id, descubierta_por, descubierta_en from public.cartas where comunitaria and descubierta_en is not null
      union all select 'descubierta', e.carta_id, e.usuario, e.creado_en from public.carta_coleccion e
        join public.cartas z on z.id = e.carta_id and not z.comunitaria where e.origen = 'descubierta') todo
    order by en desc limit least(cuantas, 200)) x
  join public.cartas c on c.id = x.carta_id
  left join public.carta_coleccion k on k.carta_id = c.id and k.usuario = yo);
end $$;

-- Admin -------------------------------------------------------------------
create function public.cartas_admin() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  return jsonb_build_object(
    'reglas', (select to_jsonb(a) - 'id' from public.cartas_ajustes a),
    'sospechosas', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'palabra', p.palabra, 'avisos', n,
        'dias', extract(day from now() - c.creado_en)) order by n desc, p.semana desc), '[]')
      from (select pista_id, count(*) n from public.carta_avisos group by pista_id) a
      join public.carta_pistas p on p.id = a.pista_id and not p.revisada join public.cartas c on c.id = p.carta_id),
    'castigos', (select coalesce(jsonb_agg(jsonb_build_object('usuario', usuario, 'hasta', hasta, 'palabra', palabra) order by hasta), '[]')
      from public.carta_castigos where hasta > now()));
end $$;
create function public.cartas_admin_ajustes(d jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  update public.cartas_ajustes set palabras = (d ->> 'palabras')::integer, busquedas = (d ->> 'busquedas')::integer,
    pistas = (d ->> 'pistas')::integer, antiguedad = (d ->> 'antiguedad')::integer where id = 1;
end $$;
create function public.cartas_admin_ver(pista uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  return (select public.cartas_ficha(c) || jsonb_build_object('claves', public.cartas_claves_de(c.id))
    from public.carta_pistas p join public.cartas c on c.id = p.carta_id where p.id = pista);
end $$;
create function public.cartas_admin_castigar(pista uuid, dias integer) returns void
language plpgsql security definer set search_path = '' as $$
declare quien uuid; pal text;
begin
  perform public.cartas_soy_admin();
  if dias not between 1 and 365 then raise exception 'Entre 1 y 365 días.'; end if;
  select c.creador, p.palabra into quien, pal from public.carta_pistas p join public.cartas c on c.id = p.carta_id where p.id = pista;
  if quien is null then raise exception 'Quien la creó ya no está en el grupo.'; end if;
  insert into public.carta_castigos values (quien, now() + make_interval(days => dias), pal)
    on conflict (usuario) do update set hasta = excluded.hasta, palabra = excluded.palabra;
  update public.carta_pistas set revisada = true where id = pista;
end $$;
create function public.cartas_admin_levantar(persona uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  delete from public.carta_castigos where usuario = persona;
end $$;
create function public.cartas_admin_borrar(pista uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  delete from public.cartas where id = (select carta_id from public.carta_pistas where id = pista);
end $$;
create function public.cartas_admin_ignorar(pista uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  update public.carta_pistas set revisada = true where id = pista;
end $$;

-- Para la tarea semanal que evita que el proyecto se pause: no dice nada del grupo.
create function public.sigo_aqui() returns boolean language sql stable set search_path = '' as $$ select true $$;

-- Permisos: solo se puede llamar a lo que usa la app.
do $$
declare f record;
begin
  for f in select oid::regprocedure firma, proname from pg_proc
    where pronamespace = 'public'::regnamespace and (proname like 'carta\_%' or proname like 'cartas\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname in ('cartas_estado', 'cartas_guardar', 'cartas_para_editar', 'cartas_borrar', 'cartas_quien_tiene', 'cartas_regalar',
      'cartas_revelar', 'cartas_tablon', 'cartas_avisar', 'cartas_creadas', 'cartas_actividad', 'cartas_admin', 'cartas_admin_ajustes',
      'cartas_admin_ver', 'cartas_admin_castigar', 'cartas_admin_levantar', 'cartas_admin_borrar', 'cartas_admin_ignorar') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;
revoke execute on function public.sigo_aqui() from public, authenticated;
grant execute on function public.sigo_aqui() to anon;
