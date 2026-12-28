-- Atasco del 27-12: cada cambio en una tier list hacia que todos los que la miraban bajaran la plantilla entera y las coincidencias.
-- 1. Las copias del movil van por trozos: solo baja lo que ha cambiado (sirve para todas las herramientas).
-- 2. Tier lists: lo que se mira una vez por persona no se calcula en cada fila, y votar no bloquea a nadie.
-- 3. Papelera: un elemento quitado se puede recuperar, con sus votos, durante 7 dias.

-- 1. Copias por trozos -----------------------------------------------------------------------------------------------------------
-- Los trozos de una copia: cada campo es una lista ('a'), un objeto ('o', un trozo por clave) o un valor suelto ('s').
-- tiene: { campo: tipo y huellas seguidas, de 10 letras } de lo que ya esta en el movil. Devuelve c, los campos que cambian, y n, los trozos que no tenia.
create function public.copia_trozos(v jsonb, tiene jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare c jsonb := '{}'; n jsonb := '{}'; k text; x jsonb; t text; a text; s text; ya text[]; nuevos jsonb;
begin
  tiene := case when jsonb_typeof(tiene) = 'object' then tiene else '{}' end;
  for k, x in select * from jsonb_each(case when jsonb_typeof(v) = 'object' then v else jsonb_build_object('', v) end) loop
    t := case jsonb_typeof(x) when 'array' then 'a' when 'object' then 'o' else 's' end;
    a := tiene ->> k;
    ya := case when left(a, 1) = t then array(select substr(a, i, 10) from generate_series(2, length(a), 10) i) else '{}' end;
    select coalesce(string_agg(y.h, '' order by y.o), ''), jsonb_object_agg(y.h, y.e) filter (where y.h <> all (ya)) into s, nuevos
      from (select left(md5(z.e::text), 10) h, z.e, z.o from (
        select e, o from jsonb_array_elements(case when t = 'a' then x end) with ordinality q(e, o)
        union all select jsonb_build_array(q.key, q.value), row_number() over (order by q.key) from jsonb_each(case when t = 'o' then x end) q
        union all select x, 1 where t = 's') z) y;
    if t || s is distinct from a then c := c || jsonb_build_object(k, t || s); n := n || coalesce(nuevos, '{}'); end if;
  end loop;
  return jsonb_build_object('c', c || (select coalesce(jsonb_object_agg(q, null), '{}') from jsonb_object_keys(tiene) q
    where not (case when jsonb_typeof(v) = 'object' then v ? q else q = '' end)), 'n', n);
end $$;

-- pide: { copia: huella, o null } (versiones anteriores: { h, v }, entera) o { copia: { h, c } } ({ h, c, n }, por trozos). Sin nada mas si no ha cambiado.
create or replace function public.copias(pide jsonb, zona text default 'Europe/Madrid') returns jsonb language plpgsql stable set search_path = '' as $$
declare r jsonb := '{}'; k text; q jsonb; h text; v jsonb; n text; x jsonb;
begin
  if (select count(*) from jsonb_object_keys(pide)) > 40 then raise exception 'Algo ha fallado. Prueba otra vez.'; end if;
  for k, q in select * from jsonb_each(pide) loop
    h := case when jsonb_typeof(q) = 'object' then q ->> 'h' else q #>> '{}' end;
    v := public.una_copia(k, zona); x := '{}';
    if k ~ '^encuestas' then x := jsonb_build_object('t', v -> 't'); v := v - 't'; end if; -- la hora del servidor cambia siempre
    -- Que alguien abra la app cambia su ultima vez: eso solo no cuenta como cambio.
    n := md5(coalesce(case when k = 'gente' then (select jsonb_agg(e - 'ultima_vez') from jsonb_array_elements(v) e) else v end, 'null')::text);
    r := r || jsonb_build_object(k, x || jsonb_build_object('h', n) || case when n is not distinct from h then '{}'
      when jsonb_typeof(q) = 'object' and v is not null then public.copia_trozos(v, q -> 'c') else jsonb_build_object('v', v) end);
  end loop;
  return r;
end $$;

-- 2. Tier lists --------------------------------------------------------------------------------------------------------------------
-- Las personas cuyo voto cuenta: las que la ven y las que ya enviaron la suya. Es tier_cuenta, para todas de una vez.
create function public.tier_cuentan(p uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  select x.id from public.tier_plantillas t join public.usuarios x on x.activo
    where t.id = p and (t.visibilidad = 'grupo' or t.creador = x.id
      or x.id in (select m.usuario_id from public.tier_miembros m where m.plantilla_id = p)
      or x.id in (select s.usuario_id from public.tier_envios s where s.plantilla_id = p))
$$;

-- La plantilla tal como la ve quien pregunta. Los permisos se miran una vez. Las medias no van: salen de los votos, y las echa cada movil.
create function public.tier_ver(p uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare yo uuid := auth.uid(); k public.tier_plantillas; cuentan uuid[]; env uuid[]; resto boolean; charla boolean;
begin
  if not public.tier_ve(p) then return null; end if;
  select * into k from public.tier_plantillas t where t.id = p;
  cuentan := array(select public.tier_cuentan(p));
  env := array(select s.usuario_id from public.tier_envios s where s.plantilla_id = p and s.usuario_id = any (cuentan) order by s.enviado_en, s.usuario_id);
  resto := public.tier_ve_resto(p); charla := public.tier_ve_comentarios(p);
  return (to_jsonb(k) - 'cambiado_en') || jsonb_build_object(
    'miembros', (select coalesce(jsonb_agg(m.usuario_id order by m.usuario_id), '[]') from public.tier_miembros m where m.plantilla_id = p),
    'votantes', (select coalesce(jsonb_agg(u order by u), '[]') from unnest(cuentan) u),
    'enviados', to_jsonb(env),
    'limite', (select a.tier_polemico from public.ajustes a where a.id = 1),
    've_resto', resto, 've_comentarios', charla,
    'niveles', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'nombre', n.nombre, 'color', n.color, 'descripcion', n.descripcion) order by n.orden, n.id), '[]') from public.tier_niveles n where n.plantilla_id = p),
    'elementos', (select coalesce(jsonb_agg(public.tier_elemento_ver(e) order by e.orden, e.creado_en, e.id), '[]') from public.tier_elementos e where e.plantilla_id = p),
    -- { "persona nivel": [elementos en orden] }. Los mios siempre; los de los demas, solo enviados y cuando ya los puedo ver.
    'votos', (select coalesce(jsonb_object_agg(v.usuario_id || ' ' || v.nivel_id, v.l), '{}') from (
      select x.usuario_id, x.nivel_id, jsonb_agg(x.elemento_id order by x.orden, x.elemento_id) l from public.tier_votos x
        where x.plantilla_id = p and (x.usuario_id = yo or (resto and x.usuario_id = any (env))) group by x.usuario_id, x.nivel_id) v),
    'comentarios_n', (select count(*) from public.tier_comentarios c where c.plantilla_id = p and not c.borrado),
    'comentarios', case when charla then (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'autor', c.autor, 'texto', c.texto, 'imagen_url', c.imagen_url, 'padre', c.padre, 'elemento', c.elemento_id,
        'borrado', c.borrado, 'creado_en', c.creado_en, 'gustos', (select count(*) from public.tier_gustos g where g.comentario_id = c.id),
        'me_gusta', exists (select 1 from public.tier_gustos g where g.comentario_id = c.id and g.usuario_id = yo)) order by c.creado_en, c.id), '[]')
      from public.tier_comentarios c where c.plantilla_id = p) else '[]' end);
