-- ENCUESTAS -----------------------------------------------------------------
-- Ninguna tabla se lee desde fuera: todo sale de encuesta_json(), que decide que puede ver cada cual. Ahi (y solo ahi) se
-- tapan los resultados y se quitan los nombres de las anonimas. Tambien los avisos en directo salen de esa funcion.
set check_function_bodies = off;

create table public.encuestas (
  id uuid primary key default gen_random_uuid(),
  creador uuid references public.usuarios (id) on delete set null,
  pregunta text not null check (pregunta = btrim(pregunta) and char_length(pregunta) between 1 and 160),
  varias boolean not null default false,
  anonima boolean not null default false,
  ver text not null default 'siempre' check (ver in ('siempre', 'votar', 'cerrar')), -- cuando se ven los resultados
  anaden boolean not null default false,
  visibilidad text not null default 'grupo' check (visibilidad in ('grupo', 'personas')),
  cierra_en timestamptz, cerrada_en timestamptz,
  desempate jsonb, -- { entre: [opciones], gana: opcion, en }
  editada boolean not null default false,
  creado_en timestamptz not null default now(),
  v integer not null default 1,     -- sube con cada cambio
  canal integer not null default 1  -- cambia al quitar a alguien: el canal de antes deja de contar nada
);
create index on public.encuestas (creador);
create table public.encuestas_opciones (
  id uuid primary key default gen_random_uuid(),
  encuesta_id uuid not null references public.encuestas (id) on delete cascade,
  orden integer not null,
  texto text not null check (texto = btrim(texto) and char_length(texto) between 1 and 80),
  normal text not null, -- para no repetir
  usuario_id uuid references public.usuarios (id) on delete set null, -- si la opcion es una persona
  foto_url text check (foto_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  color smallint not null default 0 check (color between 0 and 9),
  -- Quien la escribio. En las anonimas, null si no fue quien creo la encuesta: al anadirla se vota, y se sabria que voto.
  autor uuid references public.usuarios (id) on delete set null,
  editada boolean not null default false,
  creado_en timestamptz not null default now(),
  unique (encuesta_id, normal)
);
create index on public.encuestas_opciones (usuario_id);
create index on public.encuestas_opciones (autor);
create table public.encuestas_votos (
  encuesta_id uuid not null references public.encuestas (id) on delete cascade,
  opcion_id uuid not null references public.encuestas_opciones (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  en timestamptz, -- orden del monton; en las anonimas no se guarda
  primary key (opcion_id, usuario_id)
);
create index on public.encuestas_votos (encuesta_id, usuario_id);
create index on public.encuestas_votos (usuario_id);
create table public.encuestas_miembros (
  encuesta_id uuid not null references public.encuestas (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  primary key (encuesta_id, usuario_id)
);
create index on public.encuestas_miembros (usuario_id);
-- Cuando se aviso en directo por ultima vez: muchos votos seguidos salen en pocos avisos.
create table public.encuestas_avisadas (
  encuesta_id uuid primary key references public.encuestas (id) on delete cascade,
  v integer not null, en timestamptz not null, lista timestamptz not null
);
do $$ declare t text; begin
  foreach t in array array['encuestas', 'encuestas_opciones', 'encuestas_votos', 'encuestas_miembros', 'encuestas_avisadas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- 1. Quien la ve y que ve ----------------------------------------------------------------------------------------------
create function public.encuesta_gente(e uuid) returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(u.id), '{}') from public.usuarios u, public.encuestas k
  where k.id = e and u.activo and (k.visibilidad = 'grupo' or u.id = k.creador
    or exists (select 1 from public.encuestas_miembros m where m.encuesta_id = e and m.usuario_id = u.id))
$$;
create function public.encuesta_ve(e uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and exists (select 1 from public.encuestas k where k.id = e and (k.visibilidad = 'grupo' or k.creador = auth.uid()
    or exists (select 1 from public.encuestas_miembros m where m.encuesta_id = e and m.usuario_id = auth.uid())))
$$;
create function public.encuesta_cerrada(k public.encuestas) returns boolean language sql stable set search_path = '' as $$
  select k.cerrada_en is not null or coalesce(k.cierra_en <= now(), false)
$$;

-- Una encuesta tal y como la ve "u". Sin "u", lo que puede ver cualquiera de los que la ven: es lo que va en los avisos.
--   n: cuantos han votado. total: cuantos pueden. mias: mis opciones. ve: si llegan los resultados; si no, falta: por que
--   ('votar', 'cerrar' o 'tres': una anonima con menos de tres votos). Con ve, cada opcion lleva n y, con nombre, q (quienes).
create function public.encuesta_json(e uuid, u uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  k public.encuestas; gente uuid[]; votan uuid[]; mias uuid[]; n integer; cerrada boolean; ve boolean; falta text;
begin
  select * into k from public.encuestas x where x.id = e;
  if not found then return null; end if;
  cerrada := public.encuesta_cerrada(k);
  gente := public.encuesta_gente(e);
  votan := array(select distinct x.usuario_id from public.encuestas_votos x where x.encuesta_id = e);
  n := cardinality(votan);
  if u is not null then mias := array(select x.opcion_id from public.encuestas_votos x where x.encuesta_id = e and x.usuario_id = u); end if;
  falta := case when cerrada or k.ver = 'siempre' or (k.ver = 'votar' and cardinality(mias) > 0) then case when k.anonima and n < 3 then 'tres' end else k.ver end;
  ve := falta is null;
  return jsonb_build_object('id', k.id, 'v', k.v, 'canal', k.canal, 'pregunta', k.pregunta, 'creador', k.creador, 'varias', k.varias, 'anonima', k.anonima, 'ver', k.ver,
    'anaden', k.anaden, 'visibilidad', k.visibilidad, 'cierra_en', k.cierra_en, 'cerrada', cerrada, 'cerrada_en', case when cerrada then coalesce(k.cerrada_en, k.cierra_en) end,
    'creado_en', k.creado_en, 'editada', k.editada, 'n', n, 'total', (select count(distinct x) from unnest(gente || votan) x), 've', ve, 'falta', falta,
    'opciones', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', o.id, 't', o.texto, 'u', o.usuario_id, 'f', o.foto_url, 'c', o.color, 'ed', nullif(o.editada, false),
        'n', case when ve then (select count(*) from public.encuestas_votos x where x.opcion_id = o.id) end,
        'q', case when ve and not k.anonima then (select coalesce(jsonb_agg(x.usuario_id order by x.en, x.usuario_id), '[]') from public.encuestas_votos x where x.opcion_id = o.id) end)) order by o.orden, o.id), '[]')
      from public.encuestas_opciones o where o.encuesta_id = e))
    || case when k.visibilidad = 'personas' then jsonb_build_object('miembros', (select coalesce(jsonb_agg(m.usuario_id), '[]') from public.encuestas_miembros m where m.encuesta_id = e)) else '{}' end
    || case when ve and not k.anonima then jsonb_build_object('faltan', to_jsonb(array(select g from unnest(gente) g where g <> all (votan)))) else '{}' end
    || case when ve and k.desempate is not null then jsonb_build_object('desempate', k.desempate) else '{}' end
    || case when u is not null then jsonb_build_object('mias', to_jsonb(mias)) else '{}' end;
