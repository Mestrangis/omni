-- Contadores que cada persona fija en su inicio ("Hoy en el grupo"), en su orden. Se fijan desde el propio contador.
-- Solo ids: lo que cada uno puede ver lo sigue decidiendo la RLS de contadores.
alter table public.usuarios add column inicio_contadores uuid[] not null default '{}'
  check (cardinality(inicio_contadores) <= 12);

grant update (nombre, foto_url, color, barra, inicio_contadores) on public.usuarios to authenticated;