end $$;
-- votado: solo en los que he anadido yo. Si ya lo ha colocado alguien mas, no lo puedo quitar.
create function public.tier_elemento_ver(e public.tier_elementos) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'nombre', e.nombre, 'foto_url', e.foto_url, 'usuario', e.usuario_id, 'autor', e.autor, 'votado',
    case when e.autor = auth.uid() then exists (select 1 from public.tier_votos v where v.elemento_id = e.id and v.usuario_id <> e.autor) end)
$$;

create or replace function public.tier_grupo(p uuid) returns table (elemento uuid, votos integer, media numeric, puntos integer, nivel uuid, desviacion numeric, polemico boolean)
language sql stable security definer set search_path = '' as $$
  with n as (select id, row_number() over (order by orden desc, id desc)::integer as vale from public.tier_niveles where plantilla_id = p),
  m as (select v.elemento_id as e, count(*)::integer as c, avg(n.vale) as a, stddev_pop(n.vale) as d
    from public.tier_votos v join n on n.id = v.nivel_id join public.tier_envios s on s.plantilla_id = p and s.usuario_id = v.usuario_id
    where v.plantilla_id = p and v.usuario_id in (select public.tier_cuentan(p)) group by v.elemento_id)
  select m.e, m.c, round(m.a, 4), round(m.a)::integer, n.id, round(m.d, 4),
    round(m.d, 4) > (select tier_polemico from public.ajustes where id = 1)
  from m join n on n.vale = round(m.a) where (select public.tier_ve_resto(p))
