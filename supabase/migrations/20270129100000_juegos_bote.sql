-- Los botes de los juegos: lo que sale va al fondo y no vuelve hasta que haya salido lo demas; "No mola" aparta lo que no gusta.

-- 1. Apartadas -------------------------------------------------------------------------------------------------------------------
alter table public.juegos_entradas add column apartada_en timestamptz;
grant select (apartada_en) on public.juegos_entradas to authenticated;
create table public.juegos_no_molan (
  entrada uuid not null references public.juegos_entradas (id) on delete cascade,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  en timestamptz not null default now(),
  primary key (entrada, usuario)
);
create index on public.juegos_no_molan (usuario);
alter table public.juegos_no_molan enable row level security;
revoke all on public.juegos_no_molan from anon, authenticated;

-- Con dos personas distintas deja de salir; con el admin, directamente. Pulsar otra vez lo quita.
create function public.juegos_no_mola(e uuid) returns text language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas; r text := 'apuntado';
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into x from public.juegos_entradas k where k.id = e and k.bote <> 'bingo' for update;
  if not found then raise exception 'Eso ya no está en el bote.'; end if;
  if x.apartada_en is not null then return 'apartada'; end if;
  if not public.es_admin() then
    delete from public.juegos_no_molan n where n.entrada = e and n.usuario = auth.uid();
    if found then return 'quitado'; end if;
    insert into public.juegos_no_molan values (e, auth.uid());
  end if;
  if public.es_admin() or (select count(*) from public.juegos_no_molan n where n.entrada = e) >= 2 then
    update public.juegos_entradas k set apartada_en = now() where k.id = e;
    r := 'apartada';
  end if;
  return r;
end $$;
-- Lo apartado de un bote. Solo lo ve el admin; al resto le llega null.
create function public.juegos_apartadas(b text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto, 'tono', e.tono, 'extra', e.extra, 'autor', e.autor, 'en', e.apartada_en) order by e.apartada_en desc), '[]')
  from public.juegos_entradas e where e.bote = b and e.apartada_en is not null having public.es_admin() $$;