end $$;

-- 2. En directo: canal privado encuesta:<id>:<canal>, con lo que puede ver cualquiera. "encuestas" solo dice que algo ha cambiado.
create function public.encuestas_oye(t text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and (t = 'encuestas' or exists (select 1 from public.encuestas k where 'encuesta:' || k.id || ':' || k.canal = t and public.encuesta_ve(k.id)))
$$;
do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy "avisos de las encuestas" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select public.encuestas_oye((select realtime.topic()))))$p$;
  end if;
end $$;
create function public.encuestas_emite(tema text, d jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then execute 'select realtime.send($1, $2, $3, true)' using d, 'cambio', tema; end if;
end $$;
-- Como mucho un aviso cada 700 ms por encuesta (y cada 3 s a las listas). Devuelve si ha quedado algo por avisar.
create function public.encuesta_difunde(e uuid, fuerza boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare k public.encuestas; a public.encuestas_avisadas; t timestamptz := clock_timestamp(); lista boolean;
begin
  select * into k from public.encuestas x where x.id = e for update;
  if not found then return false; end if;
  select * into a from public.encuestas_avisadas x where x.encuesta_id = e;
  if not fuerza and a.v >= k.v then return false; end if;
  if not fuerza and a.en > t - interval '700 milliseconds' then return true; end if;
  lista := fuerza or a.lista is null or a.lista < t - interval '3 seconds';
  perform public.encuestas_emite('encuesta:' || e || ':' || k.canal, public.encuesta_json(e));
  if lista then perform public.encuestas_emite('encuestas', '{}'); end if;
  insert into public.encuestas_avisadas as x values (e, k.v, t, case when lista then t else coalesce(a.lista, t) end)
    on conflict (encuesta_id) do update set v = excluded.v, en = excluded.en, lista = excluded.lista;
  return false;
end $$;
create function public.encuesta_avisar(e uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.encuesta_ve(e) then return false; end if;
  return public.encuesta_difunde(e);
end $$;

-- 3. Leer -----------------------------------------------------------------------------------------------------------------
create function public.encuesta_ver(e uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when public.encuesta_ve(e) then public.encuesta_json(e, auth.uid()) end
$$;
-- Todas las abiertas y las ultimas cerradas.
create function public.encuestas_lista(cuantas integer default 30) returns jsonb language sql stable security definer set search_path = '' as $$
  with mias as (select k, public.encuesta_cerrada(k) c, row_number() over (partition by public.encuesta_cerrada(k) order by coalesce(k.cerrada_en, k.cierra_en, k.creado_en) desc, k.id) n
    from public.encuestas k where public.encuesta_ve(k.id))
  select jsonb_build_object('t', floor(extract(epoch from clock_timestamp()) * 1000), 'mas', exists (select 1 from mias where c and n > cuantas),
    'encuestas', (select coalesce(jsonb_agg(public.encuesta_json((k).id, auth.uid()) order by (k).creado_en desc), '[]') from mias where not c or n <= least(cuantas, 500)))
$$;

-- 4. Crear, editar y cerrar -------------------------------------------------------------------------------------------------
create function public.encuesta_mia(e uuid) returns public.encuestas language plpgsql security definer set search_path = '' as $$
declare k public.encuestas;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into k from public.encuestas x where x.id = e for update;
  if not found then raise exception 'Esta encuesta ya no existe.'; end if;
  if k.creador is distinct from auth.uid() then raise exception 'Solo puede hacerlo quien la creó.'; end if;
  return k;
end $$;
-- La persona de una opcion manda sobre el texto: se guarda su nombre, por si algun dia deja de estar.
create function public.encuesta_opcion_poner(e uuid, o jsonb, puesto integer, de uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare p uuid := nullif(o ->> 'u', '')::uuid; t text := regexp_replace(btrim(coalesce(o ->> 't', '')), '\s+', ' ', 'g'); nueva uuid;
begin
  if p is not null then
    select u.nombre into t from public.usuarios u where u.id = p and u.activo;
    if t is null then raise exception 'Esa persona ya no está en el grupo.'; end if;
  end if;
  if char_length(t) not between 1 and 80 then raise exception 'Cada opción tiene que tener entre 1 y 80 letras.'; end if;
  insert into public.encuestas_opciones (encuesta_id, orden, texto, normal, usuario_id, foto_url, color, autor)
    values (e, puesto, t, public.normalizar_nombre(t), p, case when p is null then nullif(o ->> 'f', '') end, coalesce((o ->> 'c')::integer, puesto - 1) % 10, de) returning id into nueva;
  return nueva;
exception when unique_violation then raise exception 'La opción «%» está repetida.', t;
end $$;
create function public.encuesta_repasa(e uuid) returns void language plpgsql stable security definer set search_path = '' as $$
declare n integer := (select count(*) from public.encuestas_opciones o where o.encuesta_id = e);
begin
  if n < 2 then raise exception 'Pon al menos dos opciones.'; end if;
  if n > 20 then raise exception 'Caben 20 opciones como mucho.'; end if;
  if (select k.visibilidad = 'personas' and cardinality(public.encuesta_gente(e)) < 2 from public.encuestas k where k.id = e) then raise exception 'Elige al menos a otra persona.'; end if;
  if (select k.anonima from public.encuestas k where k.id = e) and cardinality(public.encuesta_gente(e)) < 3 then raise exception 'Una anónima necesita al menos tres personas.'; end if;
end $$;
create function public.encuesta_cierre(f text) returns timestamptz language plpgsql stable set search_path = '' as $$
declare t timestamptz := nullif(f, '')::timestamptz;
begin
  if t <= now() then raise exception 'La hora de cierre ya ha pasado.'; end if;
  if t > now() + interval '2 years' then raise exception 'Puede estar abierta dos años como mucho.'; end if;
  return t;
end $$;

-- d: { id, pregunta, opciones: [{ t, u, f, c }], varias, anonima, ver, anaden, visibilidad, cierra_en }. El id lo pone el
-- movil: si se repite el envio no se crea dos veces.
create function public.encuesta_crear(d jsonb, miembros uuid[] default '{}') returns uuid language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare e uuid := coalesce((d ->> 'id')::uuid, gen_random_uuid()); p text := regexp_replace(btrim(coalesce(d ->> 'pregunta', '')), '\s+', ' ', 'g'); o record; de uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select k.creador into de from public.encuestas k where k.id = e;
  if found then
    if de is distinct from auth.uid() then raise exception 'No se ha podido crear. Prueba otra vez.'; end if;
    return e;
  end if;
  if char_length(p) not between 1 and 160 then raise exception 'Escribe la pregunta, de 160 letras como mucho.'; end if;
  if jsonb_typeof(d -> 'opciones') is distinct from 'array' or jsonb_array_length(d -> 'opciones') > 20 then raise exception 'Pon de 2 a 20 opciones.'; end if;
  insert into public.encuestas (id, creador, pregunta, varias, anonima, ver, anaden, visibilidad, cierra_en)
    values (e, auth.uid(), p, coalesce((d ->> 'varias')::boolean, false), coalesce((d ->> 'anonima')::boolean, false), coalesce(d ->> 'ver', 'siempre'),
      coalesce((d ->> 'anaden')::boolean, false), coalesce(d ->> 'visibilidad', 'grupo'), public.encuesta_cierre(d ->> 'cierra_en'));
  if d ->> 'visibilidad' = 'personas' then
    insert into public.encuestas_miembros select e, u.id from public.usuarios u where u.id = any (miembros) and u.activo and u.id <> auth.uid();
  end if;
  for o in select x, n from jsonb_array_elements(d -> 'opciones') with ordinality y(x, n) loop perform public.encuesta_opcion_poner(e, o.x, o.n::integer, auth.uid()); end loop;
  perform public.encuesta_repasa(e);
  perform public.avisar(public.encuesta_gente(e), 'encuestas-nueva', p, public.cuentas_nombre(auth.uid()) || case when (d ->> 'anonima')::boolean then ' pregunta. Es anónima: pega tu pegatina.' else ' pregunta. Pega tu cara.' end, '#/encuestas/' || e, e);
  perform public.encuestas_emite('encuestas', '{}');
  return e;
end $$;

-- opciones: las que ya habia llevan su id; las que faltan se quitan. Si alguna de las que se quitan tiene votos, devuelve
-- { estado: 'votos', votos } sin tocar nada, hasta que llegue con "seguro".
create function public.encuesta_editar(e uuid, d jsonb, miembros uuid[] default '{}', seguro boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  k public.encuestas := public.encuesta_mia(e); votan integer; antes uuid[]; fuera uuid[]; o record; x public.encuestas_opciones; t text; f text; pierden integer; puesto integer;
  p text := regexp_replace(btrim(coalesce(d ->> 'pregunta', k.pregunta)), '\s+', ' ', 'g'); nivel text[] := array['cerrar', 'votar', 'siempre']; cambia boolean := false;
begin
  if public.encuesta_cerrada(k) then raise exception 'Ya está cerrada: reábrela para cambiarla.'; end if;
  select count(distinct y.usuario_id) into votan from public.encuestas_votos y where y.encuesta_id = e;
  if char_length(p) not between 1 and 160 then raise exception 'Escribe la pregunta, de 160 letras como mucho.'; end if;
  if k.anonima and not coalesce((d ->> 'anonima')::boolean, true) then raise exception 'Una anónima no puede pasar a ser con nombre.'; end if;
  if not k.anonima and (d ->> 'anonima')::boolean and votan > 0 then raise exception 'Ya hay votos con nombre: no puede pasar a ser anónima.'; end if;
  if k.varias and not coalesce((d ->> 'varias')::boolean, true) and votan > 0 then raise exception 'Ya hay votos: no puede pasar a una sola respuesta.'; end if;
  if array_position(nivel, coalesce(d ->> 'ver', k.ver)) is null then raise exception 'Elige cuándo se ven los resultados.'; end if;
  if array_position(nivel, coalesce(d ->> 'ver', k.ver)) < array_position(nivel, k.ver) then raise exception 'Los resultados solo se pueden enseñar antes, no después.'; end if;

  if d ? 'opciones' then
    fuera := array(select y.id from public.encuestas_opciones y where y.encuesta_id = e and not exists (select 1 from jsonb_array_elements(d -> 'opciones') z where z ->> 'id' = y.id::text));
    if cardinality(fuera) > 0 and votan > 0 then
      -- Si aun no ve los resultados, quitar una opcion le diria cuantos votos tenia.
      if not (public.encuesta_json(e, auth.uid()) ->> 've')::boolean then raise exception 'Los resultados aún están tapados: ahora no se puede quitar una opción, porque se sabría cuántos votos tenía.'; end if;
      select count(distinct y.usuario_id) into pierden from public.encuestas_votos y where y.opcion_id = any (fuera);
      if pierden > 0 and not seguro then return jsonb_build_object('estado', 'votos', 'votos', pierden); end if;
    end if;
    delete from public.encuestas_opciones y where y.id = any (fuera);
    select coalesce(max(y.orden), 0) into puesto from public.encuestas_opciones y where y.encuesta_id = e;
    for o in select z.x, z.n from jsonb_array_elements(d -> 'opciones') with ordinality z(x, n) order by z.n loop
      if o.x ->> 'id' is null then puesto := puesto + 1; perform public.encuesta_opcion_poner(e, o.x, puesto, auth.uid()); continue; end if;
      select * into x from public.encuestas_opciones y where y.id = (o.x ->> 'id')::uuid and y.encuesta_id = e;
      if not found or x.usuario_id is not null then continue; end if; -- las personas no se cambian: se quitan y se pone otra
      t := regexp_replace(btrim(coalesce(o.x ->> 't', x.texto)), '\s+', ' ', 'g'); f := case when o.x ? 'f' then nullif(o.x ->> 'f', '') else x.foto_url end;
      if char_length(t) not between 1 and 80 then raise exception 'Cada opción tiene que tener entre 1 y 80 letras.'; end if;
      if t <> x.texto or f is distinct from x.foto_url then
        begin
          update public.encuestas_opciones y set texto = t, normal = public.normalizar_nombre(t), foto_url = f, editada = y.editada or votan > 0 where y.id = x.id;
        exception when unique_violation then raise exception 'La opción «%» está repetida.', t;
        end;
        cambia := true;
      end if;
    end loop;
  end if;

  antes := public.encuesta_gente(e);
  if d ->> 'visibilidad' = 'grupo' then delete from public.encuestas_miembros m where m.encuesta_id = e;
  elsif d ->> 'visibilidad' = 'personas' then
    delete from public.encuestas_miembros m where m.encuesta_id = e and m.usuario_id <> all (miembros);
    insert into public.encuestas_miembros select e, u.id from public.usuarios u where u.id = any (miembros) and u.activo and u.id is distinct from k.creador on conflict do nothing;
  end if;
  update public.encuestas y set pregunta = p, varias = coalesce((d ->> 'varias')::boolean, y.varias), anonima = coalesce((d ->> 'anonima')::boolean, y.anonima), ver = coalesce(d ->> 'ver', y.ver),
    anaden = coalesce((d ->> 'anaden')::boolean, y.anaden), visibilidad = coalesce(d ->> 'visibilidad', y.visibilidad),
    cierra_en = case when not d ? 'cierra_en' or (d ->> 'cierra_en')::timestamptz = y.cierra_en then y.cierra_en else public.encuesta_cierre(d ->> 'cierra_en') end,
    editada = y.editada or (votan > 0 and (cambia or p <> y.pregunta)), v = y.v + 1 where y.id = e;
  perform public.encuesta_repasa(e);
  if exists (select 1 from unnest(antes) u where u <> all (public.encuesta_gente(e))) then
    delete from public.avisos a where a.origen = e and a.usuario <> all (public.encuesta_gente(e));
    update public.encuestas y set canal = y.canal + 1 where y.id = e;
    perform public.encuestas_emite('encuesta:' || e || ':' || k.canal, '{"cambia":true}');
  end if;
  perform public.encuesta_difunde(e, true);
  perform public.avisar(array(select u from unnest(public.encuesta_gente(e)) u where u <> all (antes)), 'encuestas-nueva', p, 'Ya puedes votar en esta encuesta.', '#/encuestas/' || e, e);
  return jsonb_build_object('estado', 'guardada');
end $$;

create function public.encuesta_cerrar(e uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.encuestas := public.encuesta_mia(e);
begin
  if not public.encuesta_cerrada(k) then
    update public.encuestas x set cerrada_en = now(), v = x.v + 1 where x.id = e;
    delete from public.avisos a where a.origen = e and a.tipo = 'encuestas-cierra';
    perform public.encuesta_difunde(e, true);
  end if;
  return public.encuesta_json(e, auth.uid());
end $$;
-- Al cerrarse ya se vio todo: al reabrirla no se puede volver a tapar.
create function public.encuesta_reabrir(e uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.encuestas := public.encuesta_mia(e);
begin
  if k.desempate is not null then raise exception 'Ya se ha desempatado con la ruleta: no se puede reabrir.'; end if;
  if public.encuesta_cerrada(k) then
    update public.encuestas x set cerrada_en = null, cierra_en = case when x.cierra_en > now() then x.cierra_en end, ver = 'siempre', v = x.v + 1 where x.id = e;
    perform public.encuesta_difunde(e, true);
  end if;
  return public.encuesta_json(e, auth.uid());
end $$;
create function public.encuesta_quitar(e uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c integer;
begin
  delete from public.encuestas x where x.id = e returning x.canal into c;
  delete from public.avisos a where a.origen = e;
  perform public.encuestas_emite('encuesta:' || e || ':' || c, '{"borrada":true}');
  perform public.encuestas_emite('encuestas', '{}');
end $$;
create function public.encuesta_borrar(e uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.encuesta_mia(e);
  perform public.encuesta_quitar(e);
end $$;
-- Una sola vez, entre las empatadas en cabeza. Lo elige el servidor y se queda guardado.
create function public.encuesta_desempatar(e uuid) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare k public.encuestas := public.encuesta_mia(e); r uuid[];
begin
  if not public.encuesta_cerrada(k) then raise exception 'Primero tiene que estar cerrada.'; end if;
  if k.desempate is null then
    if not (public.encuesta_json(e, auth.uid()) ->> 've')::boolean then raise exception 'No hay votos suficientes.'; end if;
    with c as (select o.id, o.orden, count(x.usuario_id) n from public.encuestas_opciones o left join public.encuestas_votos x on x.opcion_id = o.id where o.encuesta_id = e group by o.id)
    select array_agg(id order by orden, id) into r from c where n > 0 and n = (select max(n) from c);
    if coalesce(cardinality(r), 0) < 2 then raise exception 'No hay empate.'; end if;
    update public.encuestas x set desempate = jsonb_build_object('entre', to_jsonb(r), 'gana', r[1 + floor(random() * cardinality(r))::integer], 'en', now()), v = x.v + 1 where x.id = e;
    perform public.encuesta_difunde(e, true);
  end if;
  return public.encuesta_json(e, auth.uid());
end $$;

-- 5. Votar ------------------------------------------------------------------------------------------------------------------
-- Manda todas mis opciones de una vez (vacio: quito mi voto): se puede repetir sin que cambie nada. "pendiente": el aviso al
-- resto sale en un momento, cuando el movil llame a encuesta_avisar.
create function public.encuesta_votar(e uuid, opciones uuid[]) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.encuestas; ops uuid[]; a integer; b integer; queda boolean := false;
begin
  if not public.encuesta_ve(e) then raise exception 'Esta encuesta ya no existe o no es para ti.'; end if;
  select * into k from public.encuestas x where x.id = e for update;
  if public.encuesta_cerrada(k) then raise exception 'La encuesta ya está cerrada.'; end if;
  ops := array(select o.id from public.encuestas_opciones o where o.encuesta_id = e and o.id = any (opciones));
  if cardinality(opciones) > 0 and cardinality(ops) = 0 then raise exception 'Esa opción ya no está.'; end if;
  if not k.varias and cardinality(ops) > 1 then raise exception 'Solo se puede votar una opción.'; end if;
  delete from public.encuestas_votos x where x.encuesta_id = e and x.usuario_id = auth.uid() and x.opcion_id <> all (ops);
  get diagnostics a = row_count;
  insert into public.encuestas_votos (encuesta_id, opcion_id, usuario_id, en) select e, o, auth.uid(), case when not k.anonima then clock_timestamp() end from unnest(ops) o on conflict do nothing;
  get diagnostics b = row_count;
  if a + b > 0 then
    update public.encuestas x set v = x.v + 1 where x.id = e;
    if cardinality(ops) > 0 then delete from public.avisos v where v.origen = e and v.usuario = auth.uid() and v.tipo = 'encuestas-cierra'; end if;
    queda := public.encuesta_difunde(e);
  end if;
  return public.encuesta_json(e, auth.uid()) || jsonb_build_object('pendiente', queda);
end $$;
-- Si el creador lo permite: se anade y se queda con mi voto.
create function public.encuesta_anadir(e uuid, o jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.encuestas; nueva uuid; n integer; m integer; mias uuid[];
begin
  if not public.encuesta_ve(e) then raise exception 'Esta encuesta ya no existe o no es para ti.'; end if;
  select * into k from public.encuestas x where x.id = e for update;
  if public.encuesta_cerrada(k) then raise exception 'La encuesta ya está cerrada.'; end if;
  if not k.anaden and k.creador is distinct from auth.uid() then raise exception 'En esta no se pueden añadir opciones.'; end if;
  select count(*), max(y.orden) into n, m from public.encuestas_opciones y where y.encuesta_id = e;
  if n >= 20 then raise exception 'Caben 20 opciones como mucho.'; end if;
  nueva := public.encuesta_opcion_poner(e, o, m + 1, case when not k.anonima or k.creador = auth.uid() then auth.uid() end);
  mias := case when k.varias then array(select x.opcion_id from public.encuestas_votos x where x.encuesta_id = e and x.usuario_id = auth.uid()) else '{}' end;
  return public.encuesta_votar(e, mias || nueva);
end $$;

-- 6. Avisos y reloj ------------------------------------------------------------------------------------------------------------
create or replace function public.avisos_tipos() returns text[] language sql immutable set search_path = '' as $$
  select array['cartas-regalo', 'cartas-descubierta', 'cartas-comunitaria', 'cartas-nuevas', 'cartas-pistas',
    'porras-nueva', 'porras-cierra', 'porras-resultado', 'porras-pendiente', 'contadores-suma', 'contadores-adelanta',
    'tierlists-nueva', 'tierlists-comentario', 'juegos-invita', 'bingo-invita', 'bingo-canta', 'piques-duelo', 'piques-trono',
    'cuentas-grupo', 'cuentas-gasto', 'cuentas-pago', 'capsulas-abre', 'encuestas-nueva', 'encuestas-cierra']
$$;
-- Cada minuto: cierra las que tocan (y lo ensena a quien la tenga delante) y avisa a quien no ha votado dos horas antes.
create function public.encuestas_reloj() returns void language plpgsql security definer set search_path = '' as $$
declare k record;
begin
  for k in select x.id from public.encuestas x where x.cerrada_en is null and x.cierra_en <= now() order by x.id loop
    update public.encuestas x set cerrada_en = x.cierra_en, v = x.v + 1 where x.id = k.id and x.cerrada_en is null and x.cierra_en <= now();
    delete from public.avisos a where a.origen = k.id and a.tipo = 'encuestas-cierra';
    perform public.encuesta_difunde(k.id, true);
  end loop;
  for k in select x.* from public.encuestas x where x.cerrada_en is null and x.cierra_en > now() and x.cierra_en <= now() + interval '2 hours' and x.creado_en < x.cierra_en - interval '2 hours 15 minutes' loop
    if public.aviso_una_vez('encuesta:' || k.id || ':' || extract(epoch from k.cierra_en)) then
      perform public.avisar(array(select u.id from public.usuarios u where u.id = any (public.encuesta_gente(k.id)) and (k.visibilidad = 'personas' or u.creado_en <= k.creado_en or u.id = k.creador)
          and not exists (select 1 from public.encuestas_votos y where y.encuesta_id = k.id and y.usuario_id = u.id)),
        'encuestas-cierra', k.pregunta, 'Cierra a las ' || to_char(k.cierra_en at time zone 'Europe/Madrid', 'HH24:MI') || ' y no has votado.', '#/encuestas/' || k.id, k.id);
    end if;
  end loop;
end $$;

-- 7. Moderacion ----------------------------------------------------------------------------------------------------------------
-- Se ve lo que se ha escrito y cuantos han votado; nunca el reparto ni quien ha votado que.
create trigger castigo before insert on public.encuestas for each row execute function public.castigo_frena('encuestas');
create trigger castigo before insert on public.encuestas_opciones for each row execute function public.castigo_frena('encuestas');
alter table public.castigos drop constraint castigos_herramienta_check;
alter table public.castigos add constraint castigos_herramienta_check check (herramienta in ('todas', 'contadores', 'cartas', 'azar', 'porras', 'cuentas', 'tierlists', 'juegos', 'bingo', 'piques', 'capsulas', 'encuestas'));
create function public.mod_encuesta_editar(tipo text, cual uuid, d jsonb) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare e uuid; t text; votos boolean;
begin
  if tipo = 'encuesta' then e := cual; else select o.encuesta_id into e from public.encuestas_opciones o where o.id = cual; end if;
  perform 1 from public.encuestas k where k.id = e for update;
  votos := exists (select 1 from public.encuestas_votos x where x.encuesta_id = e);
  if tipo = 'opcion' then
    t := regexp_replace(btrim(coalesce(d ->> 'texto', '')), '\s+', ' ', 'g');
    begin
      update public.encuestas_opciones o set texto = case when d ? 'texto' then t else o.texto end, normal = case when d ? 'texto' then public.normalizar_nombre(t) else o.normal end,
        foto_url = case when d ? 'foto_url' then nullif(d ->> 'foto_url', '') else o.foto_url end, editada = o.editada or votos where o.id = cual;
    exception when unique_violation then raise exception 'Ya hay otra opción igual.';
    end;
  end if;
  update public.encuestas k set pregunta = case when tipo = 'encuesta' and d ? 'pregunta' then regexp_replace(btrim(d ->> 'pregunta'), '\s+', ' ', 'g') else k.pregunta end,
    cierra_en = case when tipo = 'encuesta' and d ? 'cierra_en' then nullif(d ->> 'cierra_en', '')::timestamptz else k.cierra_en end,
    editada = k.editada or (votos and (tipo = 'opcion' or d ? 'pregunta')), v = k.v + 1 where k.id = e;
  perform public.encuesta_difunde(e, true);
end $$;
create function public.mod_encuesta_opcion_quitar(cual uuid) returns void language plpgsql security definer set search_path = '' as $$
declare e uuid := (select o.encuesta_id from public.encuestas_opciones o where o.id = cual);
begin
  perform 1 from public.encuestas k where k.id = e for update;
  if (select count(*) from public.encuestas_opciones o where o.encuesta_id = e) <= 2 then raise exception 'Tiene que haber al menos dos opciones: borra la encuesta entera.'; end if;
  delete from public.encuestas_opciones o where o.id = cual;
  update public.encuestas k set desempate = case when k.desempate -> 'entre' ? cual::text then null else k.desempate end, v = k.v + 1 where k.id = e;
  perform public.encuesta_difunde(e, true);
end $$;

do $$
declare c record; def text;
begin
  for c in select * from (values
    ('public.avisos_reloj()', $a$hoy timestamp := now() at time zone 'Europe/Madrid';
begin$a$, $a$hoy timestamp := now() at time zone 'Europe/Madrid';
begin
  perform public.encuestas_reloj();$a$),
    ('public.novedades_mias()', $a$'piques', 'capsulas']$a$, $a$'piques', 'capsulas', 'encuestas']$a$),
    ('public.novedades_mias()', $a$max(v.t) filter (where h = 'capsulas') cap$a$, $a$max(v.t) filter (where h = 'capsulas') cap, max(v.t) filter (where h = 'encuestas') enc$a$),
    ('public.novedades_mias()', $a$  union all select 'capsulas', 'capsula'$a$, $a$  union all select 'encuestas', 'nueva', k.id, null from yo, t, public.encuestas k
    where k.creado_en > t.enc and k.creador is distinct from yo.id and not public.encuesta_cerrada(k) and public.encuesta_ve(k.id)
      and not exists (select 1 from public.encuestas_votos x where x.encuesta_id = k.id and x.usuario_id = yo.id)
  union all select 'capsulas', 'capsula'$a$),
    ('public.novedades_entrar(text)', $a$'piques', 'capsulas')$a$, $a$'piques', 'capsulas', 'encuestas')$a$),
    ('public.mod_cosas()', $a$  union all select 'azar', 'Listas'$a$, $a$  union all select 'encuestas', 'Encuestas', 'encuesta', k.id, null, k.pregunta, case when public.encuesta_cerrada(k) then 'Cerrada' else 'Abierta' end || case when k.anonima then ' · anónima' else '' end || ' · ' || n.n || case n.n when 1 then ' ha votado' else ' han votado' end,
      k.creador, k.creado_en, null, k.visibilidad <> 'grupo', false from public.encuestas k, lateral (select count(distinct x.usuario_id) n from public.encuestas_votos x where x.encuesta_id = k.id) n
  union all select 'encuestas', 'Opciones', 'opcion', o.id, k.id, o.texto, 'En «' || k.pregunta || '»' || case when k.anonima and o.autor is null then ' · añadida sin nombre' else '' end, o.autor, o.creado_en, o.foto_url, k.visibilidad <> 'grupo', false
    from public.encuestas_opciones o join public.encuestas k on k.id = o.encuesta_id
  union all select 'azar', 'Listas'$a$),
    ('public.mod_campos(text,uuid)', $a$    union all select 1, 'nombre', 'Nombre', 'texto', to_jsonb(nombre), 60, false from public.azar_listas$a$, $a$    union all select 1, 'pregunta', 'Pregunta', 'texto', to_jsonb(pregunta), 160, false from public.encuestas where mod_campos.tipo = 'encuesta' and id = cual
    union all select 2, 'cierra_en', 'Se cierra', 'fecha', to_jsonb(cierra_en), null, true from public.encuestas where mod_campos.tipo = 'encuesta' and id = cual and cerrada_en is null
    union all select 1, 'texto', 'Opción', 'texto', to_jsonb(texto), 80, false from public.encuestas_opciones where mod_campos.tipo = 'opcion' and id = cual and usuario_id is null
    union all select 2, 'foto_url', 'Foto', 'foto', to_jsonb(foto_url), null, true from public.encuestas_opciones where mod_campos.tipo = 'opcion' and id = cual and usuario_id is null
    union all select 1, 'nombre', 'Nombre', 'texto', to_jsonb(nombre), 60, false from public.azar_listas$a$),
    ('public.mod_editar(text,uuid,jsonb)', $a$  elsif tipo = 'lista' then$a$, $a$  elsif tipo in ('encuesta', 'opcion') then perform public.mod_encuesta_editar(tipo, cual, d);
  elsif tipo = 'lista' then$a$),
    ('public.mod_quitar(text,uuid,uuid)', $a$  elsif tipo = 'lista' then$a$, $a$  elsif tipo = 'encuesta' then perform public.encuesta_quitar(cual);
  elsif tipo = 'opcion' then perform public.mod_encuesta_opcion_quitar(cual);
  elsif tipo = 'lista' then$a$),
    ('public.mod_borrar_todo(uuid,text)', $a$'juego', 'grupo']$a$, $a$'juego', 'grupo', 'encuesta']$a$),
    ('public.mod_ver(text,uuid)', $a$    when 'capsula' then jsonb_build_object($a$, $a$    when 'encuesta' then (select jsonb_build_object('datos', jsonb_build_array(jsonb_build_array('Quién la ve', case k.visibilidad when 'grupo' then 'Todo el grupo' else public.mod_nombres(k.creador || array(select m.usuario_id from public.encuestas_miembros m where m.encuesta_id = k.id)) end),
        jsonb_build_array('Votos', case when k.anonima then 'Anónimos: tampoco se ven desde aquí.' else 'Con nombre. Se ven en la encuesta.' end)),
      'partes', (select coalesce(jsonb_agg(to_jsonb(y) order by o.orden), '[]') from public.mod_cosas() y join public.encuestas_opciones o on o.id = y.id where y.padre = k.id)) from public.encuestas k where k.id = cual)
    when 'capsula' then jsonb_build_object($a$)
  ) as x(f, viejo, nuevo) loop
    def := replace(pg_get_functiondef(c.f::regprocedure), E'\r', '');
    if position(c.viejo in def) = 0 then raise exception 'No esta lo que habia que cambiar en %: %', c.f, left(c.viejo, 80); end if;
    execute replace(def, c.viejo, c.nuevo);
  end loop;
end $$;

-- 8. Permisos --------------------------------------------------------------------------------------------------------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text n, p.proname in ('encuesta_ver', 'encuestas_lista', 'encuesta_crear', 'encuesta_editar', 'encuesta_cerrar', 'encuesta_reabrir', 'encuesta_borrar', 'encuesta_desempatar',
      'encuesta_votar', 'encuesta_anadir', 'encuesta_avisar', 'encuestas_oye') fuera
    from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname ~ '^encuestas?_' or p.proname ~ '^mod_encuesta') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.n);
    if f.fuera then execute format('grant execute on function %s to authenticated', f.n); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