$$;
-- La de las versiones anteriores de la app: lo mismo, con los votos sueltos y las medias.
create or replace function public.tier_detalle(p uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d jsonb := public.tier_ver(p);
begin
  if d is null then return null; end if;
  return d || jsonb_build_object(
    'votos', (select coalesce(jsonb_agg(jsonb_build_object('u', split_part(v.key, ' ', 1), 'e', x.e, 'n', split_part(v.key, ' ', 2)) order by v.key, x.o), '[]')
      from jsonb_each(d -> 'votos') v, jsonb_array_elements_text(v.value) with ordinality x(e, o)),
    'grupo', (select coalesce(jsonb_agg(to_jsonb(g) order by g.media desc, g.votos desc, g.elemento), '[]') from public.tier_grupo(p) g));
end $$;

create or replace function public.tier_resumen() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) - 'cambiado_en' || jsonb_build_object(
      'elementos', (select count(*) from public.tier_elementos where plantilla_id = t.id),
      'votaron', (select count(*) from public.tier_envios s where s.plantilla_id = t.id and s.usuario_id = any (c.l)),
      'votantes', cardinality(c.l),
      'enviada', exists (select 1 from public.tier_envios s where s.plantilla_id = t.id and s.usuario_id = auth.uid()),
      'mios', (select count(*) from public.tier_votos v where v.plantilla_id = t.id and v.usuario_id = auth.uid()),
      'comentarios', (select count(*) from public.tier_comentarios x where x.plantilla_id = t.id and not x.borrado),
      -- Para la miniatura: las tiers y cuantos elementos he puesto en cada una.
      'niveles', (select jsonb_agg(jsonb_build_object('color', n.color, 'n', coalesce(m.n, 0)) order by n.orden, n.id) from public.tier_niveles n
        left join (select v.nivel_id, count(*) n from public.tier_votos v where v.plantilla_id = t.id and v.usuario_id = auth.uid() group by v.nivel_id) m on m.nivel_id = n.id
        where n.plantilla_id = t.id)) order by t.creado_en desc), '[]')
  from public.tier_plantillas t, lateral (select array(select public.tier_cuentan(t.id)) l) c where public.tier_ve(t.id)
$$;

create or replace function public.tier_coincidencias(p uuid) returns jsonb
language sql stable security definer set search_path = '' set enable_nestloop = off as $$
  with nivel as materialized (
    select id, (row_number() over (order by orden, id) - 1)::integer as i,
      case when count(*) over () > 1 then (row_number() over (order by orden, id) - 1)::float8 / (count(*) over () - 1) else 0 end as x
    from public.tier_niveles where plantilla_id = p),
  -- De cada nivel, lo que suman los 2 votos ficticios.
  ficticio as materialized (
    select a.i, 2 * avg(power(abs(a.x - b.x), 1.3)) as f from nivel a, nivel b group by a.i),
  cuentan as materialized (select public.tier_cuentan(p) as u),
  voto as materialized (
    select v.usuario_id as u, v.elemento_id as e, n.i, n.x from public.tier_votos v
      join nivel n on n.id = v.nivel_id
      join public.tier_envios s on s.plantilla_id = p and s.usuario_id = v.usuario_id
    where v.plantilla_id = p and v.usuario_id in (select c.u from cuentan c)),
  elemento as materialized (
    select v.e, k.orden, count(*)::integer as votos, sum(v.i)::float8 as suma, round(stddev_pop(v.i), 6) as separa
    from voto v join public.tier_elementos k on k.id = v.e group by v.e, k.orden),
  -- Lo lejos que esta de todos los votos (y de los ficticios) quien pone ese elemento en ese nivel.
  lejos as materialized (
    select a.e, a.i, sum(power(abs(a.x - b.x), 1.3)) + min(f.f) as d
    from (select distinct e, i, x from voto) a join voto b on b.e = a.e join ficticio f on f.i = a.i group by a.e, a.i),
  par as materialized (
    select o.u, o.e, m.i as mio, o.i as suyo, k.orden, k.separa, k.votos - 2 as otros,
      power(abs(m.x - o.x), 1.3) as d,
      -- Entre los votos estan los dos: el propio esta a 0 y el de la otra persona se quita. Con los 2 ficticios, divide lo mismo.
      ((a.d - power(abs(m.x - o.x), 1.3)) + (b.d - power(abs(m.x - o.x), 1.3))) / 2 / k.votos as espera,
      case when k.votos > 2 then round(abs(m.i - (k.suma - m.i - o.i) / (k.votos - 2))::numeric, 6) end as aparte
    from voto m join voto o on o.e = m.e and o.u <> m.u join elemento k on k.e = m.e
      join lejos a on a.e = m.e and a.i = m.i join lejos b on b.e = o.e and b.i = o.i
    where m.u = auth.uid()),
  -- Los iguales. De los demas solo se habla si son 3 o mas.
  igual as materialized (
    select q.*, g.i as grupo, coalesce(g.solo, false) as solo, coalesce(q.aparte >= 1.5 and g.i <> q.mio, false) as contra
    from par q left join lateral (
      select percentile_disc(0.5) within group (order by v.i) as i, count(*) filter (where v.i = q.mio) = 0 as solo
      from voto v where v.e = q.e and v.u <> q.u and v.u <> auth.uid() having count(*) >= 3) g on true
    where q.mio = q.suyo),
  modo as (select u, bool_or(contra) as contra from igual group by u),
  puesto as (
    select i.*, m.contra as en_contra, row_number() over (partition by i.u order by
      case when m.contra then i.contra end desc nulls last, case when m.contra then i.aparte end desc nulls last, i.separa desc, i.aparte desc nulls last, i.orden, i.e) as k
    from igual i join modo m using (u)),
  cuenta as (
    select u, count(*)::integer as n, sum(d) as d, sum(espera) as espera from par group by u),
  nota as (
    select c.u, c.n, case when c.n < 5 or c.espera <= 0 then null when c.d = 0 then 100
      else least(99, round(greatest(0, 50 + 50 * (1 - c.d / c.espera) * c.n / (c.n + 2.0))))::integer end as pct from cuenta c),
  gente as (select s.usuario_id as u from public.tier_envios s where s.plantilla_id = p and s.usuario_id <> auth.uid() and s.usuario_id in (select c.u from cuentan c))
  select case when public.tier_ve_resto(p) and public.tier_enviada(p) then (
    select coalesce(jsonb_agg(jsonb_build_object('u', g.u, 'n', coalesce(t.n, 0), 'faltan', greatest(0, 5 - coalesce(t.n, 0)))
      || case when t.n >= 5 then jsonb_build_object('pct', t.pct, 'frase', public.tier_frase(p, auth.uid(), g.u, t.pct),
        'contra', coalesce((select m.contra from modo m where m.u = g.u), false),
        'raras', (select coalesce(jsonb_agg(jsonb_build_object('e', x.e, 'g', (select n.id from nivel n where n.i = x.grupo), 'solo', x.solo) order by x.k), '[]')
          from puesto x where x.u = g.u and x.k <= 3 and (x.contra or not x.en_contra)),
        'clavadas', (select coalesce(jsonb_agg(x.e order by x.separa desc, x.aparte desc nulls last, x.orden, x.e), '[]')
          from puesto x where x.u = g.u and not (x.k <= 3 and (x.contra or not x.en_contra))),
        'pegan', (select coalesce(jsonb_agg(x.e order by x.k), '[]') from (
          select q.e, row_number() over (order by abs(q.mio - q.suyo) desc, q.separa desc, q.orden, q.e) as k
          from par q where q.u = g.u and abs(q.mio - q.suyo) >= 2) x where x.k <= 2)) else '{}' end
      order by t.pct desc nulls last, coalesce(t.n, 0) desc, g.u), '[]')
    from gente g left join nota t on t.u = g.u) end
