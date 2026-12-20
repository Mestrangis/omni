-- NOTIFICACIONES PUSH (OneSignal) ===========================================
-- Todo aviso nace en el servidor. "avisos" es lo que se ve dentro de la app; "push_cola", lo que sale a los dispositivos.
-- La Edge Function "push" se lleva lo que toca de la cola y lo manda a OneSignal, dispositivo a dispositivo: cada uno lo
-- registra su dueno con su sesion, asi que conocer el id de otra persona no sirve para recibir lo suyo.

create function public.avisos_tipos() returns text[] language sql immutable set search_path = '' as $$
  select array['cartas-regalo', 'cartas-descubierta', 'cartas-comunitaria', 'cartas-nuevas', 'cartas-pistas',
    'porras-nueva', 'porras-cierra', 'porras-resultado', 'porras-pendiente', 'contadores-suma', 'contadores-adelanta',
    'tierlists-nueva', 'tierlists-comentario', 'juegos-invita', 'bingo-invita', 'bingo-canta', 'piques-duelo', 'piques-trono',
    'cuentas-grupo', 'cuentas-gasto', 'cuentas-pago', 'capsulas-abre']
$$;
alter table public.avisos drop constraint avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo = 'admin-aviso' or tipo = any (public.avisos_tipos()));
alter table public.avisos drop constraint avisos_ruta_check;
alter table public.avisos add constraint avisos_ruta_check check (ruta ~ '^#/[a-z0-9/-]*$');
alter table public.avisos_apagados drop constraint avisos_apagados_tipo_check;
alter table public.avisos_apagados add constraint avisos_apagados_tipo_check check (tipo = any (public.avisos_tipos()));
-- Una fila es lo que esa persona ha elegido; sin fila, lo de serie (todo encendido menos las pistas).
alter table public.avisos_apagados add column encendido boolean not null default false;

create function public.aviso_quiere(u uuid, t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select t = 'admin-aviso' or coalesce((select encendido from public.avisos_apagados where usuario = u and tipo = t), t <> 'cartas-pistas')
$$;
create or replace function public.avisos_ajustar(tipo text, encendido boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  insert into public.avisos_apagados as x (usuario, tipo, encendido) values (auth.uid(), tipo, encendido)
    on conflict on constraint avisos_apagados_pkey do update set encendido = excluded.encendido;
end $$;

-- No molestar, y si ya se ha respondido al aviso de bienvenida (solo sale una vez por persona).
create table public.avisos_ajustes (
  usuario uuid primary key references public.usuarios (id) on delete cascade,
  silencio_desde time, silencio_hasta time, zona text not null default 'Europe/Madrid',
  presentado boolean not null default false,
  check ((silencio_desde is null) = (silencio_hasta is null)),
  check (silencio_desde <> silencio_hasta)
);
alter table public.avisos_ajustes enable row level security;
create policy "ver mis ajustes de avisos" on public.avisos_ajustes for select to authenticated
  using (usuario = (select auth.uid()) and (select public.es_miembro()));
revoke all on public.avisos_ajustes from anon, authenticated;
grant select on public.avisos_ajustes to authenticated;
grant all on public.avisos_ajustes to service_role;

create function public.avisos_silencio(desde time, hasta time, zona text default 'Europe/Madrid') returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if desde = hasta then raise exception 'La hora de empezar y la de acabar no pueden ser la misma.'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = zona) then zona := 'Europe/Madrid'; end if;
  insert into public.avisos_ajustes as x (usuario, silencio_desde, silencio_hasta, zona) values (auth.uid(), desde, hasta, zona)
    on conflict (usuario) do update set silencio_desde = excluded.silencio_desde, silencio_hasta = excluded.silencio_hasta, zona = excluded.zona;
end $$;
create function public.avisos_presentado() returns void
language sql security definer set search_path = '' as $$
  insert into public.avisos_ajustes (usuario, presentado) select auth.uid(), true where public.es_miembro()
    on conflict (usuario) do update set presentado = true
$$;
create function public.aviso_en_silencio(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when silencio_desde < silencio_hasta then h >= silencio_desde and h < silencio_hasta else h >= silencio_desde or h < silencio_hasta end
    from (select a.silencio_desde, a.silencio_hasta, (now() at time zone a.zona)::time h from public.avisos_ajustes a where a.usuario = u and a.silencio_desde is not null) x), false)
