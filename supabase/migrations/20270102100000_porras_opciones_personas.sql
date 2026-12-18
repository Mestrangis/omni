-- Fuera los grupos de personas guardados.
drop table public.gente_grupos;

-- PORRAS: OPCIONES CON CARA ================================================
-- "opciones" sigue siendo la lista de textos (las apuestas guardan su posicion). "opciones_datos" anade, por texto,
-- quien es ({"usuario": id}) o su foto ({"imagen_url": ...}).
alter table public.porras add column opciones_datos jsonb not null default '{}' check (jsonb_typeof(opciones_datos) = 'object');

-- De 12 a 60 opciones, para que quepa todo el grupo y mas.
do $$
declare c text; f regprocedure; antes text; n integer := 0;
begin
  for c in select conname from pg_constraint where conrelid = 'public.porras'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%cardinality(opciones)%' loop
    execute format('alter table public.porras drop constraint %I', c); n := n + 1;
  end loop;
  if n <> 1 then raise exception 'Se esperaba una restriccion de opciones y hay %', n; end if;
  foreach f in array array['public.porras_crear(jsonb, uuid[])'::regprocedure, 'public.porras_editar_datos(uuid, jsonb, boolean)'::regprocedure] loop
    antes := pg_get_functiondef(f);
    if position('not between 2 and 12' in antes) = 0 then raise exception 'Cambio inesperado en %', f; end if;
    execute replace(replace(antes, 'not between 2 and 12', 'not between 2 and 60'), 'Pon entre 2 y 12 opciones', 'Pon entre 2 y 60 opciones');
  end loop;
end $$;
alter table public.porras add constraint porras_opciones_check
  check (case when tipo = 'opcion' then cardinality(opciones) between 2 and 60 else cardinality(opciones) = 0 end);

-- Interna: guarda solo lo que corresponde a una opcion de la porra, con personas que existen y fotos de Cloudinary.
create function public.porras_poner_datos(p uuid, datos jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.porras k set opciones_datos = (
    select coalesce(jsonb_object_agg(e.key, jsonb_strip_nulls(jsonb_build_object('usuario', u.id, 'imagen_url',
      case when u.id is null and e.value ->> 'imagen_url' ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$' then e.value ->> 'imagen_url' end))), '{}')
    from jsonb_each(coalesce(porras_poner_datos.datos, k.opciones_datos)) e left join public.usuarios u on u.id::text = e.value ->> 'usuario'
    where e.key = any (k.opciones))
  where k.id = p
$$;

alter function public.porras_crear(jsonb, uuid[]) rename to porras_crear_datos;
create function public.porras_crear(d jsonb, miembros uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.porras_crear_datos(d, miembros);
begin
  perform public.porras_poner_datos(v_id, d -> 'opciones_datos');
  return v_id;
end $$;

alter function public.porras_editar(uuid, jsonb, boolean) rename to porras_editar_gente;
create function public.porras_editar(p uuid, d jsonb, borrar_apuestas boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb := public.porras_editar_gente(p, d, borrar_apuestas);
begin
  if r ->> 'estado' = 'guardada' then perform public.porras_poner_datos(p, d -> 'opciones_datos'); end if;
  return r;
end $$;

revoke execute on function public.porras_poner_datos(uuid, jsonb), public.porras_crear_datos(jsonb, uuid[]), public.porras_editar_gente(uuid, jsonb, boolean)
  from public, anon, authenticated;
revoke execute on function public.porras_crear(jsonb, uuid[]), public.porras_editar(uuid, jsonb, boolean) from public, anon;
grant execute on function public.porras_crear(jsonb, uuid[]), public.porras_editar(uuid, jsonb, boolean) to authenticated;