$$;

-- Avisos en directo: "algo ha cambiado", sin decir que. Como mucho uno por segundo y tier list: cada movil espera algo mas antes de
-- preguntar, asi que ve tambien lo que cambie mientras tanto. Sustituye a mirar la tabla, que obligaba a tocar la plantilla en cada voto.
create table public.tier_avisado (plantilla_id uuid primary key, en timestamptz not null);
alter table public.tier_avisado enable row level security;
revoke all on public.tier_avisado from anon, authenticated;
grant all on public.tier_avisado to service_role;
create function public.tier_avisa(p uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tier_avisado values (p, '-infinity') on conflict do nothing;
  perform 1 from public.tier_avisado a where a.plantilla_id = p and a.en <= clock_timestamp() - interval '1 second' for update skip locked;
  if not found then return; end if;
  update public.tier_avisado a set en = clock_timestamp() where a.plantilla_id = p;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    execute 'select realtime.send($1, $2, $3, true), realtime.send($1, $2, $4, true)' using '{}'::jsonb, 'cambio', 'tier:' || p, 'tierlists';
  end if;
exception when others then raise warning 'tierlists: %', sqlerrm; -- un aviso no estropea nunca un voto
end $$;
create function public.tier_oye(t text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and (t = 'tierlists' or exists (select 1 from public.tier_plantillas k where 'tier:' || k.id = t and public.tier_ve(k.id)))
$$;
do $do$ begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy "avisos de las tier lists" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select public.tier_oye((select realtime.topic()))))$p$;
  end if;
end $do$;
-- Crear, cambiar o borrar la plantilla (y lo que hace Moderacion) avisa solo.
create function public.tier_plantilla_cambia() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.tier_avisa(coalesce(new.id, old.id));
  if tg_op = 'DELETE' then delete from public.tier_avisado a where a.plantilla_id = old.id; end if;
  return null;
end $$;
create trigger difunde after insert or update or delete on public.tier_plantillas for each row execute function public.tier_plantilla_cambia();

