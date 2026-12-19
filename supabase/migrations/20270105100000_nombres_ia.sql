-- Nombres sugeridos con IA (funcion "nombres"). La clave vive en secretos, que solo lee el servidor.
alter table public.secretos
  add column gemini_clave text,
  add column gemini_modelo text not null default 'gemini-3.5-flash-lite' check (gemini_modelo ~ '^[a-z0-9.-]{3,60}$'),
  add column gemini_minuto integer not null default 8 check (gemini_minuto between 1 and 1000),
  add column gemini_dia integer not null default 200 check (gemini_dia between 1 and 100000);

-- Una fila por peticion a la IA, para no pasar de los limites.
create table public.ia_llamadas (en timestamptz not null default clock_timestamp());
create index on public.ia_llamadas (en);
alter table public.ia_llamadas enable row level security;
revoke all on public.ia_llamadas from public, anon, authenticated;
grant all on public.ia_llamadas to service_role;

-- Pide turno: 0 si se puede llamar ya, los segundos que faltan o -1 si se ha acabado lo de hoy.
create function public.ia_turno() returns integer
language plpgsql security definer set search_path = '' as $$
declare s record; n integer; primera timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('ia_turno'));
  select gemini_minuto m, gemini_dia d into s from public.secretos;
  delete from public.ia_llamadas where en < now() - interval '24 hours';
  select count(*) into n from public.ia_llamadas;
  if n >= s.d then return -1; end if;
  select count(*), min(en) into n, primera from public.ia_llamadas where en > clock_timestamp() - interval '60 seconds';
  if n >= s.m then return greatest(1, ceil(extract(epoch from primera + interval '60 seconds' - clock_timestamp()))::integer); end if;
  insert into public.ia_llamadas default values;
  return 0;
end $$;
revoke execute on function public.ia_turno() from public, anon, authenticated;
grant execute on function public.ia_turno() to service_role;

-- Si hay clave puesta (solo si o no), para ensenar el boton.
create function public.ia_lista() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and coalesce((select gemini_clave is not null from public.secretos), false)
$$;
revoke execute on function public.ia_lista() from public, anon;
grant execute on function public.ia_lista() to authenticated;
