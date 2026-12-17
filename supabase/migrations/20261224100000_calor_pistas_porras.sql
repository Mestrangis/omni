-- Tanda: fuera la actividad; Descubrir sin limite de busquedas y con barra de frio/caliente; pistas que rotan
-- cada pocas horas; editar y borrar porras.

-- ACTIVIDAD ================================================================
-- Ya no hay feed: fuera las vistas, la funcion y los resultados publicados de Azar (no los usa nada mas).
drop function public.cartas_actividad(integer);
drop view public.porras_actividad;
drop view public.contadores_actividad;
alter publication supabase_realtime drop table public.azar_resultados;
drop table public.azar_resultados;

-- BUSQUEDAS SIN LIMITE =====================================================
drop table public.carta_busquedas;
alter table public.cartas_ajustes drop column busquedas;
create or replace function public.cartas_quedan(u uuid) returns jsonb
language sql stable set search_path = '' as $$ select '{}'::jsonb $$;

create or replace function public.cartas_admin_ajustes(d jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  update public.cartas_ajustes set palabras = (d ->> 'palabras')::integer, pistas = (d ->> 'pistas')::integer,
    antiguedad = (d ->> 'antiguedad')::integer, rotacion = (d ->> 'rotacion')::integer where id = 1;
end $$;

-- Lo que acierta un texto en las cartas que no tiene quien busca: claves completas por carta.
create or replace function public.cartas_aciertos_de(yo uuid, escrito text[])
returns table (carta uuid, n integer, hacen_falta integer)
language sql stable security definer set search_path = '' as $$
  select c.id, count(distinct v.clave)::integer, c.claves_necesarias
  from public.cartas c join public.carta_variantes v on v.carta_id = c.id
  where not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = yo)
    and public.cartas_contiene(escrito, v.palabras)
  group by c.id
$$;