-- Guarda mi version. Solo se escriben los votos que cambian y no se bloquea la plantilla: cada persona espera, como mucho, a si misma.
create or replace function public.tier_version_guardar(p uuid, v jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare yo uuid := auth.uid(); n integer;
begin
  if not public.tier_ve(p) or public.tier_cerrada(p) then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('voto' || p || yo, 0));
  for i in 1..3 loop
    begin
      with nuevo as materialized (
        select distinct on (e.id) e.id as e, n.id as n, a.ordinality::integer as o from jsonb_each(v) t
          join public.tier_niveles n on n.plantilla_id = p and n.id::text = t.key
          cross join lateral jsonb_array_elements_text(t.value) with ordinality a
          join public.tier_elementos e on e.plantilla_id = p and e.id::text = a.value order by e.id, n.orden, a.ordinality),
      fuera as (delete from public.tier_votos x where x.plantilla_id = p and x.usuario_id = yo and x.elemento_id not in (select q.e from nuevo q) returning 1),
      pon as (insert into public.tier_votos as x (usuario_id, plantilla_id, elemento_id, nivel_id, orden) select yo, p, q.e, q.n, q.o from nuevo q
        on conflict (usuario_id, elemento_id) do update set nivel_id = excluded.nivel_id, orden = excluded.orden
          where (x.nivel_id, x.orden) is distinct from (excluded.nivel_id, excluded.orden) returning 1)
      select (select count(*) from fuera) + (select count(*) from pon) into n;
      exit;
    exception when foreign_key_violation then if i = 3 then raise; end if; -- acaban de quitar uno de los elementos: otra vez, sin el
    end;
  end loop;
  if n > 0 and public.tier_enviada(p) then perform public.tier_avisa(p); end if;
  return true;
end $$;
create or replace function public.tier_enviar(p uuid, v jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if not public.tier_version_guardar(p, v) then raise exception 'Esta tier list ya está cerrada.'; end if;
  if exists (select 1 from public.tier_elementos e where e.plantilla_id = p and not exists (select 1 from public.tier_votos x where x.elemento_id = e.id and x.usuario_id = auth.uid())) then
    raise exception 'Aún te quedan elementos sin colocar.';
  end if;
  insert into public.tier_envios (plantilla_id, usuario_id) values (p, auth.uid()) on conflict do nothing;
  perform public.tier_avisa(p);
end $$;

-- 3. Anadir, quitar y recuperar ------------------------------------------------------------------------------------------------------
create table public.tier_papelera (
  id uuid primary key, -- el del elemento
  plantilla_id uuid not null references public.tier_plantillas (id) on delete cascade,
  elemento jsonb not null, votos jsonb not null, comentarios uuid[] not null default '{}',
  borrado_por uuid references public.usuarios (id) on delete set null, borrado_en timestamptz not null default now());
create index on public.tier_papelera (plantilla_id);
create index on public.tier_papelera (borrado_por);
alter table public.tier_papelera enable row level security;
revoke all on public.tier_papelera from anon, authenticated;
grant all on public.tier_papelera to service_role;
-- Se quite por donde se quite (la lista, Editar o Moderacion). Si se borra la tier list entera, no.
create function public.tier_a_la_papelera() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.tier_plantillas t where t.id = old.plantilla_id) then
    insert into public.tier_papelera (id, plantilla_id, elemento, votos, comentarios, borrado_por) values (old.id, old.plantilla_id, to_jsonb(old),
      (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from public.tier_votos v where v.elemento_id = old.id),
      array(select c.id from public.tier_comentarios c where c.elemento_id = old.id), (select u.id from public.usuarios u where u.id = auth.uid()))
    on conflict (id) do update set elemento = excluded.elemento, votos = excluded.votos, comentarios = excluded.comentarios, borrado_por = excluded.borrado_por, borrado_en = now();
  end if;
  return old;
end $$;
create trigger papelera before delete on public.tier_elementos for each row execute function public.tier_a_la_papelera();

-- clave: el id que ya le ha puesto el movil. Repetir la peticion no lo repite, y tampoco lo devuelve si mientras tanto lo han quitado.
create or replace function public.tier_poner_elementos(p uuid, l jsonb, ordenar boolean) returns void language plpgsql security definer set search_path = '' as $$
declare x jsonb; k integer; n integer; v_nombre text; u uuid; c uuid;
begin
  if jsonb_typeof(coalesce(l, '[]')) <> 'array' then raise exception 'Los elementos no son válidos.'; end if;
  select coalesce(max(orden), -1) into n from public.tier_elementos where plantilla_id = p;
  for x, k in select a.value, a.ordinality::integer - 1 from jsonb_array_elements(coalesce(l, '[]')) with ordinality a loop
    v_nombre := btrim(coalesce(x ->> 'nombre', ''));
    u := (x ->> 'usuario')::uuid; c := (x ->> 'clave')::uuid;
    if char_length(v_nombre) > 40 then raise exception 'El nombre de un elemento tiene 40 letras como mucho.'; end if;
    if v_nombre = '' and u is null and nullif(x ->> 'foto_url', '') is null then raise exception 'Cada elemento necesita una foto o un nombre.'; end if;
    if x ->> 'id' is not null then
      update public.tier_elementos set nombre = v_nombre, foto_url = nullif(x ->> 'foto_url', ''), orden = case when ordenar then k else orden end
        where id = (x ->> 'id')::uuid and plantilla_id = p;
    elsif c is null or not exists (select 1 from public.tier_papelera b where b.id = c) then
      insert into public.tier_elementos (id, plantilla_id, nombre, foto_url, usuario_id, autor, orden)
        values (coalesce(c, gen_random_uuid()), p, v_nombre, case when u is null then nullif(x ->> 'foto_url', '') end,
          (select id from public.usuarios where id = u), auth.uid(), case when ordenar then k else n + 1 + k end)
        on conflict do nothing;
    end if;
  end loop;
  if (select count(*) from public.tier_elementos where plantilla_id = p) > 200 then raise exception 'Como mucho, 200 elementos.'; end if;
