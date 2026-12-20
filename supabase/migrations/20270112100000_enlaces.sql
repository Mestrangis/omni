-- Accesos directos a otras webs en el lanzador del inicio. Los crea el admin, para todos o para quien elija.
-- El id solo lleva letras: es tambien la clave con la que cada persona ordena y cuenta sus herramientas.
create table public.enlaces (
  id text primary key default 'x' || translate(left(replace(gen_random_uuid()::text, '-', ''), 12), '0123456789', 'ghijklmnop') check (id ~ '^[a-z]{1,30}$'),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 20),
  url text not null check (url ~ '^https://[^\s/?#@]+\.[^\s/?#@]+([/?#]\S*)?$' and char_length(url) <= 500),
  color text not null default '#1E1F22' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icono_url text check (icono_url ~ '^https://\S+$' and char_length(icono_url) <= 500),
  para_todos boolean not null default true,
  orden integer not null default 0,
  creado_en timestamptz not null default now()
);
create table public.enlaces_personas (
  enlace_id text not null references public.enlaces (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  primary key (enlace_id, usuario_id)
);
create index enlaces_personas_usuario on public.enlaces_personas (usuario_id);
-- Solo con funciones: quien no tiene un acceso no puede ni saber que existe.
alter table public.enlaces enable row level security;
alter table public.enlaces_personas enable row level security;
revoke all on public.enlaces, public.enlaces_personas from anon, authenticated;
grant all on public.enlaces, public.enlaces_personas to service_role;

-- Los que ve quien pregunta, tambien si es admin.
create function public.enlaces_mios() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.nombre, 'url', e.url, 'color', e.color, 'icono_url', e.icono_url) order by e.orden, e.creado_en, e.id), '[]')
  from public.enlaces e where public.es_miembro()
    and (e.para_todos or exists (select 1 from public.enlaces_personas p where p.enlace_id = e.id and p.usuario_id = auth.uid()))
$$;
create function public.enlaces_todos() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('personas',
    (select coalesce(jsonb_agg(p.usuario_id order by p.usuario_id), '[]') from public.enlaces_personas p where p.enlace_id = e.id)) order by e.orden, e.creado_en, e.id), '[]') from public.enlaces e);
end $$;
-- d: { id (si ya existe), nombre, url, color, icono_url, para_todos, personas }
create function public.enlace_guardar(d jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare e text := d ->> 'id'; todos boolean := coalesce((d ->> 'para_todos')::boolean, true);
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if e is null then
    if (select count(*) from public.enlaces) >= 20 then raise exception 'Ya hay 20 accesos. Borra alguno antes.' using errcode = 'P0001'; end if;
    insert into public.enlaces (nombre, url, color, icono_url, para_todos, orden)
      values (btrim(d ->> 'nombre'), btrim(d ->> 'url'), d ->> 'color', d ->> 'icono_url', todos, (select coalesce(max(orden), 0) + 1 from public.enlaces)) returning id into e;
  else
    update public.enlaces set nombre = btrim(d ->> 'nombre'), url = btrim(d ->> 'url'), color = d ->> 'color', icono_url = d ->> 'icono_url', para_todos = todos where id = e;
    if not found then raise exception 'Ese acceso ya no existe.' using errcode = 'P0001'; end if;
  end if;
  delete from public.enlaces_personas where enlace_id = e;
  if not todos then
    insert into public.enlaces_personas (enlace_id, usuario_id)
      select e, u.id from public.usuarios u where u.id::text in (select jsonb_array_elements_text(coalesce(d -> 'personas', '[]')));
  end if;
  return e;
end $$;
create function public.enlace_borrar(e text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  delete from public.enlaces where id = e;
end $$;
create function public.enlaces_ordenar(ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  update public.enlaces e set orden = x.n from unnest(ids) with ordinality x(id, n) where x.id = e.id;
end $$;
revoke execute on function public.enlaces_mios(), public.enlaces_todos(), public.enlace_guardar(jsonb), public.enlace_borrar(text), public.enlaces_ordenar(text[]) from public, anon, authenticated;
grant execute on function public.enlaces_mios(), public.enlaces_todos(), public.enlace_guardar(jsonb), public.enlace_borrar(text), public.enlaces_ordenar(text[]) to authenticated;