create or replace function public.cartas_revelar(texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  aj public.cartas_ajustes;
  escrito text[] := public.cartas_palabras(left(texto, 300));
  elegida public.cartas; parciales jsonb; nueva boolean := false;
begin
  select * into aj from public.cartas_ajustes;
  if cardinality(escrito) = 0 then raise exception 'Escribe alguna palabra.'; end if;
  if cardinality(escrito) > aj.palabras then raise exception 'Como mucho, % palabras por búsqueda.', aj.palabras; end if;
  perform pg_advisory_xact_lock(73121, hashtext(yo::text)); -- una busqueda a la vez por persona

  create temp table if not exists cartas_aciertos (carta uuid, n integer, hacen_falta integer) on commit delete rows;
  truncate pg_temp.cartas_aciertos;
  insert into pg_temp.cartas_aciertos select * from public.cartas_aciertos_de(yo, escrito);

  select c.* into elegida from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta
    where a.n >= a.hacen_falta order by random() limit 1;
  if elegida.id is not null then
    -- Bloquea la carta: si dos personas la aciertan a la vez, solo una es la primera.
    select * into elegida from public.cartas where id = elegida.id for update;
    if elegida.id is null then raise exception 'Esa carta acaba de desaparecer. Prueba otra vez.'; end if;
    insert into public.carta_coleccion (usuario, carta_id, origen) values (yo, elegida.id, 'descubierta')
      on conflict do nothing;
    if elegida.descubierta_en is null then
      update public.cartas set descubierta_por = yo, descubierta_en = now() where id = elegida.id returning * into elegida;
      if elegida.comunitaria then
        nueva := true;
        insert into public.carta_coleccion (usuario, carta_id, origen, de)
          select id, elegida.id, 'comunitaria', yo from public.usuarios on conflict do nothing;
      end if;
    end if;
    return jsonb_build_object('resultado', 'carta', 'desbloqueada', nueva,
      'carta', public.cartas_ficha(elegida) || jsonb_build_object('origen', 'descubierta', 'de', null, 'conseguida_en', now()));
  end if;

  insert into public.carta_casi as k (usuario, carta_id, aciertos, palabras)
    select yo, carta, n, btrim(left(texto, 300)) from pg_temp.cartas_aciertos
    on conflict (usuario, carta_id) do update
      set aciertos = excluded.aciertos, palabras = excluded.palabras, creado_en = now()
      where excluded.aciertos >= k.aciertos;
  select jsonb_agg(jsonb_build_object('id', c.id, 'rareza', c.rareza, 'aciertos', a.n, 'necesarias', a.hacen_falta)
    order by a.n::numeric / a.hacen_falta desc, c.id) into parciales
    from pg_temp.cartas_aciertos a join public.cartas c on c.id = a.carta;
  return case when parciales is null then jsonb_build_object('resultado', 'nada')
    else jsonb_build_object('resultado', 'casi', 'parciales', parciales) end;
end $$;

-- FRIO / CALIENTE ==========================================================
-- Solo tres datos y nada de ninguna carta: el nivel (de 0 a 1, a saltos de 0,05), si hay alguna clave completa
-- acertada y si hay una carta entera. La palabra a medio escribir solo cuenta por sus tres primeras letras
-- y siempre lo mismo, para que no se pueda sacar una clave letra a letra.
create or replace function public.cartas_calor(texto text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  escrito text[] := public.cartas_palabras(left(texto, 300));
  ultima text; mejor numeric := 0; empieza boolean := false; nivel numeric;
begin
  if cardinality(escrito) = 0 then return jsonb_build_object('nivel', 0, 'claves', false, 'segura', false); end if;
  if cardinality(escrito) > (select palabras from public.cartas_ajustes) then
    return jsonb_build_object('nivel', 0, 'claves', false, 'segura', false, 'sobran', true);
  end if;
  select coalesce(max(least(1, n::numeric / hacen_falta)), 0) into mejor from public.cartas_aciertos_de(yo, escrito);
  -- La palabra que se esta escribiendo (sin espacio detras), si tiene al menos 3 letras.
  ultima := escrito[cardinality(escrito)];
  if mejor < 1 and texto !~ '\s$' and ultima ~ '^[a-z]{3,}' then
    empieza := exists (select 1 from public.carta_variantes v join public.cartas c on c.id = v.carta_id
      where not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = yo)
        and exists (select 1 from unnest(v.palabras) w where char_length(w) >= 3 and left(w, 3) = left(ultima, 3)));
  end if;
  nivel := case when mejor >= 1 then 1 else least(0.95, mejor * 0.8 + case when empieza then 0.15 else 0 end) end;
  return jsonb_build_object('nivel', round(nivel * 20) / 20, 'claves', mejor > 0, 'segura', mejor >= 1);
end $$;

-- PISTAS QUE ROTAN =========================================================
-- Una tanda nueva cada "rotacion" horas, contando desde las 12:00 (hora de Espana). Con 24, cada dia a mediodia.
alter table public.cartas_ajustes add column rotacion integer not null default 24 check (rotacion between 1 and 168);
alter table public.cartas_ajustes alter column antiguedad set default 3;
update public.cartas_ajustes set antiguedad = 3 where id = 1;

alter table public.carta_pistas rename column semana to turno;
alter table public.carta_pistas alter column turno type timestamptz using (turno::timestamp + interval '12 hours') at time zone 'Europe/Madrid';

drop function public.cartas_semana();
create function public.cartas_turno() returns timestamptz
language sql stable set search_path = '' as $$
  select (b + floor(extract(epoch from (now() at time zone 'Europe/Madrid') - b) / (h * 3600)) * make_interval(hours => h))
    at time zone 'Europe/Madrid'
  from (select timestamp '2026-01-01 12:00' b, (select rotacion from public.cartas_ajustes) h) x
$$;

-- Si ya hay tanda para este turno no hace nada. Una palabra por carta; mejor las que aun no han salido.
create or replace function public.cartas_publicar_pistas() returns void
language plpgsql security definer set search_path = '' as $$
declare aj public.cartas_ajustes; t timestamptz := public.cartas_turno();
begin
  perform pg_advisory_xact_lock(73122);
  if exists (select 1 from public.carta_pistas where turno = t) then return; end if;
  select * into aj from public.cartas_ajustes;
  insert into public.carta_pistas (turno, carta_id, palabra)
    select t, carta_id, texto from (
      select distinct on (v.carta_id) v.carta_id, v.texto,
        exists (select 1 from public.carta_pistas p where p.carta_id = v.carta_id and public.cartas_palabras(p.palabra) = v.palabras) salio
      from public.carta_variantes v join public.cartas c on c.id = v.carta_id
      where c.descubierta_en is null and c.creado_en <= now() - make_interval(days => aj.antiguedad)
      order by v.carta_id,
        exists (select 1 from public.carta_pistas p where p.carta_id = v.carta_id and public.cartas_palabras(p.palabra) = v.palabras),
        (cardinality(v.palabras) > 1), random()) una_por_carta
    order by salio, random() limit aj.pistas;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('cartas-pistas'); exception when others then null; end;
    -- Cada 5 minutos: si ya hay tanda para el turno, no hace nada.
    perform cron.schedule('cartas-pistas', '*/5 * * * *', 'select public.cartas_publicar_pistas()');
  end if;
end $$;

-- El tablon tambien publica la tanda si aun no esta (por si el cron va con retraso).
drop function public.cartas_tablon();
create function public.cartas_tablon() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo(); admin boolean := public.es_admin(); t timestamptz;
begin
  perform public.cartas_publicar_pistas();
  t := public.cartas_turno();
  -- Ni rastro de a que carta pertenece cada palabra.
  return jsonb_build_object('turno', t, 'rotacion', (select rotacion from public.cartas_ajustes),
    'proxima', t + make_interval(hours => (select rotacion from public.cartas_ajustes)), 'pistas', (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'turno', p.turno, 'palabra', p.palabra,
        'descubierta', c.descubierta_en is not null, 'por', c.descubierta_por,
        'avisada', exists (select 1 from public.carta_avisos a where a.pista_id = p.id and a.usuario = yo))
      || case when admin then jsonb_build_object('dias', extract(day from now() - c.creado_en),
        'avisos', case when p.revisada then 0 else (select count(*) from public.carta_avisos a where a.pista_id = p.id) end)
        else '{}' end
      order by p.turno desc, p.id), '[]')
    from (select * from public.carta_pistas order by turno desc limit 200) p join public.cartas c on c.id = p.carta_id));