end $$;
-- Al anadir y quitar solo esperan entre si quienes anaden o quitan en la misma tier list, y lo que dura escribirlo. Votar no espera.
create function public.tier_turno(p uuid) returns void language sql set search_path = '' as $$ select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('elementos' || p, 0)) $$;

drop function public.tier_anadir(uuid, jsonb);
create function public.tier_anadir(p uuid, elementos jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare claves uuid[];
begin
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if not public.tier_gestiona(p) and not (select t.abierta from public.tier_plantillas t where t.id = p) then
    raise exception 'Solo quien la creó puede añadir elementos.' using errcode = '42501';
  end if;
  if public.tier_cerrada(p) then raise exception 'Esta tier list ya está cerrada.'; end if;
  if jsonb_typeof(elementos) is distinct from 'array' then raise exception 'Los elementos no son válidos.'; end if;
  claves := array(select (x ->> 'clave')::uuid from jsonb_array_elements(elementos) x where x ->> 'clave' is not null);
  perform public.tier_turno(p);
  perform public.tier_poner_elementos(p, (select jsonb_agg(x - 'id') from jsonb_array_elements(elementos) x), false);
  perform public.tier_avisa(p);
  return (select coalesce(jsonb_agg(public.tier_elemento_ver(e) order by e.orden, e.creado_en, e.id), '[]') from public.tier_elementos e where e.plantilla_id = p and e.id = any (claves));
end $$;

-- Cuantos votos se perderian al quitar esos elementos. Solo a quien los puede quitar.
create function public.tier_elementos_votos(p uuid, l uuid[]) returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.tier_votos v join public.tier_elementos e on e.id = v.elemento_id
    where e.plantilla_id = p and e.id = any (l) and public.tier_ve(p) and (e.autor = auth.uid() or public.tier_gestiona(p))
$$;
drop function public.tier_elemento_borrar(uuid);
-- Devuelve cuantos votos llevaba, o null si ya no estaba.
create function public.tier_elemento_borrar(e uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare k public.tier_elementos;
begin
  select * into k from public.tier_elementos where id = e;
  if not found or not public.tier_ve(k.plantilla_id) then return null; end if;
  if k.autor is distinct from auth.uid() and not public.tier_gestiona(k.plantilla_id) then raise exception 'Solo quien lo añadió puede quitarlo.' using errcode = '42501'; end if;
  perform public.tier_turno(k.plantilla_id);
  perform 1 from public.tier_elementos where id = e for update;
  if not found then return null; end if;
  if not public.tier_gestiona(k.plantilla_id) and public.tier_votado(e) then raise exception 'Ya lo ha votado alguien: solo puede quitarlo quien creó la tier list.' using errcode = '42501'; end if;
  if (select count(*) from public.tier_elementos where plantilla_id = k.plantilla_id) <= 2 then raise exception 'Tiene que haber al menos dos elementos.'; end if;
  delete from public.tier_elementos where id = e;
  perform public.tier_avisa(k.plantilla_id);
  return (select jsonb_array_length(b.votos) from public.tier_papelera b where b.id = e);
end $$;

-- Devuelve cuantos votos ha recuperado y cuantos no (de quien ya no esta en la app o de una tier que ya no existe).
create function public.tier_papelera_sacar(e uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.tier_papelera; x public.tier_elementos; n integer;
begin
  select * into b from public.tier_papelera where id = e;
  if not found then raise exception 'Ese elemento ya no se puede recuperar.'; end if;
  perform public.tier_turno(b.plantilla_id);
  delete from public.tier_papelera where id = e returning * into b;
  if not found then raise exception 'Ese elemento ya no se puede recuperar.'; end if;
  if (select count(*) from public.tier_elementos where plantilla_id = b.plantilla_id) >= 200 then raise exception 'Como mucho, 200 elementos.'; end if;
  x := jsonb_populate_record(null::public.tier_elementos, b.elemento);
  if exists (select 1 from public.tier_elementos y where y.plantilla_id = b.plantilla_id and y.usuario_id = x.usuario_id) then raise exception 'Esa persona ya está otra vez en la tier list.'; end if;
  if x.usuario_id is not null and not exists (select 1 from public.usuarios u where u.id = x.usuario_id) then x.usuario_id := null; end if;
  if not exists (select 1 from public.usuarios u where u.id = x.autor) then x.autor := null; end if;
  insert into public.tier_elementos select x.*;
  insert into public.tier_votos select v.* from jsonb_populate_recordset(null::public.tier_votos, b.votos) v
    join public.usuarios u on u.id = v.usuario_id join public.tier_niveles t on t.id = v.nivel_id and t.plantilla_id = v.plantilla_id on conflict do nothing;
  get diagnostics n = row_count;
  update public.tier_comentarios c set elemento_id = e where c.id = any (b.comentarios) and not c.borrado and c.elemento_id is null;
  perform public.tier_avisa(b.plantilla_id);
  return jsonb_build_object('votos', n, 'perdidos', jsonb_array_length(b.votos) - n);
end $$;
-- Deshacer: quien lo acaba de quitar, durante dos minutos (el boton dura unos segundos).
create function public.tier_elemento_deshacer(e uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.tier_papelera b where b.id = e and b.borrado_por = auth.uid() and b.borrado_en > now() - interval '2 minutes' and public.tier_ve(b.plantilla_id)) then
    raise exception 'Ya no se puede deshacer.';
  end if;
  return public.tier_papelera_sacar(e);
end $$;
-- El admin, durante 7 dias.
create function public.tier_papelera_recuperar(e uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if not exists (select 1 from public.tier_papelera b where b.id = e and b.borrado_en > now() - interval '7 days') then raise exception 'Ese elemento ya no se puede recuperar.'; end if;
  return public.tier_papelera_sacar(e);
end $$;
create function public.tier_papelera_lista() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.elemento ->> 'nombre', 'foto_url', b.elemento ->> 'foto_url', 'usuario', b.elemento ->> 'usuario_id', 'lista', t.titulo,
      'votos', jsonb_array_length(b.votos), 'por', b.borrado_por, 'en', b.borrado_en, 'hasta', b.borrado_en + interval '7 days') order by b.borrado_en desc, b.id), '[]')
    from public.tier_papelera b join public.tier_plantillas t on t.id = b.plantilla_id where b.borrado_en > now() - interval '7 days');