create function public.juegos_recuperar(e uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.mod_admin();
  delete from public.juegos_no_molan n where n.entrada = e;
  update public.juegos_entradas k set apartada_en = null where k.id = e;
end $$;

-- 2. Al fondo del bote -----------------------------------------------------------------------------------------------------------
-- Antes se sorteaba dando menos papeletas a lo reciente: con pocas cosas en el bote volvian enseguida.
create or replace function public.juegos_sacar_interno(b text, excluir uuid[], tonos text[], categoria text default null) returns public.juegos_entradas
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas;
begin
  select * into x from public.juegos_entradas e
    where e.bote = b and e.apartada_en is null and not (e.id = any (coalesce(excluir, '{}'))) and (b <> 'preguntas' or e.tono = any (tonos))
      and (juegos_sacar_interno.categoria is null or e.extra ->> 'categoria' = juegos_sacar_interno.categoria)
    order by e.ultima_vez nulls first, random() limit 1 for update skip locked;
  if not found then return null; end if;
  update public.juegos_entradas set ultima_vez = clock_timestamp(), veces = veces + 1 where id = x.id;
  return x;
end $$;

create or replace function public.juegos_sacar_impostor(excluir uuid[] default '{}', categoria text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.juegos_entradas;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  x := public.juegos_sacar_interno('impostor', excluir, null, categoria);
  if x.id is null and cardinality(excluir) > 0 then raise exception 'Ya han salido todas las palabras en esta partida. Meted más en Contenido o empezad otra.'; end if;
  if x.id is null then raise exception 'No hay palabras de esa categoría en el bote.'; end if;
  insert into public.juegos_vistos values (auth.uid(), 'impostor') on conflict do nothing;
  return jsonb_build_object('id', x.id, 'palabra', x.texto) || x.extra;
end $$;

-- Que en el bote haya para toda la partida sin repetir.
create function public.juegos_alcanza(j text, o jsonb, k integer) returns void language plpgsql stable security definer set search_path = '' as $$
declare hay integer; n integer := case when j = 'impostor' then (o ->> 'rondas')::integer else k * (o ->> 'porPersona')::integer end;
begin
  select count(*) into hay from public.juegos_entradas e where e.bote = case j when 'sintonia' then 'diales' else j end and e.apartada_en is null
    and (j <> 'impostor' or o ->> 'categoria' is null or e.extra ->> 'categoria' = o ->> 'categoria');
  if hay >= n then return; end if;
  if j = 'impostor' then raise exception 'Hacen falta % palabras distintas y hay %. Poned menos rondas, otra categoría o meted más en Contenido.', n, hay; end if;
  raise exception 'Hacen falta % % y hay %. Poned % o meted más en Contenido.', n, case j when 'sintonia' then 'diales distintos' else 'preguntas distintas' end, hay,
    case j when 'sintonia' then 'menos pistas por persona' else 'menos rondas por persona' end;
end $$;

create or replace function public.juegos_lote(movil text, tengo uuid[] default '{}', usadas uuid[] default '{}', vistas uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare q text := auth.uid() || ':' || left(movil, 40); total integer; faltan integer; quedan uuid[]; nuevas uuid[];
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if movil is null or cardinality(tengo) > 200 or cardinality(usadas) > 500 or cardinality(vistas) > 2000 then raise exception 'Algo ha fallado. Prueba otra vez.'; end if;
  perform pg_advisory_xact_lock(hashtext('juegos_lote'));
  -- "Al fondo del bote": solo las que se le dieron a este movil, asi que repetir la llamada no cuenta dos veces.
  with b as (delete from public.juegos_repartos r where r.movil = q and r.entrada = any (usadas) returning r.entrada)
    update public.juegos_entradas e set ultima_vez = now(), veces = e.veces + 1 from b where e.id = b.entrada;
  select count(*) into total from public.juegos_entradas e where e.bote = 'palabras' and e.apartada_en is null;
  -- Se quedan las que tenia, menos las apartadas y las que entretanto han salido en otro movil.
  select coalesce(array_agg(e.id order by array_position(tengo, e.id)), '{}') into quedan from public.juegos_entradas e where e.bote = 'palabras' and e.apartada_en is null and e.id = any (tengo) and not e.id = any (usadas)
    and not exists (select 1 from public.juegos_repartos r where r.entrada = e.id and r.movil = q and e.ultima_vez > r.en);
  delete from public.juegos_repartos r where r.movil = q and not r.entrada = any (quedan);
  faltan := least(40, greatest(6, total / 3)) - cardinality(quedan);
  select coalesce(array_agg(k.id order by k.o), '{}') into nuevas from (
    select e.id, row_number() over (order by exists (select 1 from public.juegos_repartos r where r.entrada = e.id and r.en > now() - interval '12 hours'), e.ultima_vez nulls first, random()) o
      from public.juegos_entradas e where e.bote = 'palabras' and e.apartada_en is null and not e.id = any (quedan || usadas || vistas)) k where k.o <= faltan;
  insert into public.juegos_repartos (entrada, movil) select a, q from unnest(quedan || nuevas) a on conflict on constraint juegos_repartos_pkey do update set en = now();
  return jsonb_build_object('total', total, 'palabras', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto) order by k.o), '[]') from unnest(quedan || nuevas) with ordinality k(id, o) join public.juegos_entradas e on e.id = k.id));
end $$;

