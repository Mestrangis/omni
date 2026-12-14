-- Herramienta Contadores.
create table public.contadores (
  id uuid primary key default gen_random_uuid(),
  creador uuid default auth.uid() references public.usuarios (id) on delete set null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 80),
  tipo text not null check (tipo in ('contador', 'tiempo', 'cuenta')),
  sujeto_usuario uuid references public.usuarios (id) on delete set null,
  sujeto_texto text check (char_length(sujeto_texto) <= 60),
  valor_inicial integer not null default 0 check (valor_inicial between 0 and 9999999),
  desde timestamptz,
  hasta timestamptz,
  imagen_url text check (imagen_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  color_fondo text not null check (color_fondo ~ '^#[0-9A-Fa-f]{6}$'),
  color_numero text not null check (color_numero ~ '^#[0-9A-Fa-f]{6}$'),
  tipografia text not null check (tipografia in ('cartel', 'estadio', 'grada', 'titular', 'marcador', 'bloque')),
  visibilidad text not null default 'privado' check (visibilidad in ('privado', 'grupo', 'personas')),
  grupo_permiso text not null default 'sumar' check (grupo_permiso in ('ver', 'sumar')),
  archivado boolean not null default false,
  -- Cache que mantienen los disparadores; la app no puede escribirla.
  valor integer not null default 0,
  record_segundos bigint,
  ultima_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (tipo <> 'tiempo' or desde is not null),
  check (tipo <> 'cuenta' or hasta is not null)
);
create index on public.contadores (creador);