end $$;

create or replace function public.cartas_admin() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cartas_soy_admin();
  return jsonb_build_object(
    'reglas', (select to_jsonb(a) - 'id' from public.cartas_ajustes a),
    'sospechosas', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'palabra', p.palabra, 'avisos', n,
        'dias', extract(day from now() - c.creado_en)) order by n desc, p.turno desc), '[]')
      from (select pista_id, count(*) n from public.carta_avisos group by pista_id) a
      join public.carta_pistas p on p.id = a.pista_id and not p.revisada join public.cartas c on c.id = p.carta_id),
    'castigos', (select coalesce(jsonb_agg(jsonb_build_object('usuario', usuario, 'hasta', hasta, 'palabra', palabra) order by hasta), '[]')
      from public.carta_castigos where hasta > now()));
end $$;

do $$
declare f record;
begin
  for f in select oid::regprocedure firma, proname from pg_proc
    where pronamespace = 'public'::regnamespace and (proname like 'carta\_%' or proname like 'cartas\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname in ('cartas_estado', 'cartas_guardar', 'cartas_para_editar', 'cartas_borrar', 'cartas_quien_tiene', 'cartas_regalar',
      'cartas_revelar', 'cartas_calor', 'cartas_tablon', 'cartas_avisar', 'cartas_creadas', 'cartas_admin', 'cartas_admin_ajustes',
      'cartas_admin_ver', 'cartas_admin_castigar', 'cartas_admin_levantar', 'cartas_admin_borrar', 'cartas_admin_ignorar') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

