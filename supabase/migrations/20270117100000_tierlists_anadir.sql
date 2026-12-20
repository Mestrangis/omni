-- Tier lists: anadir elementos siendo otro usuario y elementos sin nombre.
-- Que los demas puedan anadir pasa a ser lo normal, tambien en las plantillas que ya habia; quien la creo lo puede quitar.
alter table public.tier_plantillas alter column abierta set default true;
update public.tier_plantillas set abierta = true where not abierta;

-- El nombre es opcional si hay foto (los que son alguien de la app guardan siempre su nombre).
alter table public.tier_elementos drop constraint tier_elementos_nombre_check;
alter table public.tier_elementos add constraint tier_elementos_nombre_check check (char_length(nombre) <= 40 and (btrim(nombre) <> '' or foto_url is not null));

-- Interna. Si lo ha colocado alguien que no es quien lo anadio.
create function public.tier_votado(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tier_votos v join public.tier_elementos k on k.id = v.elemento_id where k.id = e and v.usuario_id is distinct from k.autor)
$$;
revoke execute on function public.tier_votado(uuid) from public, anon, authenticated;

create or replace function public.tier_poner_elementos(p uuid, l jsonb, ordenar boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare x jsonb; k integer; n integer; v_nombre text; u uuid;
begin
  if jsonb_typeof(coalesce(l, '[]')) <> 'array' then raise exception 'Los elementos no son válidos.'; end if;
  select coalesce(max(orden), -1) into n from public.tier_elementos where plantilla_id = p;
  for x, k in select a.value, a.ordinality::integer - 1 from jsonb_array_elements(coalesce(l, '[]')) with ordinality a loop
    v_nombre := btrim(coalesce(x ->> 'nombre', ''));
    u := (x ->> 'usuario')::uuid;
    if char_length(v_nombre) > 40 then raise exception 'El nombre de un elemento tiene 40 letras como mucho.'; end if;
    if v_nombre = '' and u is null and nullif(x ->> 'foto_url', '') is null then raise exception 'Cada elemento necesita una foto o un nombre.'; end if;
    if x ->> 'id' is not null then
      update public.tier_elementos set nombre = v_nombre, foto_url = nullif(x ->> 'foto_url', ''), orden = case when ordenar then k else orden end
        where id = (x ->> 'id')::uuid and plantilla_id = p;
    else
      insert into public.tier_elementos (plantilla_id, nombre, foto_url, usuario_id, autor, orden)
        values (p, v_nombre, case when u is null then nullif(x ->> 'foto_url', '') end,
          (select id from public.usuarios where id = u), auth.uid(), case when ordenar then k else n + 1 + k end)
        on conflict (plantilla_id, usuario_id) do nothing;
    end if;
  end loop;
  if (select count(*) from public.tier_elementos where plantilla_id = p) > 200 then raise exception 'Como mucho, 200 elementos.'; end if;
end $$;

create or replace function public.tier_guardar(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid(); p uuid := (d ->> 'id')::uuid; v_titulo text := btrim(coalesce(d ->> 'titulo', ''));
  v_vis text := coalesce(d ->> 'visibilidad', 'grupo'); v_abierta boolean := coalesce((d ->> 'abierta')::boolean, true);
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
    'elementos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'foto_url', foto_url, 'usuario', usuario_id, 'autor', autor,
        -- Solo en los que he anadido yo: si ya lo ha colocado alguien mas, no lo puedo quitar.
        'votado', case when autor = auth.uid() then public.tier_votado(id) end) order by orden, creado_en, id), '[]')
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

-- Quitar un elemento suelto: quien gestiona la plantilla, cualquiera; quien lo anadio, el suyo mientras no lo haya colocado nadie mas.
create or replace function public.tier_elemento_borrar(e uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.tier_elementos;
begin
  select * into k from public.tier_elementos where id = e;
  if not found or not public.tier_ve(k.plantilla_id) then return; end if;
  perform 1 from public.tier_plantillas where id = k.plantilla_id for update;
  if k.autor is distinct from auth.uid() and not public.tier_gestiona(k.plantilla_id) then raise exception 'Solo quien lo añadió puede quitarlo.' using errcode = '42501'; end if;
  if not public.tier_gestiona(k.plantilla_id) and public.tier_votado(e) then raise exception 'Ya lo ha votado alguien: solo puede quitarlo quien creó la tier list o el admin.' using errcode = '42501'; end if;
  if (select count(*) from public.tier_elementos where plantilla_id = k.plantilla_id) <= 2 then raise exception 'Tiene que haber al menos dos elementos.'; end if;
  delete from public.tier_elementos where id = e;
  update public.tier_plantillas set cambiado_en = now() where id = k.plantilla_id;
end $$;
