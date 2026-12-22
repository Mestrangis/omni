-- La misma regla en todo lo que se comparte, y sumar sin cobertura.
--   grupo: los de ahora y quien entre despues, tambien lo anterior. personas: lista cerrada (y quien lo creo).
--   Al quitar a alguien deja de verlo, pero lo suyo se queda guardado y sigue contando.

-- 1. Porras ----------------------------------------------------------------------------------------------------------
-- A quien se avisa de una porra: a quien la ve, menos a quien entro despues y ni ha apostado ni se le ha anadido a mano.
create function public.porra_avisables(p uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(u.id), '{}') from public.porras k join public.usuarios u on u.id = any (public.porra_gente(k.id))
  where k.id = p and (k.visibilidad = 'personas' or u.creado_en <= k.creado_en or u.id = k.creador or u.id = any (k.apostadores))
$$;

-- Se puede quitar a quien ya ha apostado: su apuesta sigue ahi y sigue jugando.
create or replace function public.porras_editar_gente(p uuid, d jsonb, borrar_apuestas boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := public.porras_editar_datos(p, d, borrar_apuestas);
  v_creador uuid;
  v_gente uuid[];
begin
  if r ->> 'estado' is distinct from 'guardada' or not d ? 'visibilidad' then return r; end if;
  if d ->> 'visibilidad' = 'grupo' then
    delete from public.porra_miembros m where m.porra_id = p;
  elsif d ->> 'visibilidad' = 'personas' then
    select k.creador into v_creador from public.porras k where k.id = p;
    select coalesce(array_agg(u.id), '{}') into v_gente from public.usuarios u
      where u.id::text in (select jsonb_array_elements_text(coalesce(d -> 'miembros', '[]'))) and u.id is distinct from v_creador
        and (u.activo or exists (select 1 from public.porra_miembros m where m.porra_id = p and m.usuario_id = u.id));
    if cardinality(v_gente) = 0 then raise exception 'Elige al menos a otra persona.'; end if;
    delete from public.porra_miembros m where m.porra_id = p and m.usuario_id <> all (v_gente);
    insert into public.porra_miembros (porra_id, usuario_id) select p, x from unnest(v_gente) x on conflict do nothing;
  else raise exception 'Elige quién participa.'; end if;
  update public.porras k set visibilidad = d ->> 'visibilidad' where k.id = p;
  return r;
end $$;

create or replace function public.porras_editar(p uuid, d jsonb, borrar_apuestas boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare antes uuid[] := public.porra_gente(p); r jsonb := public.porras_editar_gente(p, d, borrar_apuestas); k public.porras;
begin
  if r ->> 'estado' = 'guardada' then
    perform public.porras_poner_datos(p, d -> 'opciones_datos');
    if d ->> 'color' is not null then update public.porras set color = d ->> 'color' where id = p; end if;
    delete from public.avisos v where v.origen = p and v.usuario <> all (public.porra_gente(p)); -- a quien se ha quitado
    select * into k from public.porras where id = p;
    if k.estado = 'abierta' and k.cierre > now() then
      perform public.avisar(array(select u from unnest(public.porra_gente(p)) u where u <> all (antes)), 'porras-nueva', k.pregunta,
        'Ya puedes ver esta porra. Haz tu apuesta.', '#/porras/' || p, p);
    end if;
  end if;
  return r;
end $$;

-- 2. Tier lists ------------------------------------------------------------------------------------------------------
-- La version de quien ya no la ve sigue contando en el resultado del grupo.
create function public.tier_cuenta(p uuid, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.tier_puede(p, u) or exists (select 1 from public.tier_envios s join public.usuarios x on x.id = s.usuario_id and x.activo
    where s.plantilla_id = p and s.usuario_id = u)
$$;

-- 3. Cambiar solo un trozo de las funciones largas ---------------------------------------------------------------------
do $$
declare c record; def text;
begin
  for c in select * from (values
    ('public.tier_grupo(uuid)', 'public.tier_puede(p, v.usuario_id)', 'public.tier_cuenta(p, v.usuario_id)'),
    ('public.tier_detalle(uuid)', 'public.tier_puede(p, ', 'public.tier_cuenta(p, '),
    ('public.tier_resumen()', 'public.tier_puede(t.id, ', 'public.tier_cuenta(t.id, '),
    ('public.porra_dar_resultado(public.porras, numeric, date, integer, boolean)', 'public.avisar(public.porra_gente(k.id)', 'public.avisar(public.porra_avisables(k.id)'),
    ('public.avisos_reloj()', 'unnest(public.porra_gente(k.id))', 'unnest(public.porra_avisables(k.id))'),
    ('public.avisos_reloj()', 'join public.cartas x on x.creado_en > desde', 'join public.cartas x on x.creado_en > desde and x.creado_en > u.creado_en'),
    -- El rato final de una porra y su resultado: solo si es de cuando ya estaba, si aposto o si se le ha anadido.
    ('public.novedades_mias()', 'where public.porra_ve(p.id) and ((p.estado',
      'where public.porra_ve(p.id) and (p.visibilidad = ''personas'' or p.creado_en >= yo.creado_en or yo.id = any (p.apostadores)) and ((p.estado'),
    ('public.novedades_mias()', 'and (c.para is null or yo.id = any (c.para))', 'and ((c.para is null and c.creado_en >= yo.creado_en) or yo.id = any (c.para))'),
    ('public.capsulas_avisar()', '(u.id = c.autor or c.para is null or u.id = any (c.para))', '(u.id = c.autor or (c.para is null and u.creado_en <= c.creado_en) or u.id = any (c.para))'),
    -- En una competicion la lista dice quien la ve; sumar, solo los participantes.
    ('public.guardar_contador(jsonb, jsonb)', 'select v_id, (m ->> ''usuario_id'')::uuid, m ->> ''permiso'' from',
      'select v_id, (m ->> ''usuario_id'')::uuid, case when (select k.tipo from public.contadores k where k.id = v_id) = ''competicion'' then ''ver'' else m ->> ''permiso'' end from'),
    -- Un +1 que llega con retraso no "adelanta" a nadie en una noche ya terminada.
    ('public.entradas_avisar()', 'if k.tipo = ''competicion'' then', 'if k.tipo = ''competicion'' and coalesce(new.periodo_fin > now(), true) then')
  ) as x(f, viejo, nuevo) loop
    def := pg_get_functiondef(c.f::regprocedure);
    if position(c.viejo in def) = 0 then raise exception 'No esta lo que habia que cambiar en %: %', c.f, c.viejo; end if;
    execute replace(def, c.viejo, c.nuevo);
  end loop;
end $$;

-- 4. Capsulas: quien la dejo puede cambiar para quien es. Las aperturas y los votos se quedan. ------------------------
create function public.capsula_para(c uuid, personas uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.capsulas; gente uuid[]; nuevos uuid[];
begin
  select * into x from public.capsulas where id = c and autor = auth.uid() and public.es_miembro() for update;
  if not found then raise exception 'Solo puede cambiarlo quien la dejó.'; end if;
  if personas is not null then
    gente := array(select distinct u.id from public.usuarios u where u.id = any (personas) and (u.activo or u.id = any (coalesce(x.para, '{}'))));
    if cardinality(gente) = 0 then raise exception 'Elige para quién es.'; end if;
  end if;
  update public.capsulas k set para = gente, cambios = k.cambios + 1 where k.id = c;
  delete from public.avisos v where v.origen = c and v.usuario <> x.autor and gente is not null and v.usuario <> all (gente);
  if x.avisada and x.para is not null then
    nuevos := array(select u.id from public.usuarios u where (gente is null or u.id = any (gente)) and u.id <> all (x.para) and u.id <> x.autor
      and not exists (select 1 from public.capsulas_aperturas s where s.capsula = c and s.usuario = u.id));
    perform public.avisar(nuevos, 'capsulas-abre', 'Ya puedes ver una cápsula de ' || public.cuentas_nombre(x.autor), 'Ya es también para ti y se puede abrir.', '#/capsulas/' || c, c);
  end if;
end $$;

-- 5. Listas de Azar: tambien para personas concretas -------------------------------------------------------------------
create table public.azar_listas_miembros (
  lista_id uuid not null references public.azar_listas (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  primary key (lista_id, usuario_id)
);
create index on public.azar_listas_miembros (usuario_id);
alter table public.azar_listas_miembros enable row level security;
alter table public.azar_listas drop constraint azar_listas_visibilidad_check;
alter table public.azar_listas add constraint azar_listas_visibilidad_check check (visibilidad in ('privado', 'grupo', 'personas'));

create function public.azar_lista_ve(l uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and exists (select 1 from public.azar_listas k where k.id = l and (k.creador = auth.uid() or k.visibilidad = 'grupo'
    or (k.visibilidad = 'personas' and exists (select 1 from public.azar_listas_miembros m where m.lista_id = l and m.usuario_id = auth.uid()))))
$$;
-- La primera parte no pasa por la funcion: asi se puede leer la fila recien creada.
alter policy "ver listas" on public.azar_listas using ((visibilidad = 'grupo' and (select public.es_miembro())) or creador = (select auth.uid()) or (visibilidad = 'personas' and public.azar_lista_ve(id)));
create policy "ver con quien se comparte" on public.azar_listas_miembros for select to authenticated using (public.azar_lista_ve(lista_id));
revoke all on public.azar_listas_miembros from anon, authenticated;
grant select on public.azar_listas_miembros to authenticated;
grant all on public.azar_listas_miembros to service_role;
alter publication supabase_realtime add table public.azar_listas_miembros;

create function public.azar_lista_guardar(d jsonb, miembros uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (d ->> 'id')::uuid; v_vis text := d ->> 'visibilidad'; v_creador uuid := auth.uid();
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if v_vis is null or v_vis not in ('privado', 'grupo', 'personas') then raise exception 'Elige quién la ve.'; end if;
  select creador into v_creador from public.azar_listas where id = v_id for update;
  if found then
    if v_creador is distinct from auth.uid() then raise exception 'Solo quien la creó puede cambiarla.' using errcode = '42501'; end if;
    update public.azar_listas set nombre = d ->> 'nombre', visibilidad = v_vis, opciones = d -> 'opciones' where id = v_id;
  else
    v_creador := auth.uid();
    insert into public.azar_listas (id, creador, nombre, visibilidad, opciones) values (coalesce(v_id, gen_random_uuid()), v_creador, d ->> 'nombre', v_vis, d -> 'opciones') returning id into v_id;
  end if;
  delete from public.azar_listas_miembros m where m.lista_id = v_id and (v_vis <> 'personas' or m.usuario_id <> all (miembros));
  if v_vis = 'personas' then
    insert into public.azar_listas_miembros (lista_id, usuario_id) select v_id, u.id from public.usuarios u
      where u.id = any (miembros) and u.id <> v_creador and u.activo on conflict do nothing;
    if not exists (select 1 from public.azar_listas_miembros m where m.lista_id = v_id) then raise exception 'Elige al menos a otra persona.'; end if;
  end if;
  return v_id;
end $$;

-- 6. Sumar sin cobertura ----------------------------------------------------------------------------------------------
-- El movil guarda el +1 y lo manda cuando puede. "hace" son los milisegundos desde que se pulso: asi da igual que el reloj
-- del movil vaya mal. "id" lo pone el movil: si se repite el envio, no se suma otra vez. Lo usan la app y los widgets.
-- Error PU048: han pasado mas de 48 horas. P0001: no se puede sumar ahi. En los dos casos no hay que reintentarlo.
create function public.contador_sumar(c uuid, id uuid, hace bigint default 0, nota text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare k public.contadores; e public.contador_entradas; t timestamptz;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  select * into k from public.contadores x where x.id = c for update;
  select * into e from public.contador_entradas x where x.id = id;
  if found then
    if e.autor is distinct from auth.uid() or e.contador_id <> c or e.tipo <> 'suma' then raise exception 'Ese +1 no se puede apuntar.'; end if;
    return to_jsonb(e);
  end if;
  if k.id is null or not public.contador_ve(c) then raise exception 'Ese marcador ya no existe o no está compartido contigo.'; end if;
  if not ((k.tipo = 'contador' and public.contador_suma(c)) or (k.tipo = 'competicion'
      and exists (select 1 from public.contador_participantes p where p.contador_id = c and p.usuario_id = auth.uid()))) then
    raise exception 'Ya no puedes sumar en este marcador.';
  end if;
  if hace > 48 * 3600000::bigint then raise exception 'Han pasado más de 48 horas.' using errcode = 'PU048'; end if;
  t := greatest(clock_timestamp() - greatest(coalesce(hace, 0), 0) * interval '1 millisecond', k.creado_en);
  insert into public.contador_entradas (id, contador_id, tipo, texto, para, creado_en, anotado_en)
    values (id, c, 'suma', case when (public.castigo_de(auth.uid(), 'contadores')).usuario is null then left(btrim(nota), 500) end,
      case when k.tipo = 'competicion' then auth.uid() end, t, clock_timestamp())
    returning * into e;
  return to_jsonb(e);
end $$;

-- anotado_en no lo puede escribir nadie desde fuera: si viene puesto, creado_en es la hora en que se pulso.
create or replace function public.entradas_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.contadores; delta integer := 0; suyo integer;
begin
  new.autor := auth.uid();
  new.texto := nullif(btrim(new.texto), '');
  select * into c from public.contadores where id = new.contador_id for update;
  if not found then raise exception 'No existe el marcador'; end if;
  if new.tarde then new.anotado_en := clock_timestamp();
  elsif new.anotado_en is null then new.creado_en := clock_timestamp(); end if;
  if new.anotado_en is not null then
    -- Dos a la misma hora se separan un poco: el orden de la cuenta va por creado_en.
    while exists (select 1 from public.contador_entradas where contador_id = c.id and creado_en = new.creado_en) loop
      new.creado_en := new.creado_en + interval '1 millisecond';
    end loop;
  end if;

  if c.tipo = 'competicion' then
    -- Solo se suma; para corregir se quita un +1 (asi la noche y el historico siempre cuadran).
    if new.tipo not in ('suma', 'nota') then raise exception 'En una competicion solo se suma; para corregir, quita un +1'; end if;
    new.para := coalesce(new.para, new.autor);
    if new.para is distinct from new.autor and c.creador is distinct from new.autor then
      raise exception 'Solo puedes sumarte a ti.' using errcode = '42501';
    end if;
    if new.tipo = 'nota' then
      if new.texto is null and new.imagen_url is null then raise exception 'La nota esta vacia'; end if;
    else
      if not exists (select 1 from public.contador_participantes where contador_id = c.id and usuario_id = new.para) then
        raise exception 'No participa en esta competicion.' using errcode = '42501';
      end if;
      delta := 1;
      if new.anotado_en is not null then
        select count(*)::integer + 1 into new.valor from public.contador_entradas
          where contador_id = c.id and para = new.para and tipo = 'suma' and creado_en < new.creado_en;
        update public.contador_entradas set valor = valor + 1
          where contador_id = c.id and para = new.para and creado_en > new.creado_en and valor is not null;
      else
        select count(*)::integer + 1 into new.valor from public.contador_entradas
          where contador_id = c.id and para = new.para and tipo = 'suma';
      end if;
      if not new.tarde then
        new.periodo := public.competicion_periodo(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.creado_en);
        new.periodo_fin := public.competicion_fin(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.periodo);
      end if;
    end if;
    update public.contadores set valor = c.valor + delta, ultima_en = greatest(c.ultima_en, new.creado_en) where id = c.id;
    return new;
  end if;
  new.para := null;

  if new.tipo in ('suma', 'resta') then
    if c.tipo <> 'contador' then raise exception 'Solo se suma en los contadores'; end if;
    delta := case new.tipo when 'suma' then 1 else -1 end;
    if c.valor + delta < 0 then raise exception 'El contador ya esta a cero'; end if;
    new.valor := c.valor + delta;
    if new.anotado_en is not null then
      -- Ha llegado con retraso: va en su sitio y los de despues suben uno.
      select new.valor - coalesce(sum(case tipo when 'suma' then 1 when 'resta' then -1 else 0 end), 0) into new.valor
        from public.contador_entradas where contador_id = c.id and creado_en > new.creado_en;
      update public.contador_entradas set valor = valor + delta where contador_id = c.id and creado_en > new.creado_en and valor is not null;
    end if;
  elsif new.tipo = 'reinicio' then
    if c.tipo <> 'tiempo' then raise exception 'Solo se reinicia el tiempo'; end if;
    if c.desde > new.creado_en then raise exception 'La racha aun no ha empezado'; end if;
    new.racha_desde := c.desde;
    new.racha_segundos := floor(extract(epoch from new.creado_en - c.desde));
    new.es_record := new.racha_segundos > coalesce(c.record_segundos, -1);
    c.desde := new.creado_en;
    c.record_segundos := greatest(coalesce(c.record_segundos, 0), new.racha_segundos);
  else
    if new.texto is null and new.imagen_url is null then raise exception 'La nota esta vacia'; end if;
  end if;

  update public.contadores set valor = c.valor + delta, desde = c.desde,
    record_segundos = c.record_segundos, ultima_en = greatest(ultima_en, new.creado_en) where id = c.id;
  return new;
end $$;

-- 7. Permisos ----------------------------------------------------------------------------------------------------------
revoke execute on function public.porra_avisables(uuid), public.tier_cuenta(uuid, uuid), public.capsula_para(uuid, uuid[]), public.azar_lista_ve(uuid),
  public.azar_lista_guardar(jsonb, uuid[]), public.contador_sumar(uuid, uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.capsula_para(uuid, uuid[]), public.azar_lista_ve(uuid), public.azar_lista_guardar(jsonb, uuid[]),
  public.contador_sumar(uuid, uuid, bigint, text) to authenticated;
notify pgrst, 'reload schema';
