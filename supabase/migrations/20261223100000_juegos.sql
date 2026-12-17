-- Herramienta Juegos: botes de palabras y preguntas, "¿Quién soy?" y salas de "¿Quién es más probable que…?".

-- BOTES ===================================================================
-- Cada uno ve solo lo que ha metido el (y el total); el admin lo ve todo. Se mete y se saca por funciones.
create table public.juegos_entradas (
  id uuid primary key default gen_random_uuid(),
  bote text not null check (bote in ('palabras', 'preguntas')),
  texto text not null check (char_length(btrim(texto)) between 1 and 160),
  normal text not null,
  tono text check (tono in ('suave', 'picante', 'negro', 'verde')),
  autor uuid default auth.uid() references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  ultima_vez timestamptz,
  veces integer not null default 0,
  check ((bote = 'preguntas') = (tono is not null)),
  unique (bote, normal)
);
create index on public.juegos_entradas (autor);

-- "¡Los Pingüinos!" -> "los pinguino". Plurales simples: luces -> luz, flores -> flor, gatos -> gato.
create function public.juegos_normal(t text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(case
      when p ~ '^.{2,}ces$' then left(p, -3) || 'z'
      when p ~ '^.{2,}[lnrdj]es$' then left(p, -2)
      when p ~ '^.{3,}s$' then left(p, -1)
      else p end, ' ' order by n), '')
  from regexp_split_to_table(
    regexp_replace(translate(lower(t), 'áàäâãåéèëêíìïîóòöôõúùüûñç', 'aaaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', ' ', 'g'),
    '\s+') with ordinality x(p, n) where p <> ''
$$;
-- Cuanto se pueden separar dos textos para preguntar si son el mismo.
create function public.juegos_parecidas(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select a <> b and abs(char_length(a) - char_length(b)) <= 3
    and extensions.levenshtein(left(a, 250), left(b, 250)) <= case when char_length(b) <= 5 then 1 when char_length(b) <= 14 then 2 else 3 end
$$;

alter table public.juegos_entradas enable row level security;
create policy "cada uno ve lo suyo y el admin todo" on public.juegos_entradas for select to authenticated
  using (autor = (select auth.uid()) or (select public.es_admin()));
revoke all on public.juegos_entradas from anon, authenticated;
grant select on public.juegos_entradas to authenticated;
grant all on public.juegos_entradas to service_role;

-- Meter algo en un bote. Devuelve { estado: 'anadida' | 'repetida' | 'parecida', id?, texto? }.
-- Con "parecida" no se anade: la app pregunta "¿Es la misma que X?" y, si dicen que no, vuelve a llamar con forzar.
create function public.juegos_anadir(b text, t text, tono text default null, forzar boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text := public.juegos_normal(t); x public.juegos_entradas; nuevo uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  t := regexp_replace(btrim(t), '\s+', ' ', 'g');
  if b not in ('palabras', 'preguntas') then raise exception 'Ese bote no existe.'; end if;
  if char_length(t) not between 1 and 160 or n = '' then raise exception 'Escribe entre 1 y 160 letras.'; end if;
  if b = 'preguntas' and tono not in ('suave', 'picante', 'negro', 'verde') then raise exception 'Elige el tono de la pregunta.'; end if;
  if b = 'palabras' then tono := null; end if;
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

-- Quitar algo propio del bote.
create function public.juegos_quitar(e uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.juegos_entradas where id = e and (autor = auth.uid() or public.es_admin()) and public.es_miembro()
$$;

-- Totales del bote (lo que ve todo el mundo).
create function public.juegos_totales() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'palabras', (select count(*) from public.juegos_entradas where bote = 'palabras'),
    'preguntas', (select count(*) from public.juegos_entradas where bote = 'preguntas'),
    'tonos', coalesce((select jsonb_object_agg(tono, n) from (select tono, count(*) n from public.juegos_entradas where bote = 'preguntas' group by tono) x), '{}'))
  where public.es_miembro()
$$;

-- "Al fondo del bote": lo que acaba de salir pesa casi nada y recupera el peso en unas tres semanas.
create function public.juegos_peso(ultima timestamptz) returns double precision
language sql stable set search_path = '' as $$
  select case when ultima is null then 1 else greatest(0.004, least(1, extract(epoch from now() - ultima) / (21 * 86400.0)) ^ 2) end
$$;
-- Saca una entrada (y la apunta como salida). Nunca una de "excluir" (lo que ya salio en esta partida).
create function public.juegos_sacar_interno(b text, excluir uuid[], tonos text[]) returns public.juegos_entradas
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas;
begin
  select * into x from public.juegos_entradas e
    where e.bote = b and not (e.id = any (coalesce(excluir, '{}'))) and (b = 'palabras' or e.tono = any (tonos))
    order by -ln(1 - random()) / public.juegos_peso(e.ultima_vez) limit 1 for update skip locked;
  if not found then return null; end if;
  update public.juegos_entradas set ultima_vez = now(), veces = veces + 1 where id = x.id;
  return x;
end $$;
create function public.juegos_sacar(b text, excluir uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if b <> 'palabras' then raise exception 'Las preguntas salen en las salas.'; end if;
  x := public.juegos_sacar_interno(b, excluir, null);
  if x.id is null then return null; end if;
  return jsonb_build_object('id', x.id, 'texto', x.texto);
end $$;

-- Admin: fusionar dos entradas (se queda "queda" y se suma lo de "quita") o borrar.
create function public.juegos_fusionar(queda uuid, quita uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.juegos_entradas;
begin
  if not public.es_admin() then raise exception 'Solo el admin fusiona entradas.' using errcode = '42501'; end if;
  delete from public.juegos_entradas where id = quita and id <> queda
    and bote = (select bote from public.juegos_entradas where id = queda) returning * into q;
  if not found then raise exception 'No se pueden fusionar esas dos.'; end if;
  update public.juegos_entradas set veces = veces + q.veces, ultima_vez = greatest(ultima_vez, q.ultima_vez) where id = queda;
end $$;

-- SALAS ===================================================================
-- Todo lo que ve la sala esta en su fila (Realtime la manda a quien la puede ver). Los votos, aparte y sin acceso
-- directo: la sala solo dice quien ha votado; al revelar se copia el resultado.
create table public.juegos_salas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  creador uuid references public.usuarios (id) on delete cascade,
  tonos text[] not null check (cardinality(tonos) between 1 and 4 and tonos <@ array['suave', 'picante', 'negro', 'verde']),
  jugadores uuid[] not null,
  dentro uuid[] not null default '{}',
  anonima boolean not null default false,
  estado text not null default 'esperando' check (estado in ('esperando', 'votando', 'revelada', 'cerrada')),
  ronda integer not null default 0,
  pregunta text,
  tono text,
  usadas uuid[] not null default '{}',
  votaron uuid[] not null default '{}',
  resultado jsonb,
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now()
);
create table public.juegos_votos (
  sala uuid not null references public.juegos_salas (id) on delete cascade,
  ronda integer not null,
  votante uuid not null references public.usuarios (id) on delete cascade,
  votado uuid not null references public.usuarios (id) on delete cascade,
  primary key (sala, ronda, votante)
);
alter table public.juegos_salas enable row level security;
alter table public.juegos_votos enable row level security;
create policy "la sala la ven los suyos" on public.juegos_salas for select to authenticated
  using ((select auth.uid()) = any (jugadores) and (select public.es_miembro()));
revoke all on public.juegos_salas, public.juegos_votos from anon, authenticated;
grant select on public.juegos_salas to authenticated;
grant all on public.juegos_salas, public.juegos_votos to service_role;
alter publication supabase_realtime add table public.juegos_salas;

-- Una sala sigue viva si se ha movido en las ultimas 6 horas.
create function public.juegos_sala_mia(s uuid) returns public.juegos_salas
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.juegos_salas where id = s for update;
  if not found or not (auth.uid() = any (x.jugadores)) then raise exception 'Esa sala no existe.'; end if;
  if x.estado = 'cerrada' or x.actualizada_en < now() - interval '6 hours' then raise exception 'Esa sala ya ha terminado.'; end if;
  return x;
end $$;

create function public.juegos_sala_crear(tonos text[], jugadores uuid[], anonima boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare j uuid[]; c text; nueva uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select array_agg(distinct u.id) into j from public.usuarios u where u.activo and (u.id = any (jugadores) or u.id = auth.uid());
  if cardinality(tonos) = 0 or not (tonos <@ array['suave', 'picante', 'negro', 'verde']) then raise exception 'Elige al menos un tono.'; end if;
  loop
    c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4));
    exit when not exists (select 1 from public.juegos_salas where codigo = c);
  end loop;
  insert into public.juegos_salas (codigo, creador, tonos, jugadores, dentro, anonima)
    values (c, auth.uid(), (select array_agg(distinct x) from unnest(tonos) x), j, array[auth.uid()], coalesce(anonima, false))
    returning id into nueva;
  return nueva;
end $$;

-- Entrar: por el aviso (ya invitado) o con el codigo (se anade a la sala).
create function public.juegos_sala_entrar(s uuid default null, codigo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.juegos_salas k where (k.id = s or k.codigo = upper(btrim(juegos_sala_entrar.codigo)))
    and k.estado <> 'cerrada' and k.actualizada_en > now() - interval '6 hours' for update;
  if not found then raise exception 'No hay ninguna sala abierta con ese código.'; end if;
  if s is not null and codigo is null and not (auth.uid() = any (x.jugadores)) then raise exception 'Esa sala no existe.'; end if;
  update public.juegos_salas set
    jugadores = case when auth.uid() = any (jugadores) then jugadores else jugadores || auth.uid() end,
    dentro = case when auth.uid() = any (dentro) then dentro else dentro || auth.uid() end,
    actualizada_en = now()
  where id = x.id;
  return x.id;
end $$;

-- Cuando han votado todos los de dentro (o el creador lo pide), se cuenta y se copia a la sala.
create function public.juegos_sala_contar(s uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas; r jsonb;
begin
  select * into x from public.juegos_salas where id = s;
  select jsonb_build_object(
    'cuentas', coalesce((select jsonb_object_agg(votado, n) from (select votado, count(*) n from public.juegos_votos where sala = s and ronda = x.ronda group by votado) c), '{}'),
    'votos', case when x.anonima then null else coalesce((select jsonb_object_agg(votante, votado) from public.juegos_votos where sala = s and ronda = x.ronda), '{}') end)
    into r;
  update public.juegos_salas set estado = 'revelada', resultado = r, actualizada_en = now() where id = s;
end $$;

create function public.juegos_sala_votar(s uuid, a uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas := public.juegos_sala_mia(s);
begin
  if x.estado <> 'votando' then raise exception 'Ahora no se vota.'; end if;
  if not (auth.uid() = any (x.dentro)) then raise exception 'Entra en la sala para votar.'; end if;
  if not (a = any (x.dentro)) then raise exception 'Esa persona no está en la sala.'; end if;
  insert into public.juegos_votos values (s, x.ronda, auth.uid(), a)
    on conflict (sala, ronda, votante) do update set votado = excluded.votado;
  update public.juegos_salas set votaron = (select array_agg(votante) from public.juegos_votos where sala = s and ronda = x.ronda), actualizada_en = now()
    where id = s returning * into x;
  if x.dentro <@ x.votaron then perform public.juegos_sala_contar(s); end if;
end $$;

-- Solo el creador: siguiente pregunta, revelar ya (si alguien no vota) y cerrar.
create function public.juegos_sala_siguiente(s uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas := public.juegos_sala_mia(s); p public.juegos_entradas;
begin
  if x.creador <> auth.uid() then raise exception 'Solo quien creó la sala pasa de pregunta.' using errcode = '42501'; end if;
  p := public.juegos_sacar_interno('preguntas', x.usadas, x.tonos);
  if p.id is null then raise exception 'No quedan preguntas de esos tonos en el bote. Añadid más.'; end if;
  update public.juegos_salas set estado = 'votando', ronda = ronda + 1, pregunta = p.texto, tono = p.tono,
    usadas = usadas || p.id, votaron = '{}', resultado = null, actualizada_en = now() where id = s;
end $$;
create function public.juegos_sala_revelar(s uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas := public.juegos_sala_mia(s);
begin
  if x.creador <> auth.uid() then raise exception 'Solo quien creó la sala puede revelar.' using errcode = '42501'; end if;
  if x.estado <> 'votando' then return; end if;
  perform public.juegos_sala_contar(s);
end $$;
-- Salir: el creador cierra la sala para todos; los demas solo se salen.
create function public.juegos_sala_salir(s uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_salas := public.juegos_sala_mia(s);
begin
  if x.creador = auth.uid() then
    update public.juegos_salas set estado = 'cerrada', actualizada_en = now() where id = s;
    delete from public.juegos_votos where sala = s;
  else
    update public.juegos_salas set dentro = array_remove(dentro, auth.uid()), actualizada_en = now() where id = s returning * into x;
    if x.estado = 'votando' and cardinality(x.votaron) > 0 and x.dentro <@ x.votaron then perform public.juegos_sala_contar(s); end if;
  end if;
end $$;

-- Las salas terminadas no se guardan: se borran al crear otra.
create function public.juegos_salas_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.juegos_salas where estado = 'cerrada' or actualizada_en < now() - interval '1 day';
  return new;
end $$;
create trigger juegos_salas_antes before insert on public.juegos_salas for each row execute function public.juegos_salas_antes();

revoke execute on function public.juegos_anadir(text, text, text, boolean), public.juegos_quitar(uuid), public.juegos_totales(),
  public.juegos_sacar(text, uuid[]), public.juegos_fusionar(uuid, uuid), public.juegos_sala_crear(text[], uuid[], boolean),
  public.juegos_sala_entrar(uuid, text), public.juegos_sala_votar(uuid, uuid), public.juegos_sala_siguiente(uuid),
  public.juegos_sala_revelar(uuid), public.juegos_sala_salir(uuid) from public, anon;
grant execute on function public.juegos_anadir(text, text, text, boolean), public.juegos_quitar(uuid), public.juegos_totales(),
  public.juegos_sacar(text, uuid[]), public.juegos_fusionar(uuid, uuid), public.juegos_sala_crear(text[], uuid[], boolean),
  public.juegos_sala_entrar(uuid, text), public.juegos_sala_votar(uuid, uuid), public.juegos_sala_siguiente(uuid),
  public.juegos_sala_revelar(uuid), public.juegos_sala_salir(uuid) to authenticated;
revoke execute on function public.juegos_sacar_interno(text, uuid[], text[]), public.juegos_sala_mia(uuid), public.juegos_sala_contar(uuid)
  from public, anon, authenticated;