$$;

-- DISPOSITIVOS Y CONFIGURACION ---------------------------------------------
create table public.push_dispositivos (
  id uuid primary key, -- la suscripcion de OneSignal
  usuario uuid not null references public.usuarios (id) on delete cascade,
  plataforma text not null check (plataforma in ('android', 'web')),
  visto_en timestamptz not null default now()
);
create index on public.push_dispositivos (usuario);
alter table public.push_dispositivos enable row level security;
revoke all on public.push_dispositivos from anon, authenticated;
grant all on public.push_dispositivos to service_role;

alter table public.secretos
  add column onesignal_app uuid, add column onesignal_clave text, add column push_url text, add column push_web text,
  add column push_secreto text not null default gen_random_uuid()::text || gen_random_uuid()::text;

-- Lo unico que sale de ahi: el id de la app de OneSignal, que es publico.
create function public.push_app() returns uuid
language sql stable security definer set search_path = '' as $$
  select onesignal_app from public.secretos where public.es_miembro() and onesignal_clave is not null
$$;
create function public.push_registrar(dispositivo uuid, plataforma text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  insert into public.push_dispositivos as d (id, usuario, plataforma) values (dispositivo, auth.uid(), push_registrar.plataforma)
    on conflict (id) do update set usuario = excluded.usuario, plataforma = excluded.plataforma, visto_en = now();
end $$;
create function public.push_olvidar(dispositivo uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_dispositivos where id = dispositivo and usuario = auth.uid()
$$;

-- COLA ----------------------------------------------------------------------
create table public.push_cola (
  id uuid primary key default gen_random_uuid(),
  usuario uuid not null references public.usuarios (id) on delete cascade,
  aviso bigint references public.avisos (id) on delete cascade, -- si deja de existir o ya lo ha visto, no se manda
  tipo text not null,
  titulo text, texto text, ruta text not null,
  grupo text,                           -- lo que se junta en uno solo (las sumas de un contador)
  contador uuid references public.contadores (id) on delete cascade,
  n integer not null default 1, quienes uuid[] not null default '{}',
  estado text not null default 'espera' check (estado in ('espera', 'tomado', 'hecho')),
  guardado boolean not null default false, -- ha esperado a que acabe el "no molestar"
  enviar_en timestamptz not null default now(), tomado_en timestamptz, intentos integer not null default 0,
  creado_en timestamptz not null default now()
);
create index on public.push_cola (estado, enviar_en);
create index on public.push_cola (usuario, grupo) where grupo is not null;
create index on public.push_cola (aviso);
create index on public.push_cola (contador);
alter table public.push_cola enable row level security;
revoke all on public.push_cola from anon, authenticated;
grant all on public.push_cola to service_role;

-- Despierta a la funcion que envia (una vez por transaccion). Si falla, lo reintenta el reloj.
create function public.push_llamar() returns void
language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  select push_url u, push_secreto k into s from public.secretos where onesignal_clave is not null and push_url is not null;
  if not found or current_setting('push.llamado', true) = txid_current()::text then return; end if;
  perform set_config('push.llamado', txid_current()::text, true);
  perform net.http_post(url := s.u, body := '{"accion":"enviar"}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-clave', s.k), timeout_milliseconds := 20000);
exception when others then raise warning 'push: %', sqlerrm;
end $$;
create function public.push_cola_despues() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from nuevas where enviar_en <= now()) then perform public.push_llamar(); end if;
  return null;
end $$;
create trigger llamar after insert on public.push_cola referencing new table as nuevas for each statement execute function public.push_cola_despues();

-- Cada aviso de la app va tambien a la cola, si esa persona tiene algun dispositivo con las notificaciones puestas.
create function public.avisos_a_la_cola() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_cola (usuario, aviso, tipo, titulo, texto, ruta)
    select n.usuario, n.id, n.tipo, n.titulo, n.texto, n.ruta from nuevos n
    where exists (select 1 from public.push_dispositivos d where d.usuario = n.usuario);
  return null;
end $$;
create trigger a_la_cola after insert on public.avisos referencing new table as nuevos for each statement execute function public.avisos_a_la_cola();