-- 3. Cambios sueltos en las que ya hay: no repetir en una partida, no sacar lo apartado y decir que ha salido ('entrada') al acabar la ronda
do $$ declare c record; def text; begin
  for c in select * from (values
    ('public.juegos_diales(uuid,uuid,integer,uuid[])', $a$    if p.id is null then
      select e.* into p from public.juegos_entradas e where e.bote = 'diales'
        order by e.id = any (mias), (select count(*) from unnest(dadas) k where k = e.id), random() limit 1;
    end if;
$a$, ''),
    ('public.juegos_ronda(uuid)', $a$    if p.id is null then p := public.juegos_sacar_interno(b, '{}', null, cat); end if;
    if p.id is null then raise exception 'No queda nada en el bote. Meted algo en Contenido.'; end if;$a$, $a$    if p.id is null then perform public.juegos_fin(s); return; end if; -- no queda nada sin repetir$a$),
    ('public.juegos_ronda(uuid)', $a$'da', q, 'dial',$a$, $a$'da', q, 'entrada', di -> 'id', 'dial',$a$),
    ('public.juegos_ronda(uuid)', $a$'pregunta', p.texto, $a$, $a$'pregunta', p.texto, 'entrada', p.id, $a$),
    ('public.juegos_ronda(uuid)', $a$jsonb_build_object('palabra', p.texto, $a$, $a$jsonb_build_object('id', p.id, 'palabra', p.texto, $a$),
    ('public.juegos_avanza(uuid)', $a$'palabra', pa -> 'palabra'$a$, $a$'entrada', pa -> 'id', 'palabra', pa -> 'palabra'$a$),
    ('public.juegos_fin(uuid)', $a$'cosas', x.datos -> 'cosas', $a$, $a$'cosas', x.datos -> 'cosas', 'entrada', x.datos -> 'entrada', $a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$    us := public.juegos_mezclar(x.dentro);$a$, $a$    if x.juego in ('sintonia', 'contesta', 'impostor') then perform public.juegos_alcanza(x.juego, o, k); end if;
    us := public.juegos_mezclar(x.dentro);$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$usadas = case when cardinality(usadas) > 300 then '{}' else usadas end$a$, $a$usadas = '{}'$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$where e.id = (o ->> 'lista')::uuid returning$a$, $a$where e.id = (o ->> 'lista')::uuid and e.apartada_en is null returning$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$'imagen', o -> 'imagen'));$a$, $a$'imagen', o -> 'imagen', 'entrada', p.id));$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$    if p.id is null then
      select e.* into p from public.juegos_entradas e where e.bote = 'diales' and not exists (select 1 from jsonb_array_elements(m) z where z ->> 'id' = e.id::text) order by random() limit 1;
    end if;
$a$, ''),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$'pregunta', p.texto, 'cambiado', true$a$, $a$'pregunta', p.texto, 'entrada', p.id, 'cambiado', true$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$false), 'palabra', m -> 'palabra')$a$, $a$false), 'entrada', m -> 'id', 'palabra', m -> 'palabra')$a$),
    ('public.juegos_sala_siguiente(uuid)', $a$usadas = usadas || p.id,$a$, $a$usadas = usadas || p.id, datos = jsonb_build_object('entrada', p.id),$a$),
    ('public.juegos_totales()', $a$from public.juegos_entradas group by bote$a$, $a$from public.juegos_entradas where apartada_en is null group by bote$a$),
    ('public.juegos_totales()', $a$where bote = 'preguntas' group$a$, $a$where bote = 'preguntas' and apartada_en is null group$a$),
    ('public.juegos_totales()', $a$where bote = 'impostor' group$a$, $a$where bote = 'impostor' and apartada_en is null group$a$),
    ('public.juegos_listas()', $a$where bote = 'temas')$a$, $a$where bote = 'temas' and apartada_en is null)$a$)
  ) as x(f, viejo, nuevo) loop
    def := replace(pg_get_functiondef(c.f::regprocedure), E'\r', '');
    if position(c.viejo in def) = 0 then raise exception 'No esta lo que habia que cambiar en %: %', c.f, left(c.viejo, 80); end if;
    execute replace(def, c.viejo, c.nuevo);
  end loop;
end $$;
drop function public.juegos_peso(timestamptz);

-- 4. Permisos --------------------------------------------------------------------------------------------------------------------
revoke execute on function public.juegos_no_mola(uuid), public.juegos_apartadas(text), public.juegos_recuperar(uuid), public.juegos_alcanza(text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.juegos_no_mola(uuid), public.juegos_apartadas(text), public.juegos_recuperar(uuid) to authenticated;
-- 'usadas' lleva el id de la palabra en juego: quien la metio en el bote podia reconocerla.
do $$ begin
  revoke select on public.juegos_salas from authenticated;
  execute (select format('grant select (%s) on public.juegos_salas to authenticated', string_agg(quote_ident(attname), ', ' order by attnum)) from pg_attribute where attrelid = 'public.juegos_salas'::regclass and attnum > 0 and not attisdropped and attname <> 'usadas');
end $$;
notify pgrst, 'reload schema';
