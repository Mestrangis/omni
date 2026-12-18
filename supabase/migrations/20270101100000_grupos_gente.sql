-- Selecciones de personas con nombre, para reutilizarlas al elegir gente. Cada uno ve las suyas y las compartidas.
create table public.gente_grupos (
  id uuid primary key default gen_random_uuid(),
  creador uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 40),
  miembros uuid[] not null check (cardinality(miembros) between 1 and 100),
  compartido boolean not null default false,
  creado_en timestamptz not null default now()
);
create index on public.gente_grupos (creador);
alter table public.gente_grupos enable row level security;
create policy "ver grupos de gente" on public.gente_grupos for select to authenticated
  using ((creador = (select auth.uid()) or compartido) and (select public.es_miembro()));
create policy "crear mis grupos de gente" on public.gente_grupos for insert to authenticated
  with check (creador = (select auth.uid()) and (select public.es_miembro()));
create policy "cambiar mis grupos de gente" on public.gente_grupos for update to authenticated
  using (creador = (select auth.uid()) and (select public.es_miembro())) with check (creador = (select auth.uid()));
create policy "borrar mis grupos de gente" on public.gente_grupos for delete to authenticated
  using (creador = (select auth.uid()) and (select public.es_miembro()));
revoke all on public.gente_grupos from anon, authenticated;
grant select, delete, insert (nombre, miembros, compartido), update (nombre, miembros, compartido) on public.gente_grupos to authenticated;
grant all on public.gente_grupos to service_role;

-- PORRAS: cambiar tambien quien participa al editarla ("visibilidad" y "miembros" en d; si no vienen, no se toca).
-- A quien ya ha apostado no se le puede dejar fuera. Todo va en la misma transaccion que el resto de la edicion.
alter function public.porras_editar(uuid, jsonb, boolean) rename to porras_editar_datos;
revoke execute on function public.porras_editar_datos(uuid, jsonb, boolean) from public, anon, authenticated;
create function public.porras_editar(p uuid, d jsonb, borrar_apuestas boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := public.porras_editar_datos(p, d, borrar_apuestas);
  v_creador uuid;
  v_gente uuid[];
  v_fuera text;
begin
  if r ->> 'estado' is distinct from 'guardada' or not d ? 'visibilidad' then return r; end if;
  if d ->> 'visibilidad' = 'grupo' then
    delete from public.porra_miembros m where m.porra_id = p;
  elsif d ->> 'visibilidad' = 'personas' then
    select k.creador into v_creador from public.porras k where k.id = p;
    select coalesce(array_agg(u.id), '{}') into v_gente from public.usuarios u
      where u.id::text in (select jsonb_array_elements_text(coalesce(d -> 'miembros', '[]'))) and u.id is distinct from v_creador
        and (u.activo or exists (select 1 from public.porra_miembros m where m.porra_id = p and m.usuario_id = u.id));
    if cardinality(v_gente) = 0 then raise exception 'Elige al menos a otra persona.'; end if;
    select string_agg(u.nombre, ', ' order by u.nombre) into v_fuera from public.porra_apuestas a join public.usuarios u on u.id = a.usuario_id
      where a.porra_id = p and u.activo and u.id is distinct from v_creador and u.id <> all (v_gente);
    if v_fuera is not null then raise exception 'Ya han apostado y no se les puede quitar: %.', v_fuera; end if;
    delete from public.porra_miembros m where m.porra_id = p and m.usuario_id <> all (v_gente);
    insert into public.porra_miembros (porra_id, usuario_id) select p, x from unnest(v_gente) x on conflict do nothing;
  else raise exception 'Elige quién participa.'; end if;
  update public.porras k set visibilidad = d ->> 'visibilidad' where k.id = p;
  return r;
end $$;
revoke execute on function public.porras_editar(uuid, jsonb, boolean) from public, anon;
grant execute on function public.porras_editar(uuid, jsonb, boolean) to authenticated;