create or replace function public.avisar(a uuid[], tipo text, titulo text, texto text, ruta text, origen uuid, detalle uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  delete from public.avisos v where v.creado_en < now() - interval '60 days';
  insert into public.avisos (usuario, tipo, titulo, texto, ruta, origen, detalle)
    select u.id, tipo, titulo, texto, ruta, origen, detalle from public.usuarios u
    where u.id = any (a) and u.activo and u.id is distinct from auth.uid() and public.aviso_quiere(u.id, tipo);
end $$;

create function public.contador_ve_persona(c uuid, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contadores k join public.usuarios x on x.id = u and x.activo where k.id = c
    and (k.creador = u or (k.creador is null and x.es_admin) or k.visibilidad = 'grupo'
      or (k.visibilidad = 'personas' and exists (select 1 from public.contador_miembros m where m.contador_id = c and m.usuario_id = u))))
$$;

-- Se lleva lo que toca, ya redactado: un mensaje por persona y aviso, o uno solo con todo lo guardado en el "no molestar".
create function public.push_tomar() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  -- Ya lo ha visto en la app, ya no puede verlo o no le queda ningun dispositivo.
  update public.push_cola q set estado = 'hecho' where q.estado = 'espera' and q.enviar_en <= now() and (
    exists (select 1 from public.avisos a where a.id = q.aviso and a.visto)
    or (q.contador is not null and not public.contador_ve_persona(q.contador, q.usuario))
    or not exists (select 1 from public.usuarios u where u.id = q.usuario and u.activo)
    or not exists (select 1 from public.push_dispositivos d where d.usuario = q.usuario));
  with tomadas as (
    update public.push_cola q set estado = 'tomado', tomado_en = now(), intentos = intentos + 1
    where q.id in (select x.id from public.push_cola x where x.estado = 'espera' and x.enviar_en <= now()
      and not public.aviso_en_silencio(x.usuario) order by x.creado_en limit 200 for update skip locked)
    returning q.*
  ), dichas as (
    select t.id, t.usuario, t.tipo, t.ruta, t.guardado, t.creado_en, v.origen,
      coalesce(k.titulo, t.titulo) titulo,
      case t.tipo when 'contadores-suma' then case
          when t.n = 1 then g.gente || ' ha sumado 1. Va por ' || k.valor || '.'
          else t.n || ' sumas de ' || g.gente || '. Va por ' || k.valor || '.' end
        when 'contadores-adelanta' then g.gente || case when cardinality(t.quienes) = 1 then ' te ha adelantado.' else ' te han adelantado.' end
        else t.texto end texto
    from tomadas t left join public.avisos v on v.id = t.aviso left join public.contadores k on k.id = t.contador
    cross join lateral (select case when count(*) > 3 then (array_agg(u.nombre order by x.n))[1] || ' y ' || count(*) - 1 || ' más'
        else regexp_replace(coalesce(string_agg(u.nombre, ', ' order by x.n), 'Alguien'), ', ([^,]*)$', ' y \1') end gente
      from unnest(t.quienes) with ordinality x(u, n) join public.usuarios u on u.id = x.u) g
  ), juntas as (
    select d.*, case when d.guardado then count(*) filter (where d.guardado) over (partition by d.usuario) else 1 end cuantas from dichas d
  ), mensajes as (
    select usuario, jsonb_build_array(id) ids, titulo, texto, ruta, origen, tipo from juntas where cuantas = 1
    union all
    select usuario, jsonb_agg(id order by creado_en), count(*) || ' avisos mientras no molestábamos',
      (string_agg(titulo || ': ' || texto, E'\n' order by puesto) filter (where puesto <= 4)) || case when count(*) > 4 then E'\nY ' || (count(*) - 4) || ' más' else '' end,
      '#/avisos', null::uuid, 'resumen'
    from (select j.*, row_number() over (partition by usuario order by creado_en desc, id) puesto from juntas j where cuantas > 1) j group by usuario
  )
  select jsonb_agg(jsonb_build_object('ids', m.ids, 'titulo', m.titulo, 'texto', m.texto, 'ruta', m.ruta, 'origen', m.origen, 'tipo', m.tipo,
    'dispositivos', (select jsonb_agg(d.id) from public.push_dispositivos d where d.usuario = m.usuario))) into r from mensajes m;
  return coalesce(r, '[]');
end $$;
-- Lo que ha pasado con un mensaje: enviado, o se reintenta un poco mas tarde (hasta 5 veces).
create function public.push_hecho(ids uuid[], bien boolean, fuera uuid[] default '{}') returns void
language sql security definer set search_path = '' as $$
  delete from public.push_dispositivos where id = any (fuera);
  update public.push_cola set estado = case when bien or intentos >= 5 then 'hecho' else 'espera' end,
    enviar_en = case when bien then enviar_en else now() + intentos * intentos * interval '1 minute' end where id = any (ids)
$$;

-- Lo que solo se hace una vez (la clave dice el que).
create table public.avisos_hechos (clave text primary key, en timestamptz not null default now());
alter table public.avisos_hechos enable row level security;
revoke all on public.avisos_hechos from anon, authenticated;
grant all on public.avisos_hechos to service_role;
create function public.aviso_una_vez(c text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin insert into public.avisos_hechos (clave) values (c) on conflict do nothing; return found; end $$;

-- CARTAS --------------------------------------------------------------------
-- Nunca con el nombre ni ningun dato de la carta.
create function public.carta_coleccion_avisar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare quien text := public.cuentas_nombre(coalesce(new.de, new.usuario));
begin
  if new.origen = 'regalada' then
    perform public.avisar(array[new.usuario], 'cartas-regalo', 'Te han regalado una carta', quien || ' te ha regalado una carta. Ábrela.', '#/cartas/' || new.carta_id, new.carta_id);
  elsif new.origen = 'descubierta' then
    perform public.avisar(array(select c.creador from public.cartas c where c.id = new.carta_id and c.creador <> new.usuario), 'cartas-descubierta',
      'Han descubierto una carta tuya', quien || ' ha dado con una de las cartas que creaste.', '#/cartas/' || new.carta_id, new.carta_id);
  elsif new.origen = 'comunitaria' and (select creado_en < now() from public.usuarios where id = new.usuario) then -- a quien acaba de entrar, no
    perform public.avisar(array[new.usuario], 'cartas-comunitaria', 'Carta comunitaria desbloqueada', quien || ' la ha descubierto y ahora la tenéis todos.', '#/cartas/' || new.carta_id, new.carta_id);
  end if;
  return null;
end $$;
create trigger avisar after insert on public.carta_coleccion for each row execute function public.carta_coleccion_avisar();
create function public.carta_fuera() returns trigger
language plpgsql security definer set search_path = '' as $$ begin delete from public.avisos where origen = old.id; return null; end $$;
create trigger sin_avisos after delete on public.cartas for each row execute function public.carta_fuera();

-- Las generales de Cartas (pistas y cartas nuevas) comparten un origen fijo.
create function public.carta_pistas_avisar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  for p in select n.usuario, n.turno, count(*) c from nuevas n where n.usuario is not null and public.aviso_quiere(n.usuario, 'cartas-pistas') group by 1, 2 loop
    if public.aviso_una_vez('pistas:' || p.usuario || ':' || extract(epoch from p.turno)) then
      perform public.avisar(array[p.usuario], 'cartas-pistas', 'Pistas nuevas', case p.c when 1 then 'Tienes una pista nueva.' else 'Tienes ' || p.c || ' pistas nuevas.' end,
        '#/cartas/pistas', '00000000-0000-4000-8000-0000000ca47a');
    end if;
  end loop;
  return null;
end $$;
create trigger avisar after insert on public.carta_pistas referencing new table as nuevas for each statement execute function public.carta_pistas_avisar();

-- TIER LISTS Y JUEGOS ---------------------------------------------------------
create function public.tier_avisar_comentario(p uuid, texto text, raiz uuid, padre uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  k public.tier_plantillas; quien text := public.cuentas_nombre(auth.uid()); u uuid; a uuid[];
  dicho text := coalesce(case when char_length(texto) > 120 then left(texto, 117) || '…' else texto end, 'una foto');
begin
  select * into k from public.tier_plantillas where id = p;
  a := array(select distinct c.autor from public.tier_comentarios c where c.id in (raiz, padre) and c.autor is not null);
  for u in select x.id from public.usuarios x where (x.id = k.creador or x.id = any (a)) and public.tier_puede(p, x.id) loop
    perform public.avisar(array[u], 'tierlists-comentario', k.titulo, quien || case when u = any (a) then ' te ha respondido' else ' ha comentado' end
      -- El texto, solo si ya puede leer los comentarios.
      || case when public.tier_cerrada(p) or exists (select 1 from public.tier_envios e where e.plantilla_id = p and e.usuario_id = u) then ': ' || dicho else '. Envía tu versión para leerlo.' end,
      '#/tierlists/' || p, p);
  end loop;
end $$;
CREATE OR REPLACE FUNCTION public.tier_comentar(p uuid, texto text, imagen text DEFAULT NULL::text, padre uuid DEFAULT NULL::uuid, elemento uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare t text := nullif(btrim(coalesce(texto, '')), ''); raiz uuid;
begin
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if not public.tier_ve_comentarios(p) then raise exception 'Envía tu versión para poder comentar.' using errcode = '42501'; end if;
  if (t is null and imagen is null) or char_length(t) > 1000 then raise exception 'Escribe un comentario de 1000 letras como mucho.'; end if;
  if padre is not null then -- las respuestas van todas debajo del primero
    select coalesce(c.padre, c.id) into raiz from public.tier_comentarios c where c.id = padre and c.plantilla_id = p;
    if raiz is null then raise exception 'Ese comentario ya no existe.'; end if;
  end if;
  insert into public.tier_comentarios (plantilla_id, autor, texto, imagen_url, padre, elemento_id)
    values (p, auth.uid(), t, imagen, raiz, (select e.id from public.tier_elementos e where e.id = elemento and e.plantilla_id = p));
  update public.tier_plantillas x set cambiado_en = now() where x.id = p;
  perform public.tier_avisar_comentario(p, t, raiz, padre);
end $function$;

CREATE OR REPLACE FUNCTION public.juegos_sala_crear(tonos text[], jugadores uuid[], anonima boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j uuid[]; c text; nueva uuid;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select array_agg(distinct u.id) into j from public.usuarios u where u.activo and (u.id = any (jugadores) or u.id = auth.uid());
  if cardinality(tonos) = 0 or not (tonos <@ array['suave', 'picante', 'negro', 'verde']) then raise exception 'Elige al menos un tono.'; end if;
  loop
    c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4));
    exit when not exists (select 1 from public.juegos_salas where codigo = c);
  end loop;
  insert into public.juegos_salas (codigo, creador, tonos, jugadores, dentro, anonima)
    values (c, auth.uid(), (select array_agg(distinct x) from unnest(tonos) x), j, array[auth.uid()], coalesce(anonima, false))
    returning id into nueva;
  perform public.avisar(j, 'juegos-invita', 'Te invitan a una sala', public.cuentas_nombre(auth.uid()) || ' ha abierto una sala de preguntas. Entra a jugar.', '#/juegos/sala/' || nueva, nueva);
  return nueva;
end $function$;

-- CONTADORES ----------------------------------------------------------------
create table public.contador_seguidores (
  contador_id uuid not null references public.contadores (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  sigue boolean not null, -- sin fila: solo quien lo creo
  primary key (contador_id, usuario_id)
);
alter table public.contador_seguidores enable row level security;
create policy "ver los que sigo" on public.contador_seguidores for select to authenticated
  using (usuario_id = (select auth.uid()) and (select public.es_miembro()));
revoke all on public.contador_seguidores from anon, authenticated;
grant select on public.contador_seguidores to authenticated;
grant all on public.contador_seguidores to service_role;
create function public.contador_seguir(c uuid, si boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.contador_ve(c) then raise exception 'Ese contador no existe o no es para ti.'; end if;
  insert into public.contador_seguidores (contador_id, usuario_id, sigue) values (c, auth.uid(), si)
    on conflict (contador_id, usuario_id) do update set sigue = excluded.sigue;
end $$;

-- Una entrada en la cola que se va llenando: como mucho un aviso cada 15 minutos por contador y persona.
create function public.push_juntar(u uuid, tipo text, c uuid, quien uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare g text := tipo || ':' || c;
begin
  if not public.aviso_quiere(u, tipo) or not exists (select 1 from public.push_dispositivos d where d.usuario = u) then return; end if;
  update public.push_cola q set n = q.n + 1, quienes = case when quien = any (q.quienes) then q.quienes else q.quienes || quien end
    where q.usuario = u and q.grupo = g and q.estado = 'espera' and q.intentos = 0;
  if found then return; end if;
  insert into public.push_cola (usuario, tipo, ruta, grupo, contador, quienes, enviar_en) values (u, tipo, '#/contadores/' || c, g, c, array[quien],
    greatest(now(), (select max(coalesce(q.tomado_en, q.enviar_en)) + interval '15 minutes' from public.push_cola q where q.usuario = u and q.grupo = g)));
end $$;
create function public.entradas_avisar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k public.contadores; pasados uuid[] := '{}'; u uuid;
begin
  if not exists (select 1 from public.push_dispositivos) then return null; end if;
  select * into k from public.contadores where id = new.contador_id;
  if k.archivado then return null; end if;
  if k.tipo = 'competicion' then
    -- Le ha adelantado a quien iba justo con los que tenia antes de este +1 (en el periodo en curso o, sin el, en el total).
    with v as (select e.para, count(*) n from public.contador_entradas e join public.contador_participantes p on p.contador_id = e.contador_id and p.usuario_id = e.para
      where e.contador_id = k.id and e.tipo = 'suma' and (new.periodo is null or e.periodo = new.periodo) group by 1)
    select coalesce(array_agg(v.para), '{}') into pasados from v where v.para <> new.para and v.n = (select n - 1 from v where para = new.para);
    foreach u in array pasados loop
      if u is distinct from new.autor and public.contador_ve_persona(k.id, u) then perform public.push_juntar(u, 'contadores-adelanta', k.id, new.para); end if;
    end loop;
  end if;
  for u in select x.id from public.usuarios x left join public.contador_seguidores s on s.contador_id = k.id and s.usuario_id = x.id
    where x.id is distinct from new.autor and not (x.id = any (pasados) and public.aviso_quiere(x.id, 'contadores-adelanta'))
      and coalesce(s.sigue, x.id = k.creador) and public.contador_ve_persona(k.id, x.id) loop
    perform public.push_juntar(u, 'contadores-suma', k.id, new.autor);
  end loop;
  return null;
end $$;
create trigger avisar after insert on public.contador_entradas for each row when (new.tipo = 'suma') execute function public.entradas_avisar();

-- ADMIN ---------------------------------------------------------------------
create function public.avisos_admin_enviar(titulo text, texto text, personas uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare t text := btrim(coalesce(titulo, '')); x text := btrim(coalesce(texto, '')); o uuid := gen_random_uuid(); n integer;
begin
  if not public.es_admin() then raise exception 'Solo el admin puede hacer esto.' using errcode = '42501'; end if;
  if char_length(t) not between 1 and 60 then raise exception 'Ponle un título de 60 letras como mucho.'; end if;
  if char_length(x) not between 1 and 400 then raise exception 'Escribe un texto de 400 letras como mucho.'; end if;
  insert into public.avisos (usuario, tipo, titulo, texto, ruta, origen)
    select u.id, 'admin-aviso', t, x, '#/avisos', o from public.usuarios u where u.activo and (personas is null or u.id = any (personas));
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Elige al menos a una persona.'; end if;
  return n;
end $$;
-- Lo de cartas nuevas sale una vez al dia, desde esta hora.
alter table public.ajustes add column aviso_cartas_hora integer not null default 18 check (aviso_cartas_hora between 0 and 23);
grant update (aviso_cartas_hora) on public.ajustes to authenticated;

-- RELOJ: una vez por minuto --------------------------------------------------
create function public.avisos_reloj() returns void
language plpgsql security definer set search_path = '' as $$
declare k record; desde timestamptz; a uuid[]; hoy timestamp := now() at time zone 'Europe/Madrid';
begin
  for k in select p.* from public.porras p where p.estado = 'abierta' and p.cierre > now() and p.cierre <= now() + interval '2 hours' and p.creado_en < p.cierre - interval '2 hours 15 minutes' loop
    if public.aviso_una_vez('cierra:' || k.id || ':' || extract(epoch from k.cierre)) then
      a := array(select u from unnest(public.porra_gente(k.id)) u where not exists (select 1 from public.porra_apuestas x where x.porra_id = k.id and x.usuario_id = u));
      perform public.avisar(a, 'porras-cierra', k.pregunta, 'Cierra a las ' || to_char(k.cierre at time zone 'Europe/Madrid', 'HH24:MI') || ' y no has apostado.', '#/porras/' || k.id, k.id);
    end if;
  end loop;
  for k in select p.* from public.porras p where p.estado = 'abierta' and p.cierre <= now() and p.creador is not null loop
    if public.aviso_una_vez('pendiente:' || k.id || ':' || extract(epoch from k.cierre)) then
      perform public.avisar(array[k.creador], 'porras-pendiente', k.pregunta, 'Tu porra ya está cerrada. Cuando se sepa, pon el resultado.', '#/porras/' || k.id, k.id);
    end if;
  end loop;

  if extract(hour from hoy) >= (select aviso_cartas_hora from public.ajustes) and not exists (select 1 from public.avisos_hechos where clave = 'cartas:' || hoy::date) then
    select max(en) into desde from public.avisos_hechos where clave like 'cartas:%';
    if public.aviso_una_vez('cartas:' || hoy::date) then
      for k in select u.id, count(*) c from public.usuarios u join public.cartas x on x.creado_en > desde
        where u.activo and not exists (select 1 from public.carta_coleccion m where m.usuario = u.id and m.carta_id = x.id) group by 1 loop
        delete from public.avisos v where v.usuario = k.id and v.tipo = 'cartas-nuevas' and not v.visto;
        perform public.avisar(array[k.id], 'cartas-nuevas', 'Cartas por descubrir', case k.c when 1 then 'Hay una carta nueva por descubrir.' else 'Hay ' || k.c || ' cartas nuevas por descubrir.' end,
          '#/cartas/descubrir', '00000000-0000-4000-8000-0000000ca47a');
      end loop;
    end if;
  end if;

  -- Lo que espera por el "no molestar" se queda marcado, para entregarlo junto despues.
  update public.push_cola q set guardado = true where q.estado = 'espera' and not q.guardado and q.enviar_en <= now() and public.aviso_en_silencio(q.usuario);
  -- Se quedo a medias (la funcion no llego a responder).
  update public.push_cola set estado = case when intentos >= 5 then 'hecho' else 'espera' end where estado = 'tomado' and tomado_en < now() - interval '5 minutes';
  if exists (select 1 from public.push_cola q where q.estado = 'espera' and q.enviar_en <= now() and not public.aviso_en_silencio(q.usuario)) then perform public.push_llamar(); end if;
  delete from public.push_cola where creado_en < now() - interval '3 days';
  delete from public.avisos_hechos where en < now() - interval '400 days' or (clave like 'pistas:%' and en < now() - interval '10 days');
end $$;

-- Lo de antes de hoy no se avisa ahora de golpe.
insert into public.avisos_hechos (clave) select 'pendiente:' || id || ':' || extract(epoch from cierre) from public.porras where cierre <= now();
insert into public.avisos_hechos (clave) values ('cartas:' || (now() at time zone 'Europe/Madrid')::date);

do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'Sin pg_net'; end $$;
do $$ begin
  perform cron.schedule('avisos-reloj', '* * * * *', 'select public.avisos_reloj()');
exception when others then raise notice 'Sin pg_cron'; end $$;

revoke execute on function public.avisos_tipos(), public.aviso_quiere(uuid, text), public.avisos_silencio(time, time, text), public.avisos_presentado(), public.aviso_en_silencio(uuid),
  public.push_app(), public.push_registrar(uuid, text), public.push_olvidar(uuid), public.push_llamar(), public.push_cola_despues(), public.avisos_a_la_cola(), public.push_tomar(),
  public.push_hecho(uuid[], boolean, uuid[]), public.carta_coleccion_avisar(), public.carta_fuera(), public.aviso_una_vez(text), public.carta_pistas_avisar(),
  public.tier_avisar_comentario(uuid, text, uuid, uuid), public.contador_ve_persona(uuid, uuid), public.contador_seguir(uuid, boolean), public.push_juntar(uuid, text, uuid, uuid),
  public.entradas_avisar(), public.avisos_admin_enviar(text, text, uuid[]), public.avisos_reloj() from public, anon, authenticated;
grant execute on function public.avisos_silencio(time, time, text), public.avisos_presentado(), public.push_app(), public.push_registrar(uuid, text), public.push_olvidar(uuid),
  public.contador_seguir(uuid, boolean), public.avisos_admin_enviar(text, text, uuid[]) to authenticated;
grant execute on function public.push_tomar(), public.push_hecho(uuid[], boolean, uuid[]) to service_role;
