-- Copias de seguridad: lo que se copia, la nota de cada una y el aviso si faltan. Las pide un repositorio privado por la funcion "copia".

create table public.copias_hechas (
  id bigint generated always as identity primary key,
  en timestamptz not null default now(),
  ok boolean not null,
  archivo text,
  bytes bigint,
  filas integer,
  detalle text
);
alter table public.copias_hechas enable row level security;
revoke all on public.copias_hechas from anon, authenticated;

-- Todo lo de public y las cuentas (auth), en una sola foto: "stable" hace que todas las tablas se lean en el mismo instante.
-- Los datos van como texto para que nadie redondee un numero, y con una suma por tabla para comprobar la restauracion.
create function public.copia_datos() returns jsonb
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
declare t record; cols jsonb; gen text[]; n integer; s text; d text; tablas jsonb := '[]'; sec jsonb;
begin
  for t in select c.oid, ns.nspname::text e, c.relname::text r from pg_catalog.pg_class c join pg_catalog.pg_namespace ns on ns.oid = c.relnamespace
    where c.relkind = 'r' and (ns.nspname = 'public' or (ns.nspname = 'auth' and c.relname <> 'schema_migrations')
      or (ns.nspname = 'supabase_migrations' and c.relname = 'schema_migrations')) order by 2, 3 loop
    select coalesce(jsonb_agg(jsonb_build_array(a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod)) order by a.attnum) filter (where a.attgenerated = ''), '[]'),
        coalesce(array_agg(a.attname::text) filter (where a.attgenerated <> ''), '{}')
      into cols, gen from pg_catalog.pg_attribute a where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped;
    execute format('select count(*)::int, md5(coalesce(string_agg(md5(f::text), '''' order by md5(f::text) collate "C"), '''')), coalesce(jsonb_agg(f), ''[]'')::text
      from (select to_jsonb(x) - $1 f from %I.%I x) y', t.e, t.r) into n, s, d using gen;
    tablas := tablas || jsonb_build_object('esquema', t.e, 'tabla', t.r, 'columnas', cols, 'filas', n, 'suma', s, 'datos', d);
  end loop;
  select coalesce(jsonb_object_agg(q.sequencename, q.last_value) filter (where q.last_value is not null), '{}') into sec from pg_catalog.pg_sequences q where q.schemaname = 'public';
  return jsonb_build_object('formato', 1, 'hecha', now(), 'secuencias', sec, 'tablas', tablas);
end $$;

create function public.copia_avisar(titulo text, texto text) returns void
language sql security definer set search_path = '' as $$
  select public.avisar(array(select u.id from public.usuarios u where u.es_admin and u.activo), 'admin-aviso', titulo, texto, '#/admin', gen_random_uuid())
$$;

create function public.copia_anotar(ok boolean, archivo text, bytes bigint, filas integer, detalle text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.copias_hechas (ok, archivo, bytes, filas, detalle) values (ok, left(archivo, 100), bytes, filas, left(detalle, 300));
  delete from public.copias_hechas c where c.en < now() - interval '400 days';
  if not ok then perform public.copia_avisar('Ha fallado la copia de seguridad', 'La copia de hoy no se ha guardado bien. Las anteriores siguen a salvo.'); end if;
end $$;

-- Por si ni siquiera se intenta (GitHub parado, tarea apagada): sin una buena en 36 horas, un aviso al dia.
create function public.copias_vigilar() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.copias_hechas c where c.ok and c.en > now() - interval '36 hours')
    and public.aviso_una_vez('copia:' || (now() at time zone 'Europe/Madrid')::date) then
    perform public.copia_avisar('Faltan copias de seguridad', 'Hace más de un día que no se guarda ninguna copia de la base de datos.');
  end if;
end $$;

revoke execute on function public.copia_datos(), public.copia_avisar(text, text), public.copia_anotar(boolean, text, bigint, integer, text), public.copias_vigilar() from public, anon, authenticated;
grant execute on function public.copia_datos(), public.copia_anotar(boolean, text, bigint, integer, text) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('copias-vigilar', '40 * * * *', 'select public.copias_vigilar()'); end if;
end $$;
