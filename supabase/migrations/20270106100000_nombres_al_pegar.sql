-- Reconocer famosos (Amazon Rekognition) en lo que se pega: preparado y apagado hasta que el admin ponga las claves.
alter table public.secretos
  add column aws_id text,
  add column aws_secreta text,
  add column aws_region text not null default 'eu-west-1' check (aws_region ~ '^[a-z]{2}(-[a-z]+)+-[0-9]$'),
  add column famosos_activo boolean not null default false,
  add column famosos_confianza integer not null default 95 check (famosos_confianza between 80 and 100),
  add column famosos_dia integer not null default 100 check (famosos_dia between 1 and 10000),
  add constraint famosos_con_claves check (not famosos_activo or (aws_id is not null and aws_secreta is not null));

-- El turno se cuenta aparte para cada servicio. 0: ya; los segundos que faltan; -1: se ha acabado lo de hoy.
alter table public.ia_llamadas add column tipo text not null default 'gemini' check (tipo in ('gemini', 'famosos'));
drop function public.ia_turno();
create function public.ia_turno(t text default 'gemini') returns integer
language plpgsql security definer set search_path = '' as $$
declare s record; n integer; primera timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('ia_turno'));
  select case t when 'famosos' then 60 else gemini_minuto end m, case t when 'famosos' then famosos_dia else gemini_dia end d into s from public.secretos;
  delete from public.ia_llamadas where en < now() - interval '24 hours';
  select count(*) into n from public.ia_llamadas where tipo = t;
  if n >= s.d then return -1; end if;
  select count(*), min(en) into n, primera from public.ia_llamadas where tipo = t and en > clock_timestamp() - interval '60 seconds';
  if n >= s.m then return greatest(1, ceil(extract(epoch from primera + interval '60 seconds' - clock_timestamp()))::integer); end if;
  insert into public.ia_llamadas (tipo) values (t);
  return 0;
end $$;
revoke execute on function public.ia_turno(text) from public, anon, authenticated;
grant execute on function public.ia_turno(text) to service_role;

-- Que hay encendido, sin decir nada de las claves.
create function public.ia_opciones() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('gemini', gemini_clave is not null, 'famosos', famosos_activo) from public.secretos where public.es_miembro()
$$;
revoke execute on function public.ia_opciones() from public, anon;
grant execute on function public.ia_opciones() to authenticated;