end $$;
create function public.tier_papelera_vaciar() returns void language sql security definer set search_path = '' as $$ delete from public.tier_papelera where borrado_en <= now() - interval '7 days' $$;
do $do$ begin
  if to_regclass('cron.job') is not null then execute $q$select cron.schedule('tier-papelera', '23 4 * * *', 'select public.tier_papelera_vaciar()')$q$; end if;
end $do$;

-- Comentar y "me gusta" tampoco tocan la plantilla.
create or replace function public.tier_gusta(c uuid, si boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_p uuid;
begin
  select plantilla_id into v_p from public.tier_comentarios where id = c and not borrado;
  if v_p is null or not public.tier_ve_comentarios(v_p) then raise exception 'Ese comentario ya no existe.'; end if;
  if si then insert into public.tier_gustos values (c, auth.uid()) on conflict do nothing;
  else delete from public.tier_gustos where comentario_id = c and usuario_id = auth.uid(); end if;
  perform public.tier_avisa(v_p);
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
  insert into public.tier_comentarios (plantilla_id, autor, texto, imagen_url, padre, elemento_id, responde)
    values (p, auth.uid(), t, imagen, raiz, (select e.id from public.tier_elementos e where e.id = elemento and e.plantilla_id = p),
      (select c.autor from public.tier_comentarios c where c.id = padre));
  perform public.tier_avisa(p);
  perform public.tier_avisar_comentario(p, t, raiz, padre);
end $function$;

create or replace function public.una_copia(k text, zona text) returns jsonb language plpgsql stable set search_path = '' as $$
declare m text[] := regexp_match(k, '^(cuentas|tierlists2|coinciden|contador|lote|bote|tier|partida|encuestas)-([0-9a-z-]{1,40})$'); c public.contadores;
begin
  case k
    when 'gente' then return (select coalesce(jsonb_agg(to_jsonb(u) order by u.id), '[]') from public.usuarios u);
    when 'contadores' then return public.contadores_todo();
    when 'porras' then return public.porras_todo();
    when 'encuestas' then return public.encuestas_lista();
    when 'cuentas' then return public.cuentas_resumen();
    when 'tierlists2' then return public.tier_resumen();
    when 'piques' then return jsonb_build_object('juegos', (select coalesce(jsonb_agg(to_jsonb(j) order by j.creado_en, j.id), '[]') from public.piques_juegos j),
      'duelos', (select coalesce(jsonb_agg(to_jsonb(d) order by d.creado_en, d.id), '[]') from public.piques_duelos d));
    when 'capsulas' then return jsonb_build_object(
      'capsulas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'autor', x.autor, 'para', x.para, 'creado_en', x.creado_en, 'abre', x.abre, 'abierta_en', x.abierta_en, 'abierta_por', x.abierta_por) order by x.abre, x.id), '[]') from public.capsulas x),
      'abiertas', (select coalesce(jsonb_object_agg(a.capsula, a.abierta_en), '{}') from public.capsulas_aperturas a),
      'mudas', (select coalesce(jsonb_agg(s.capsula order by s.capsula), '[]') from public.capsulas_sin_aviso s),
      'max', (select a.max_anos from public.capsulas_ajustes a where a.id = 1));
    when 'capsulas-dentro' then return (select coalesce(jsonb_agg(to_jsonb(x) order by x.capsula), '[]') from public.capsulas_contenido x);
    when 'azar-listas' then return (select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object('miembros', (select coalesce(jsonb_agg(w.usuario_id order by w.usuario_id), '[]') from public.azar_listas_miembros w where w.lista_id = l.id)) order by l.nombre, l.id), '[]') from public.azar_listas l);
    -- Las noches acabadas se guardan en el movil; las que se estan jugando, no.
    when 'bingo', 'bingo-abiertas' then return (select coalesce(jsonb_agg(to_jsonb(p) - 'n' order by p.creada_en desc, p.id), '[]') from (
      select b.id, b.nombre, b.creador, b.lado, b.jugadores, b.marcas, b.premios, b.estado, b.creada_en, b.terminada_en from public.bingo_partidas b order by b.creada_en desc, b.id limit 60) p where (p.estado = 'abierta') = (k = 'bingo-abiertas'));
    when 'bingo-ideas' then return public.bingo_frases();
    when 'juegos' then return public.juegos_totales();
    when 'juegos-salas' then return public.juegos_salas_abiertas();
    else null;
  end case;
  case m[1]
    when 'cuentas' then return public.cuentas_detalle(m[2]::uuid);
    when 'tierlists2' then return public.tier_detalle(m[2]::uuid);
    when 'encuestas' then return public.encuestas_lista(least(m[2]::integer, 1000));
    when 'tier' then return public.tier_ver(m[2]::uuid);
    when 'partida' then return (select to_jsonb(b) from public.bingo_partidas b where b.id = m[2]::uuid);
    when 'coinciden' then return public.tier_coincidencias(m[2]::uuid);
    when 'contador' then
      select * into c from public.contadores x where x.id = m[2]::uuid;
      if not found then return null; end if;
      return jsonb_build_object('entradas', (select coalesce(jsonb_agg(to_jsonb(e) order by e.creado_en desc), '[]') from (select * from public.contador_entradas z where z.contador_id = c.id order by z.creado_en desc limit 6) e),
        'est', case when c.tipo = 'contador' then public.contador_estadisticas(c.id, zona) end,
        'rachas', case when c.tipo = 'tiempo' then (select coalesce(jsonb_agg(to_jsonb(e) order by e.creado_en desc), '[]') from public.contador_entradas e where e.contador_id = c.id and e.tipo = 'reinicio') end);
    when 'bote' then return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto, 'tono', e.tono, 'extra', e.extra, 'creado_en', e.creado_en, 'apartada_en', e.apartada_en) order by e.creado_en desc, e.id), '[]')
      from public.juegos_entradas e where e.bote = m[2] and e.autor = auth.uid());
    when 'lote' then return public.juegos_lote_vale(m[2]);
    else raise exception 'Algo ha fallado. Prueba otra vez.';
  end case;
end $$;

revoke execute on function public.copia_trozos(jsonb, jsonb), public.tier_cuentan(uuid), public.tier_ver(uuid), public.tier_elemento_ver(public.tier_elementos), public.tier_avisa(uuid), public.tier_oye(text),
  public.tier_plantilla_cambia(), public.tier_a_la_papelera(), public.tier_turno(uuid), public.tier_anadir(uuid, jsonb), public.tier_elementos_votos(uuid, uuid[]), public.tier_elemento_borrar(uuid),
  public.tier_papelera_sacar(uuid), public.tier_elemento_deshacer(uuid), public.tier_papelera_recuperar(uuid), public.tier_papelera_lista(), public.tier_papelera_vaciar() from public, anon, authenticated;
grant execute on function public.copia_trozos(jsonb, jsonb), public.tier_ver(uuid), public.tier_oye(text), public.tier_anadir(uuid, jsonb), public.tier_elementos_votos(uuid, uuid[]), public.tier_elemento_borrar(uuid),
  public.tier_elemento_deshacer(uuid), public.tier_papelera_recuperar(uuid), public.tier_papelera_lista() to authenticated;
