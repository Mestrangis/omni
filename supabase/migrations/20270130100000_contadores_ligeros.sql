-- Contadores: que sumar todos a la vez (Nochevieja) no sature. Antes, cada +1 mandaba dos cambios a cada movil y cada uno contestaba con seis
-- peticiones. Ahora sale un aviso sin datos, como mucho dos por segundo, y cada movil lo pide todo de una vez.
create function public.contadores_oye(t text) returns boolean language sql stable security definer set search_path = '' as $$
  select t = 'marcadores' and public.es_miembro() $$;
do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy "avisos de los marcadores" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select public.contadores_oye((select realtime.topic()))))$p$;
  end if;
end $$;

create table public.contadores_avisado (uno boolean primary key default true check (uno), en timestamptz not null default '-infinity');
insert into public.contadores_avisado default values;
alter table public.contadores_avisado enable row level security;
revoke all on public.contadores_avisado from anon, authenticated;
-- Lo que se calla cae siempre dentro de los 800 ms que esperan los moviles antes de preguntar (datos.js). Si otra suma lo esta mandando, vale el suyo.
create function public.contadores_difunde() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.contadores_avisado a where a.uno and a.en <= clock_timestamp() - interval '500 milliseconds' for update skip locked;
  if found then
    update public.contadores_avisado a set en = clock_timestamp() where a.uno;
    if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then execute 'select realtime.send($1, $2, $3, true)' using '{}'::jsonb, 'cambio', 'marcadores'; end if;
  end if;
  return null;
exception when others then raise warning 'marcadores: %', sqlerrm; return null; -- un aviso no estropea nunca una suma
end $$;
create trigger difunde after insert or update or delete on public.contador_entradas for each statement execute function public.contadores_difunde();
create trigger difunde after insert or update or delete on public.contadores for each statement execute function public.contadores_difunde();
create trigger difunde after insert or update or delete on public.contador_miembros for each statement execute function public.contadores_difunde();
create trigger difunde after insert or update or delete on public.contador_participantes for each statement execute function public.contadores_difunde();

-- Todo lo de la lista en una peticion. Sin security definer: cada cual ve lo que le dejan ver las politicas de siempre.
create function public.contadores_todo() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'lista', (select coalesce(jsonb_agg(to_jsonb(c) order by c.creado_en desc), '[]') from public.contadores c),
    'miembros', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from public.contador_miembros m),
    'participantes', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.contador_participantes p),
    'estados', public.competiciones_estado(),
    'orden', (select to_jsonb(o.orden) from public.contadores_orden o where o.usuario = auth.uid()),
    'sigo', (select coalesce(jsonb_agg(jsonb_build_object('contador_id', s.contador_id, 'sigue', s.sigue)), '[]') from public.contador_seguidores s)) $$;

revoke execute on function public.contadores_oye(text), public.contadores_difunde(), public.contadores_todo() from public, anon, authenticated;
grant execute on function public.contadores_oye(text), public.contadores_todo() to authenticated;
notify pgrst, 'reload schema';
