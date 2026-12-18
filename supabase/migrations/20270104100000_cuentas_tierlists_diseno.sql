-- CUENTAS: como se ha pagado y archivar ======================================
alter table public.cuentas_pagos add column metodo text check (metodo in ('bizum', 'efectivo', 'transferencia', 'otro')); -- null: los de antes
-- Archivar es de cada uno: los demas lo siguen viendo donde estaba.
alter table public.cuentas_miembros add column archivado boolean not null default false;

-- Un cambio en las cuentas lo devuelve a la lista de todos: no puede quedar una deuda escondida.
create function public.cuentas_desarchivar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cuentas_miembros set archivado = false where grupo_id = coalesce(new.grupo_id, old.grupo_id) and archivado;
  return null;
end $$;
create trigger desarchivar after insert or update or delete on public.cuentas_gastos for each row execute function public.cuentas_desarchivar();
create trigger desarchivar after delete on public.cuentas_pagos for each row execute function public.cuentas_desarchivar();

create function public.cuentas_archivar(g uuid, si boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cuentas_ve(g) then raise exception 'Este grupo no existe o no estás en él.'; end if;
  perform 1 from public.cuentas_grupos where id = g for update;
  if si and exists (select 1 from public.cuentas_saldos(g) s where s.saldo <> 0) then raise exception 'Aún quedan cuentas sin saldar.'; end if;
  update public.cuentas_miembros set archivado = si where grupo_id = g and usuario_id = auth.uid();
end $$;

create or replace function public.cuentas_resumen() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(k) || jsonb_build_object(
      'total', (select coalesce(sum(importe), 0) from public.cuentas_gastos where grupo_id = k.id),
      'gastos', (select count(*) from public.cuentas_gastos where grupo_id = k.id),
      'ultimo', greatest((select max(creado_en) from public.cuentas_gastos where grupo_id = k.id), (select max(creado_en) from public.cuentas_pagos where grupo_id = k.id)),
      'archivado', (select archivado from public.cuentas_miembros where grupo_id = k.id and usuario_id = auth.uid()),
      'saldos', (select jsonb_agg(to_jsonb(s)) from public.cuentas_saldos(k.id) s)) order by k.cambiado_en desc), '[]')
  from public.cuentas_grupos k where public.cuentas_ve(k.id)
$$;

