-- Orden personal de los contadores: cada persona coloca sus franjas como quiera y solo lo ve ella.
-- Los que no estan en la lista (nuevos o recien compartidos) salen arriba, del mas nuevo al mas antiguo.
create table public.contadores_orden (
  usuario uuid primary key references public.usuarios (id) on delete cascade,
  orden uuid[] not null check (cardinality(orden) <= 2000)
);
alter table public.contadores_orden enable row level security;
create policy "ver lo mio" on public.contadores_orden for select to authenticated using (usuario = (select auth.uid()));
revoke all on public.contadores_orden from anon, authenticated;
grant select on public.contadores_orden to authenticated;
grant all on public.contadores_orden to service_role;

create function public.contadores_ordenar(nuevo uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  insert into public.contadores_orden as o (usuario, orden) values (auth.uid(), nuevo)
    on conflict (usuario) do update set orden = excluded.orden;
end $$;
revoke execute on function public.contadores_ordenar(uuid[]) from public, anon, authenticated;
grant execute on function public.contadores_ordenar(uuid[]) to authenticated;