-- PORRAS: EDITAR Y BORRAR ===================================================
-- Quien la creo o el admin. Pregunta, descripcion e imagen siempre; el cierre mientras siga abierta.
-- Cambiar el tipo o las opciones solo si nadie ha apostado; si hay apuestas, sin "borrar_apuestas" devuelve
-- { estado: 'hay_apuestas', apuestas } para que la app pida confirmacion, y con el se borran.
create function public.porras_editar(p uuid, d jsonb, borrar_apuestas boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.porras;
  v_tipo text := coalesce(d ->> 'tipo', '');
  v_ops text[] := '{}';
  v_cierre timestamptz := (d ->> 'cierre')::timestamptz;
  abierta boolean;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo quien la creó o el admin puede editarla.' using errcode = '42501';
  end if;
  abierta := k.estado = 'abierta' and k.cierre > now();
  if char_length(btrim(coalesce(d ->> 'pregunta', ''))) < 3 then raise exception 'Escribe la pregunta.'; end if;
  if v_tipo = '' then v_tipo := k.tipo; end if;
  if v_tipo not in ('numero', 'fecha', 'opcion') then raise exception 'Elige el tipo de respuesta.'; end if;
  if v_tipo = 'opcion' then
    if d ? 'opciones' then
      select coalesce(array_agg(t order by n), '{}') into v_ops from (
        select btrim(x) as t, min(n) as n from jsonb_array_elements_text(d -> 'opciones') with ordinality as o(x, n)
        where btrim(x) <> '' group by btrim(x)) s;
    else v_ops := k.opciones; end if;
    if cardinality(v_ops) not between 2 and 12 then raise exception 'Pon entre 2 y 12 opciones distintas.'; end if;
    if exists (select 1 from unnest(v_ops) t where char_length(t) > 60) then raise exception 'Cada opción, 60 letras como mucho.'; end if;
  end if;
  if v_tipo <> k.tipo or v_ops is distinct from k.opciones then
    if not abierta then raise exception 'La porra ya ha cerrado: el tipo de respuesta y las opciones ya no se pueden cambiar.'; end if;
    if k.apuestas > 0 then
      if not coalesce(borrar_apuestas, false) then return jsonb_build_object('estado', 'hay_apuestas', 'apuestas', k.apuestas); end if;
      delete from public.porra_apuestas where porra_id = p;
    end if;
  end if;
  if v_cierre is not null and v_cierre is distinct from k.cierre then
    if not abierta then raise exception 'La porra ya ha cerrado: la fecha límite ya no se puede cambiar.'; end if;
    if v_cierre < now() + interval '1 minute' then raise exception 'La fecha límite tiene que ser futura.'; end if;
  else v_cierre := k.cierre; end if;
  update public.porras set pregunta = btrim(d ->> 'pregunta'), descripcion = btrim(coalesce(d ->> 'descripcion', '')),
    imagen_url = nullif(d ->> 'imagen_url', ''), tipo = v_tipo, opciones = v_ops, cierre = v_cierre,
    apuestas = (select count(*) from public.porra_apuestas where porra_id = p)
  where id = p;
  return jsonb_build_object('estado', 'guardada');
end $$;

-- Borrar en cualquier estado: se va con sus apuestas y deja de contar en el Cuadro de honor.
create function public.porras_borrar(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.porras;
begin
  select * into k from public.porras where id = p for update;
  if not found or not public.porra_ve(p) then raise exception 'Esta porra no existe o no es para ti.'; end if;
  if k.creador is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo quien la creó o el admin puede borrarla.' using errcode = '42501';
  end if;
  delete from public.porras where id = p;
end $$;

revoke execute on function public.porras_editar(uuid, jsonb, boolean), public.porras_borrar(uuid) from public, anon;
grant execute on function public.porras_editar(uuid, jsonb, boolean), public.porras_borrar(uuid) to authenticated;

-- TUTORIAL DE CARTAS =======================================================
-- Las pistas ya no salen los lunes. Se cambia el texto original y el vigente solo si nadie lo ha editado.
update public.tutoriales set
  pantallas = case when pantallas = defecto then replace(pantallas::text, 'Cada lunes salen palabras sueltas', 'Cada día salen palabras sueltas')::jsonb else pantallas end,
  defecto = replace(defecto::text, 'Cada lunes salen palabras sueltas', 'Cada día salen palabras sueltas')::jsonb
where id = 'cartas';