-- Igual que antes, con el metodo. El importe puede ser menor que la deuda, nunca mayor.
drop function public.cuentas_pagar(uuid, uuid, uuid, integer);
create function public.cuentas_pagar(g uuid, de uuid, a uuid, importe integer, metodo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare yo uuid := auth.uid(); grupo text; s_de bigint; s_a bigint; v_id uuid; como text;
begin
  select k.nombre into grupo from public.cuentas_grupos k where k.id = g for update;
  if grupo is null or not public.cuentas_ve(g) then raise exception 'Este grupo no existe o no estás en él.'; end if;
  if yo is distinct from de and yo is distinct from a then raise exception 'Solo puede marcarlo quien paga o quien recibe.' using errcode = '42501'; end if;
  if metodo is not null and metodo not in ('bizum', 'efectivo', 'transferencia', 'otro') then raise exception 'Elige cómo se ha pagado.'; end if;
  select s.saldo into s_de from public.cuentas_saldos(g) s where s.usuario = de;
  select s.saldo into s_a from public.cuentas_saldos(g) s where s.usuario = a;
  if importe is null or importe < 1 or s_de is null or s_a is null or importe > least(-s_de, s_a) then
    raise exception 'Las cuentas han cambiado: revisa cómo saldar.';
  end if;
  insert into public.cuentas_pagos (grupo_id, de, a, importe, por, metodo) values (g, de, a, importe, yo, metodo) returning id into v_id;
  update public.cuentas_grupos set cambiado_en = now() where id = g;
  como := case metodo when 'bizum' then ' por Bizum' when 'efectivo' then ' en efectivo' when 'transferencia' then ' por transferencia' else '' end;
  perform public.avisar(array[de, a], 'cuentas-pago', grupo,
    case when yo = de then public.cuentas_nombre(yo) || ' ha marcado que te ha pagado ' || public.cuentas_euros(importe)
      else public.cuentas_nombre(yo) || ' ha marcado que ha recibido tus ' || public.cuentas_euros(importe) end || como, '#/cuentas/' || g, g, v_id);
  return v_id;
end $$;

-- TIER LISTS: cierre, versiones enviadas, quien ve las de los demas y comentarios ============
alter table public.tier_plantillas add column cierra_en timestamptz,
  add column ver_otros text not null default 'votar' check (ver_otros in ('votar', 'cierre', 'siempre')),
  add constraint cierre_con_fecha check (ver_otros <> 'cierre' or cierra_en is not null);
alter table public.tier_niveles add column descripcion text check (char_length(descripcion) <= 60);
-- Una version cuenta (y la ven los demas) desde que se envia. Despues se puede seguir cambiando.
create table public.tier_envios (
  plantilla_id uuid not null references public.tier_plantillas (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  enviado_en timestamptz not null default now(),
  primary key (plantilla_id, usuario_id)
);
-- Las que ya estaban completas pasan a enviadas.
insert into public.tier_envios (plantilla_id, usuario_id)
  select v.plantilla_id, v.usuario_id from public.tier_votos v group by 1, 2
  having count(*) = (select count(*) from public.tier_elementos e where e.plantilla_id = v.plantilla_id);

alter table public.tier_comentarios alter column texto drop not null, drop constraint tier_comentarios_texto_check,
  add column imagen_url text check (imagen_url ~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$'),
  add column padre uuid references public.tier_comentarios (id) on delete cascade,
  add column elemento_id uuid references public.tier_elementos (id) on delete set null,
  add column borrado boolean not null default false, -- borrado, pero con respuestas de otros debajo
  add constraint tier_comentarios_texto_check check (char_length(texto) <= 1000),
  add constraint tier_comentarios_algo_check check (borrado or imagen_url is not null or char_length(btrim(coalesce(texto, ''))) > 0);
create index on public.tier_comentarios (padre);
create index on public.tier_comentarios (elemento_id);
create table public.tier_gustos (
  comentario_id uuid not null references public.tier_comentarios (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  primary key (comentario_id, usuario_id)
);
alter table public.tier_envios enable row level security;
alter table public.tier_gustos enable row level security;
revoke all on public.tier_envios, public.tier_gustos from anon, authenticated;
grant all on public.tier_envios, public.tier_gustos to service_role;

-- Polemico: la desviacion tipica pasa de 1,25 (se cambia en el panel de admin).
alter table public.ajustes alter column tier_polemico type numeric(4, 2), alter column tier_polemico set default 1.25;
update public.ajustes set tier_polemico = 1.25;

create function public.tier_cerrada(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.tier_plantillas where id = p and cierra_en <= now()) $$;
create function public.tier_enviada(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.tier_envios where plantilla_id = p and usuario_id = auth.uid()) $$;
-- Si ya puedo ver las versiones de los demas y la del grupo. Al cerrar se ve todo, sea cual sea el ajuste.
create function public.tier_ve_resto(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.tier_ve(p) and (public.tier_cerrada(p) or exists (select 1 from public.tier_plantillas t where t.id = p
    and (t.ver_otros = 'siempre' or (t.ver_otros = 'votar' and public.tier_enviada(p)))))
$$;
-- Los comentarios, siempre despues de votar (o cuando ya esta cerrada).
create function public.tier_ve_comentarios(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public.tier_ve(p) and (public.tier_enviada(p) or public.tier_cerrada(p)) $$;

create or replace function public.tier_grupo(p uuid)
returns table (elemento uuid, votos integer, media numeric, puntos integer, nivel uuid, desviacion numeric, polemico boolean)
language sql stable security definer set search_path = '' as $$
  with n as (select id, row_number() over (order by orden desc, id desc)::integer as vale from public.tier_niveles where plantilla_id = p),
  m as (select v.elemento_id as e, count(*)::integer as c, avg(n.vale) as a, stddev_pop(n.vale) as d
    from public.tier_votos v join n on n.id = v.nivel_id join public.tier_envios s on s.plantilla_id = p and s.usuario_id = v.usuario_id
    where v.plantilla_id = p and public.tier_puede(p, v.usuario_id) group by v.elemento_id)
  select m.e, m.c, round(m.a, 4), round(m.a)::integer, n.id, round(m.d, 4),
    round(m.d, 4) > (select tier_polemico from public.ajustes where id = 1)
  from m join n on n.vale = round(m.a) where public.tier_ve_resto(p)
$$;

create or replace function public.tier_resumen() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) - 'cambiado_en' || jsonb_build_object(
      'elementos', (select count(*) from public.tier_elementos where plantilla_id = t.id),
      'votaron', (select count(*) from public.tier_envios s where s.plantilla_id = t.id and public.tier_puede(t.id, s.usuario_id)),
      'votantes', (select count(*) from public.usuarios u where public.tier_puede(t.id, u.id)),
      'enviada', public.tier_enviada(t.id),
      'mios', (select count(*) from public.tier_votos v where v.plantilla_id = t.id and v.usuario_id = auth.uid()),
      'comentarios', (select count(*) from public.tier_comentarios c where c.plantilla_id = t.id and not c.borrado),
      -- Para la miniatura: las tiers y cuantos elementos he puesto en cada una.
      'niveles', (select jsonb_agg(jsonb_build_object('color', n.color, 'n', (select count(*) from public.tier_votos v where v.nivel_id = n.id and v.usuario_id = auth.uid())) order by n.orden, n.id)
        from public.tier_niveles n where n.plantilla_id = t.id)) order by t.creado_en desc), '[]')
  from public.tier_plantillas t where public.tier_ve(t.id)
$$;

create or replace function public.tier_detalle(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.tier_ve(p) then (select to_jsonb(t) - 'cambiado_en' from public.tier_plantillas t where t.id = p) || jsonb_build_object(
    'miembros', (select coalesce(jsonb_agg(usuario_id order by usuario_id), '[]') from public.tier_miembros where plantilla_id = p),
    'votantes', (select coalesce(jsonb_agg(u.id order by u.id), '[]') from public.usuarios u where public.tier_puede(p, u.id)),
    'enviados', (select coalesce(jsonb_agg(s.usuario_id order by s.enviado_en, s.usuario_id), '[]') from public.tier_envios s where s.plantilla_id = p and public.tier_puede(p, s.usuario_id)),
    'limite', (select tier_polemico from public.ajustes where id = 1),
    've_resto', public.tier_ve_resto(p),
    've_comentarios', public.tier_ve_comentarios(p),
    'niveles', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'color', color, 'descripcion', descripcion) order by orden, id), '[]') from public.tier_niveles where plantilla_id = p),
    'elementos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'foto_url', foto_url, 'usuario', usuario_id, 'autor', autor) order by orden, creado_en, id), '[]')
      from public.tier_elementos where plantilla_id = p),
    -- Los mios siempre; los de los demas, solo enviados y cuando ya los puedo ver.
    'votos', (select coalesce(jsonb_agg(jsonb_build_object('u', v.usuario_id, 'e', v.elemento_id, 'n', v.nivel_id) order by v.usuario_id, v.orden, v.elemento_id), '[]')
      from public.tier_votos v where v.plantilla_id = p and (v.usuario_id = auth.uid() or (public.tier_ve_resto(p) and public.tier_puede(p, v.usuario_id)
        and exists (select 1 from public.tier_envios s where s.plantilla_id = p and s.usuario_id = v.usuario_id)))),
    'grupo', (select coalesce(jsonb_agg(to_jsonb(g) order by g.media desc, g.votos desc, g.elemento), '[]') from public.tier_grupo(p) g),
    'comentarios_n', (select count(*) from public.tier_comentarios where plantilla_id = p and not borrado),
    'comentarios', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'autor', c.autor, 'texto', c.texto, 'imagen_url', c.imagen_url, 'padre', c.padre, 'elemento', c.elemento_id,
        'borrado', c.borrado, 'creado_en', c.creado_en, 'gustos', (select count(*) from public.tier_gustos k where k.comentario_id = c.id),
        'me_gusta', exists (select 1 from public.tier_gustos k where k.comentario_id = c.id and k.usuario_id = auth.uid())) order by c.creado_en, c.id), '[]')
      from public.tier_comentarios c where c.plantilla_id = p and public.tier_ve_comentarios(p))) end
