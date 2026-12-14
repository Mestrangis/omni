-- Base de la app: usuarios, ajustes del grupo y control de intentos de acceso.
create extension if not exists pgcrypto with schema extensions;

create table public.usuarios (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 2 and 24),
  nombre_norm text not null unique,
  foto_url text check (foto_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  es_admin boolean not null default false,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  ultima_vez timestamptz
);

-- Minusculas, sin acentos y sin espacios sobrantes: "Alex" y "alex " son la misma persona.
create function public.normalizar_nombre(t text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(
    translate(lower(btrim(t)), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
    '\s+', ' ', 'g')
$$;

create function public.usuarios_normalizar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.nombre := regexp_replace(btrim(new.nombre), '\s+', ' ', 'g');
  new.nombre_norm := public.normalizar_nombre(new.nombre);
  return new;
end $$;
create trigger usuarios_normalizar before insert or update of nombre on public.usuarios
  for each row execute function public.usuarios_normalizar();

create table public.ajustes (
  id integer primary key default 1 check (id = 1),
  clave_grupo text not null check (char_length(btrim(clave_grupo)) >= 6),
  registros_abiertos boolean not null default true,
  imagenes_nube text check (imagenes_nube ~ '^[A-Za-z0-9_-]+$'),
  imagenes_preset text check (imagenes_preset ~ '^[A-Za-z0-9_-]+$')
);
-- La primera clave es aleatoria; el admin la cambia desde la app.
insert into public.ajustes (clave_grupo)
values (upper(encode(extensions.gen_random_bytes(5), 'hex')));

-- Solo los lee el servidor: ninguna politica RLS los abre.
create table public.secretos (
  id integer primary key default 1 check (id = 1),
  pimienta text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
insert into public.secretos default values;

create table public.acceso_intentos (
  clave text primary key,
  fallos integer not null default 0,
  bloqueos integer not null default 0,
  desde timestamptz not null default now(),
  bloqueado_hasta timestamptz
);

-- Apunta el intento ANTES de comprobar el codigo, para que no sirva lanzar muchos a la vez.
-- Devuelve los segundos que faltan para poder probar (0 = adelante).
create function public.apuntar_intento(p_clave text, p_max integer, p_minutos integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare r public.acceso_intentos;
begin
  insert into public.acceso_intentos (clave) values (p_clave) on conflict do nothing;
  select * into r from public.acceso_intentos where clave = p_clave for update;
  if r.bloqueado_hasta > now() then
    return ceil(extract(epoch from r.bloqueado_hasta - now()));
  end if;
  if r.desde < now() - interval '24 hours' then
    r.fallos := 0; r.bloqueos := 0; r.desde := now();
  end if;
  r.fallos := r.fallos + 1;
  if r.fallos >= p_max then
    r.fallos := 0;
    r.bloqueos := r.bloqueos + 1;
    -- Cada bloqueo dura el doble que el anterior, con un tope de un dia.
    r.bloqueado_hasta := now() + least(interval '24 hours',
      make_interval(mins => p_minutos) * power(2, least(r.bloqueos - 1, 10)));
    r.desde := r.bloqueado_hasta;
  end if;
  update public.acceso_intentos set fallos = r.fallos, bloqueos = r.bloqueos,
    desde = r.desde, bloqueado_hasta = r.bloqueado_hasta where clave = p_clave;
  return 0;
end $$;

create function public.olvidar_intentos(p_clave text) returns void
language sql security definer set search_path = '' as $$
  delete from public.acceso_intentos where clave = p_clave
$$;

-- Crea el perfil; el primero que se registra es el admin.
create function public.crear_perfil(p_id uuid, p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(73110);
  insert into public.usuarios (id, nombre, es_admin, ultima_vez)
  values (p_id, p_nombre, not exists (select 1 from public.usuarios), now());
end $$;

create function public.es_miembro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios where id = (select auth.uid()) and activo)
$$;
create function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios where id = (select auth.uid()) and activo and es_admin)
$$;

-- Lo que la app necesita saber sin ver la clave del grupo.
create function public.ajustes_app() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('imagenes_nube', imagenes_nube, 'imagenes_preset', imagenes_preset)
  from public.ajustes where public.es_miembro()
$$;

create function public.latido() returns void
language sql security definer set search_path = '' as $$
  update public.usuarios set ultima_vez = now() where id = auth.uid() and activo
$$;

alter table public.usuarios enable row level security;
alter table public.ajustes enable row level security;
alter table public.secretos enable row level security;
alter table public.acceso_intentos enable row level security;

create policy "el grupo se ve" on public.usuarios for select to authenticated
  using ((select public.es_miembro()));
create policy "cada uno edita su perfil" on public.usuarios for update to authenticated
  using (id = (select auth.uid()) and activo) with check (id = (select auth.uid()) and activo);
create policy "el admin ve los ajustes" on public.ajustes for select to authenticated
  using ((select public.es_admin()));
create policy "el admin cambia los ajustes" on public.ajustes for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

revoke all on public.usuarios, public.ajustes, public.secretos, public.acceso_intentos from anon, authenticated;
grant select on public.usuarios to authenticated;
grant update (nombre, foto_url) on public.usuarios to authenticated;
grant select on public.ajustes to authenticated;
grant update (clave_grupo, registros_abiertos, imagenes_nube, imagenes_preset) on public.ajustes to authenticated;
grant all on public.usuarios, public.ajustes, public.secretos, public.acceso_intentos to service_role;

revoke execute on function public.apuntar_intento(text, integer, integer), public.olvidar_intentos(text),
  public.crear_perfil(uuid, text), public.es_miembro(), public.es_admin(), public.ajustes_app(),
  public.latido(), public.usuarios_normalizar() from public, anon, authenticated;
grant execute on function public.apuntar_intento(text, integer, integer), public.olvidar_intentos(text),
  public.crear_perfil(uuid, text) to service_role;
grant execute on function public.es_miembro(), public.es_admin(), public.ajustes_app(), public.latido()
  to authenticated;

alter publication supabase_realtime add table public.usuarios;