create table public.contador_miembros (
  contador_id uuid not null references public.contadores (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  permiso text not null default 'ver' check (permiso in ('ver', 'sumar')),
  primary key (contador_id, usuario_id)
);
create index on public.contador_miembros (usuario_id);

create table public.contador_entradas (
  id uuid primary key default gen_random_uuid(),
  contador_id uuid not null references public.contadores (id) on delete cascade,
  autor uuid default auth.uid() references public.usuarios (id) on delete set null,
  tipo text not null check (tipo in ('suma', 'resta', 'reinicio', 'nota')),
  texto text check (char_length(texto) <= 500),
  imagen_url text check (imagen_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  valor integer,
  racha_desde timestamptz,
  racha_segundos bigint,
  es_record boolean not null default false,
  creado_en timestamptz not null default now()
);
create index on public.contador_entradas (contador_id, creado_en desc);
create index on public.contador_entradas (creado_en desc);

-- Permisos --------------------------------------------------------------
create function public.contador_permiso_propio(c uuid) returns text
language sql stable security definer set search_path = '' as $$
  select permiso from public.contador_miembros where contador_id = c and usuario_id = (select auth.uid())
$$;
create function public.contador_gestiona(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contadores k where k.id = c and public.es_miembro()
    and (k.creador = auth.uid() or (k.creador is null and public.es_admin())))
$$;
create function public.contador_ve(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contadores k where k.id = c and public.es_miembro()
    and (k.creador = auth.uid() or (k.creador is null and public.es_admin()) or k.visibilidad = 'grupo'
      or (k.visibilidad = 'personas' and public.contador_permiso_propio(c) is not null)))
$$;
create function public.contador_suma(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contadores k where k.id = c and public.es_miembro()
    and (k.creador = auth.uid() or (k.creador is null and public.es_admin())
      or (k.visibilidad = 'grupo' and k.grupo_permiso = 'sumar')
      or (k.visibilidad = 'personas' and public.contador_permiso_propio(c) = 'sumar')))
$$;

alter table public.contadores enable row level security;
alter table public.contador_miembros enable row level security;
alter table public.contador_entradas enable row level security;

create policy "ver contadores" on public.contadores for select to authenticated using (
  (select public.es_miembro()) and (creador = (select auth.uid())
    or (creador is null and (select public.es_admin()))
    or visibilidad = 'grupo'
    or (visibilidad = 'personas' and public.contador_permiso_propio(id) is not null)));
create policy "crear contadores" on public.contadores for insert to authenticated
  with check ((select public.es_miembro()) and creador = (select auth.uid()));
create policy "editar contadores" on public.contadores for update to authenticated
  using ((select public.es_miembro()) and (creador = (select auth.uid()) or (creador is null and (select public.es_admin()))))
  with check ((select public.es_miembro()) and (creador = (select auth.uid()) or (creador is null and (select public.es_admin()))));
create policy "borrar contadores" on public.contadores for delete to authenticated
  using ((select public.es_miembro()) and (creador = (select auth.uid()) or (creador is null and (select public.es_admin()))));

create policy "ver miembros" on public.contador_miembros for select to authenticated
  using (public.contador_ve(contador_id));
create policy "poner miembros" on public.contador_miembros for insert to authenticated
  with check (public.contador_gestiona(contador_id));
create policy "cambiar miembros" on public.contador_miembros for update to authenticated
  using (public.contador_gestiona(contador_id)) with check (public.contador_gestiona(contador_id));
create policy "quitar miembros" on public.contador_miembros for delete to authenticated
  using (public.contador_gestiona(contador_id));

create policy "ver entradas" on public.contador_entradas for select to authenticated
  using (public.contador_ve(contador_id));
create policy "apuntar entradas" on public.contador_entradas for insert to authenticated
  with check (autor = (select auth.uid()) and public.contador_suma(contador_id));
create policy "anotar las propias" on public.contador_entradas for update to authenticated
  using (autor = (select auth.uid()) and public.contador_ve(contador_id))
  with check (autor = (select auth.uid()) and public.contador_ve(contador_id));
create policy "deshacer entradas" on public.contador_entradas for delete to authenticated
  using ((autor = (select auth.uid()) and public.contador_suma(contador_id)) or public.contador_gestiona(contador_id));

revoke all on public.contadores, public.contador_miembros, public.contador_entradas from anon, authenticated;
grant select, delete on public.contadores to authenticated;
grant insert (id, titulo, tipo, sujeto_usuario, sujeto_texto, valor_inicial, desde, hasta, imagen_url, color_fondo,
  color_numero, tipografia, visibilidad, grupo_permiso) on public.contadores to authenticated;
grant update (titulo, sujeto_usuario, sujeto_texto, valor_inicial, desde, hasta, imagen_url, color_fondo,
  color_numero, tipografia, visibilidad, grupo_permiso, archivado) on public.contadores to authenticated;
grant select, insert, update, delete on public.contador_miembros to authenticated;
grant select, delete on public.contador_entradas to authenticated;
grant insert (id, contador_id, tipo, texto, imagen_url) on public.contador_entradas to authenticated;
grant update (texto, imagen_url) on public.contador_entradas to authenticated;
grant all on public.contadores, public.contador_miembros, public.contador_entradas to service_role;

-- Valor cacheado --------------------------------------------------------
create function public.contadores_antes() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.titulo := btrim(new.titulo);
  new.sujeto_texto := nullif(btrim(new.sujeto_texto), '');
  if tg_op = 'INSERT' then
    new.valor := new.valor_inicial;
  elsif new.valor_inicial <> old.valor_inicial then
    new.valor := old.valor + new.valor_inicial - old.valor_inicial;
  end if;
  new.actualizado_en := now();
  return new;
end $$;
create trigger contadores_antes before insert or update on public.contadores
  for each row execute function public.contadores_antes();

create function public.contadores_desplazar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.contador_entradas set valor = valor + new.valor_inicial - old.valor_inicial
  where contador_id = new.id and valor is not null;
  return null;
end $$;
create trigger contadores_desplazar after update of valor_inicial on public.contadores
  for each row when (new.valor_inicial <> old.valor_inicial) execute function public.contadores_desplazar();

create function public.entradas_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.contadores; delta integer := 0;
begin
  new.autor := auth.uid();
  new.texto := nullif(btrim(new.texto), '');
  select * into c from public.contadores where id = new.contador_id for update;
  if not found then raise exception 'No existe el marcador'; end if;
  -- Despues del bloqueo: asi el orden por fecha coincide con el de los valores.
  new.creado_en := clock_timestamp();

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
create trigger entradas_antes before insert on public.contador_entradas
  for each row execute function public.entradas_antes();

create function public.entradas_borrada() returns trigger
language plpgsql security definer set search_path = '' as $$
declare delta integer := 0;
begin
  perform 1 from public.contadores where id = old.contador_id for update;
  if not found then return null; end if; -- se esta borrando el marcador entero

  if old.tipo in ('suma', 'resta') then
    delta := case old.tipo when 'suma' then 1 else -1 end;
    update public.contador_entradas set valor = valor - delta
      where contador_id = old.contador_id and creado_en > old.creado_en and valor is not null;
  elsif old.tipo = 'reinicio' then
    if exists (select 1 from public.contador_entradas where contador_id = old.contador_id
        and tipo = 'reinicio' and creado_en > old.creado_en) then
      raise exception 'Solo se puede deshacer el ultimo reinicio';
    end if;
    update public.contadores set desde = old.racha_desde where id = old.contador_id;
  end if;

  update public.contadores set valor = valor - delta,
    record_segundos = (select max(racha_segundos) from public.contador_entradas where contador_id = old.contador_id),
    ultima_en = (select max(creado_en) from public.contador_entradas where contador_id = old.contador_id)
  where id = old.contador_id;
  return null;
end $$;
create trigger entradas_borrada after delete on public.contador_entradas
  for each row execute function public.entradas_borrada();

-- Al irse alguien, sus marcadores privados se van; los compartidos se quedan.
create function public.usuario_se_va() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.contadores where creador = old.id and visibilidad = 'privado';
  return old;
end $$;
create trigger usuario_se_va before delete on public.usuarios
  for each row execute function public.usuario_se_va();

-- Guardar marcador y miembros de una vez --------------------------------
create function public.guardar_contador(d jsonb, miembros jsonb default '[]') returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid := (d ->> 'id')::uuid;
begin
  if exists (select 1 from public.contadores where id = v_id) then
    update public.contadores set titulo = d ->> 'titulo', sujeto_usuario = (d ->> 'sujeto_usuario')::uuid,
      sujeto_texto = d ->> 'sujeto_texto', valor_inicial = coalesce((d ->> 'valor_inicial')::integer, 0),
      desde = (d ->> 'desde')::timestamptz, hasta = (d ->> 'hasta')::timestamptz, imagen_url = d ->> 'imagen_url',
      color_fondo = d ->> 'color_fondo', color_numero = d ->> 'color_numero', tipografia = d ->> 'tipografia',
      visibilidad = d ->> 'visibilidad', grupo_permiso = d ->> 'grupo_permiso'
    where id = v_id;
    if not found then raise exception 'No puedes editar este marcador'; end if;
  else
    insert into public.contadores (id, titulo, tipo, sujeto_usuario, sujeto_texto, valor_inicial, desde, hasta,
      imagen_url, color_fondo, color_numero, tipografia, visibilidad, grupo_permiso)
    values (v_id, d ->> 'titulo', d ->> 'tipo', (d ->> 'sujeto_usuario')::uuid, d ->> 'sujeto_texto',
      coalesce((d ->> 'valor_inicial')::integer, 0), (d ->> 'desde')::timestamptz, (d ->> 'hasta')::timestamptz,
      d ->> 'imagen_url', d ->> 'color_fondo', d ->> 'color_numero', d ->> 'tipografia',
      d ->> 'visibilidad', d ->> 'grupo_permiso');
  end if;
  delete from public.contador_miembros where contador_id = v_id;
  insert into public.contador_miembros (contador_id, usuario_id, permiso)
    select v_id, (m ->> 'usuario_id')::uuid, m ->> 'permiso' from jsonb_array_elements(miembros) m;
  return v_id;
end $$;

-- Estadisticas, con las semanas (de lunes a domingo) en la hora local de quien mira.
create function public.contador_estadisticas(c uuid, zona text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with e as (
    select autor, tipo, case tipo when 'suma' then 1 else -1 end as d, (creado_en at time zone zona) as t
    from public.contador_entradas where contador_id = c and tipo in ('suma', 'resta')
  ),
  hoy as (select date_trunc('week', now() at time zone zona) as lunes),
  semanas as (
    select s.i, coalesce(sum(e.d), 0) as n from generate_series(11, 0, -1) as s(i) cross join hoy
    left join e on date_trunc('week', e.t) = hoy.lunes - make_interval(weeks => s.i) group by s.i
  ),
  dias as (select t::date as dia, sum(d) as n from e group by 1 having sum(d) > 0 order by 2 desc, 1 desc limit 1),
  quien as (select autor, count(*) as n from e where tipo = 'suma' and autor is not null
    group by autor order by 2 desc, max(t) desc limit 1)
  select jsonb_build_object(
    'semanas', (select jsonb_agg(greatest(n, 0) order by i desc) from semanas),
    'esta_semana', (select n from semanas where i = 0),
    'media', (select round(coalesce((select sum(d) from e), 0)::numeric
      / greatest(1, ceil(extract(epoch from now() - k.creado_en) / 604800)), 1) from public.contadores k where k.id = c),
    'record_dia', (select jsonb_build_object('n', n, 'dia', dia) from dias),
    'quien', (select jsonb_build_object('usuario', autor, 'n', n) from quien))
$$;

-- Actividad del grupo: respeta la visibilidad porque se evalua con la RLS de quien consulta.
create view public.contadores_actividad with (security_invoker = true) as
  select e.id, e.tipo, e.autor, e.creado_en, e.racha_segundos, e.es_record, k.id as contador_id, k.titulo
  from public.contador_entradas e join public.contadores k on k.id = e.contador_id
  where e.tipo in ('suma', 'reinicio')
  union all
  select k.id, 'nuevo', k.creador, k.creado_en, null, false, k.id, k.titulo from public.contadores k;
revoke all on public.contadores_actividad from anon, authenticated;
grant select on public.contadores_actividad to authenticated;

revoke execute on function public.contador_permiso_propio(uuid), public.contador_gestiona(uuid),
  public.contador_ve(uuid), public.contador_suma(uuid), public.guardar_contador(jsonb, jsonb),
  public.contador_estadisticas(uuid, text), public.contadores_antes(), public.contadores_desplazar(),
  public.entradas_antes(), public.entradas_borrada(), public.usuario_se_va() from public, anon, authenticated;
grant execute on function public.contador_permiso_propio(uuid), public.contador_gestiona(uuid),
  public.contador_ve(uuid), public.contador_suma(uuid), public.guardar_contador(jsonb, jsonb),
  public.contador_estadisticas(uuid, text) to authenticated;

alter publication supabase_realtime add table public.contadores, public.contador_miembros, public.contador_entradas;