$$;

-- Como antes, mas: cierra_en, ver_otros y la descripcion de cada tier. Lo que no venga al cambiarla se queda como estaba.
create or replace function public.tier_guardar(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid(); p uuid := (d ->> 'id')::uuid; v_titulo text := btrim(coalesce(d ->> 'titulo', ''));
  v_vis text := coalesce(d ->> 'visibilidad', 'grupo'); v_abierta boolean := coalesce((d ->> 'abierta')::boolean, false);
  v_desc text := nullif(btrim(coalesce(d ->> 'descripcion', '')), '');
  v_cierra timestamptz := (d ->> 'cierra_en')::timestamptz; v_ver text := d ->> 'ver_otros';
  antes uuid[] := '{}'; ahora uuid[]; quedan uuid[] := '{}'; x jsonb; k integer; v_id uuid; v_creador uuid := yo;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if char_length(v_titulo) not between 2 and 80 then raise exception 'Ponle un título.'; end if;
  if char_length(v_desc) > 500 then raise exception 'La descripción es demasiado larga.'; end if;
  if v_vis not in ('grupo', 'personas') then raise exception 'La visibilidad no es válida.'; end if;
  if coalesce(jsonb_typeof(d -> 'niveles'), '') <> 'array' or jsonb_array_length(d -> 'niveles') not between 2 and 12 then raise exception 'Tiene que haber entre 2 y 12 tiers.'; end if;
  if p is not null then
    select creador, case when d ? 'cierra_en' then v_cierra else cierra_en end, coalesce(v_ver, ver_otros) into v_creador, v_cierra, v_ver
      from public.tier_plantillas where id = p for update;
    if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
    if not public.tier_gestiona(p) then raise exception 'Solo quien la creó o el admin puede cambiarla.' using errcode = '42501'; end if;
  elsif v_cierra <= now() then raise exception 'La fecha de cierre ya ha pasado.';
  end if;
  v_ver := coalesce(v_ver, 'votar');
  if v_ver not in ('votar', 'cierre', 'siempre') then raise exception 'La visibilidad no es válida.'; end if;
  if v_ver = 'cierre' and v_cierra is null then raise exception 'Para que se vea al cerrar, pon una fecha de cierre.'; end if;
  if p is null then
    insert into public.tier_plantillas (creador, titulo, descripcion, visibilidad, abierta, cierra_en, ver_otros)
      values (yo, v_titulo, v_desc, v_vis, v_abierta, v_cierra, v_ver) returning id into p;
  else
    select coalesce(array_agg(id), '{}') into antes from public.usuarios where public.tier_puede(p, id);
    update public.tier_plantillas set titulo = v_titulo, descripcion = v_desc, visibilidad = v_vis, abierta = v_abierta, cierra_en = v_cierra, ver_otros = v_ver, cambiado_en = now() where id = p;
    delete from public.tier_miembros where plantilla_id = p;
  end if;
  if v_vis = 'personas' then
    insert into public.tier_miembros (plantilla_id, usuario_id) select p, u.id from public.usuarios u
      where u.id in (select m::uuid from jsonb_array_elements_text(coalesce(d -> 'miembros', '[]')) m) and u.id is distinct from v_creador;
    if not exists (select 1 from public.tier_miembros where plantilla_id = p) then raise exception 'Elige al menos a otra persona.'; end if;
  end if;

  for x, k in select a.value, a.ordinality::integer - 1 from jsonb_array_elements(d -> 'niveles') with ordinality a loop
    if char_length(btrim(coalesce(x ->> 'nombre', ''))) not between 1 and 20 then raise exception 'Cada tier necesita un nombre de 20 letras como mucho.'; end if;
    if char_length(x ->> 'descripcion') > 60 then raise exception 'La descripción de una tier es demasiado larga.'; end if;
    v_id := null;
    if x ->> 'id' is not null then
      update public.tier_niveles set nombre = btrim(x ->> 'nombre'), color = x ->> 'color', orden = k,
          descripcion = case when x ? 'descripcion' then nullif(btrim(x ->> 'descripcion'), '') else descripcion end
        where id = (x ->> 'id')::uuid and plantilla_id = p returning id into v_id;
    end if;
    if v_id is null then
      insert into public.tier_niveles (plantilla_id, nombre, color, orden, descripcion) values (p, btrim(x ->> 'nombre'), x ->> 'color', k, nullif(btrim(x ->> 'descripcion'), '')) returning id into v_id;
    end if;
    quedan := quedan || v_id;
  end loop;
  delete from public.tier_niveles where plantilla_id = p and id <> all (quedan); -- sus elementos pasan a "sin colocar"

  delete from public.tier_elementos where plantilla_id = p and id in (select q::uuid from jsonb_array_elements_text(coalesce(d -> 'quitar', '[]')) q);
  perform public.tier_poner_elementos(p, d -> 'elementos', true);
  if (select count(*) from public.tier_elementos where plantilla_id = p) < 2 then raise exception 'Pon al menos dos elementos.'; end if;

  select coalesce(array_agg(id), '{}') into ahora from public.usuarios where public.tier_puede(p, id);
  delete from public.avisos where origen = p and usuario <> all (ahora);
  perform public.avisar(array(select u from unnest(ahora) u where u <> all (antes)), 'tierlists-nueva', v_titulo,
    case when d ->> 'id' is null then public.cuentas_nombre(yo) || ' ha creado esta tier list. Haz tu versión.' else 'Ya puedes ver esta tier list y hacer tu versión.' end,
    '#/tierlists/' || p, p);
  return p;
end $$;

create or replace function public.tier_anadir(p uuid, elementos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.tier_plantillas where id = p for update;
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if not public.tier_gestiona(p) and not (select t.abierta from public.tier_plantillas t where t.id = p) then
    raise exception 'Solo quien la creó puede añadir elementos.' using errcode = '42501';
  end if;
  if public.tier_cerrada(p) then raise exception 'Esta tier list ya está cerrada.'; end if;
  perform public.tier_poner_elementos(p, (select jsonb_agg(x - 'id') from jsonb_array_elements(elementos) x), false);
  update public.tier_plantillas set cambiado_en = now() where id = p;
end $$;

-- false: ya no esta a mi alcance o ya se ha cerrado, y no se guarda nada. Los demas solo se enteran si ya la envie.
create or replace function public.tier_version_guardar(p uuid, v jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.tier_plantillas where id = p for update; -- en fila si llegan dos a la vez
  if not public.tier_ve(p) or public.tier_cerrada(p) then return false; end if;
  delete from public.tier_votos where plantilla_id = p and usuario_id = auth.uid();
  insert into public.tier_votos (usuario_id, plantilla_id, elemento_id, nivel_id, orden)
    select auth.uid(), p, e.id, n.id, a.ordinality from jsonb_each(v) t
      join public.tier_niveles n on n.plantilla_id = p and n.id::text = t.key
      cross join lateral jsonb_array_elements_text(t.value) with ordinality a
      join public.tier_elementos e on e.plantilla_id = p and e.id::text = a.value
    on conflict do nothing;
  if public.tier_enviada(p) then update public.tier_plantillas set cambiado_en = now() where id = p; end if;
  return true;
end $$;

-- Guarda la version y la envia: desde ahora cuenta en la del grupo.
create function public.tier_enviar(p uuid, v jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.tier_ve(p) then raise exception 'Esta tier list no existe o no es para ti.'; end if;
  if not public.tier_version_guardar(p, v) then raise exception 'Esta tier list ya está cerrada.'; end if;
  if exists (select 1 from public.tier_elementos e where e.plantilla_id = p and not exists (select 1 from public.tier_votos x where x.elemento_id = e.id and x.usuario_id = auth.uid())) then
    raise exception 'Aún te quedan elementos sin colocar.';
  end if;
  insert into public.tier_envios (plantilla_id, usuario_id) values (p, auth.uid()) on conflict do nothing;
  update public.tier_plantillas set cambiado_en = now() where id = p;
end $$;

drop function public.tier_comentar(uuid, text);
create function public.tier_comentar(p uuid, texto text, imagen text default null, padre uuid default null, elemento uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- Si tiene respuestas se vacia, para no borrar lo que han escrito otros; al irse la ultima, desaparece.
create or replace function public.tier_comentario_borrar(c uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.tier_comentarios;
begin
  select * into k from public.tier_comentarios where id = c;
  if not found or k.borrado or not public.tier_ve(k.plantilla_id) then return; end if;
  if k.autor is distinct from auth.uid() and not public.es_admin() then raise exception 'Solo puedes borrar tus comentarios.' using errcode = '42501'; end if;
  perform 1 from public.tier_plantillas where id = k.plantilla_id for update;
  if exists (select 1 from public.tier_comentarios where padre = c) then
    update public.tier_comentarios set borrado = true, autor = null, texto = null, imagen_url = null, elemento_id = null where id = c;
    delete from public.tier_gustos where comentario_id = c;
  else
    delete from public.tier_comentarios where id = c;
    delete from public.tier_comentarios x where x.id = k.padre and x.borrado and not exists (select 1 from public.tier_comentarios y where y.padre = x.id);
  end if;
  update public.tier_plantillas set cambiado_en = now() where id = k.plantilla_id;
end $$;

create function public.tier_gusta(c uuid, si boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_p uuid;
begin
  select plantilla_id into v_p from public.tier_comentarios where id = c and not borrado;
  if v_p is null or not public.tier_ve_comentarios(v_p) then raise exception 'Ese comentario ya no existe.'; end if;
  if si then insert into public.tier_gustos values (c, auth.uid()) on conflict do nothing;
  else delete from public.tier_gustos where comentario_id = c and usuario_id = auth.uid(); end if;
  update public.tier_plantillas set cambiado_en = now() where id = v_p;
end $$;

revoke execute on function public.cuentas_desarchivar(), public.cuentas_archivar(uuid, boolean), public.cuentas_pagar(uuid, uuid, uuid, integer, text),
  public.tier_cerrada(uuid), public.tier_enviada(uuid), public.tier_ve_resto(uuid), public.tier_ve_comentarios(uuid), public.tier_enviar(uuid, jsonb),
  public.tier_comentar(uuid, text, text, uuid, uuid), public.tier_gusta(uuid, boolean) from public, anon, authenticated;
grant execute on function public.cuentas_archivar(uuid, boolean), public.cuentas_pagar(uuid, uuid, uuid, integer, text), public.tier_enviar(uuid, jsonb),
  public.tier_comentar(uuid, text, text, uuid, uuid), public.tier_gusta(uuid, boolean) to authenticated;
