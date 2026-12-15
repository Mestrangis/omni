-- Contadores: tipo "competicion". Varios participantes, cada uno con su cuenta; cada cual solo se suma a si mismo
-- (el creador y el admin pueden corregir a cualquiera). Periodos: noche (por defecto 18:00 a 08:00), dia o sin periodos.
-- Cada suma guarda su periodo al apuntarse, asi el historico (y quien gano cada noche) no cambia si luego se edita el horario.

alter table public.contadores drop constraint contadores_tipo_check;
alter table public.contadores add constraint contadores_tipo_check check (tipo in ('contador', 'tiempo', 'cuenta', 'competicion'));
alter table public.contadores
  add column abierta boolean not null default true,
  add column periodo text not null default 'noche' check (periodo in ('noche', 'dia', 'ninguno')),
  add column periodo_inicio integer not null default 1080 check (periodo_inicio between 0 and 1439),
  add column periodo_fin integer not null default 480 check (periodo_fin between 0 and 1439),
  add column zona text not null default 'Europe/Madrid' check (char_length(zona) between 1 and 60);
grant insert (abierta, periodo, periodo_inicio, periodo_fin, zona), update (abierta, periodo, periodo_inicio, periodo_fin, zona)
  on public.contadores to authenticated;

create table public.contador_participantes (
  contador_id uuid not null references public.contadores (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  unido_en timestamptz not null default now(),
  primary key (contador_id, usuario_id)
);
create index on public.contador_participantes (usuario_id);

alter table public.contador_entradas
  add column para uuid references public.usuarios (id) on delete set null,
  add column periodo date,
  add column periodo_fin timestamptz;
create index on public.contador_entradas (contador_id, para);
create index on public.contador_entradas (contador_id, periodo);
grant insert (para) on public.contador_entradas to authenticated;

-- Periodos --------------------------------------------------------------
-- Clave del periodo (el dia en que empieza) que contiene el instante t, o null si cae fuera (o no hay periodos).
-- "dia" es el dia natural; "noche" va de inicio a fin (minutos del dia), cruzando la medianoche si fin <= inicio.
create function public.competicion_periodo(modo text, inicio integer, fin integer, zona text, t timestamptz) returns date
language sql stable set search_path = '' as $$
  select case when modo = 'ninguno' then null
    when modo = 'dia' then (t at time zone zona)::date
    else (select case
        when inicio > fin then case when m >= inicio then d when m < fin then d - 1 end
        when inicio < fin then case when m >= inicio and m < fin then d end
        else case when m >= inicio then d else d - 1 end end
      from (select (t at time zone zona)::date d,
        (extract(hour from t at time zone zona) * 60 + extract(minute from t at time zone zona))::integer m) x)
  end
$$;
-- Cuando acaba el periodo que empieza el dia "clave".
create function public.competicion_fin(modo text, inicio integer, fin integer, zona text, clave date) returns timestamptz
language sql stable set search_path = '' as $$
  select case when clave is null or modo = 'ninguno' then null
    when modo = 'dia' then (clave + 1)::timestamp at time zone zona
    when inicio < fin then (clave::timestamp + make_interval(mins => fin)) at time zone zona
    else ((clave + 1)::timestamp + make_interval(mins => fin)) at time zone zona end
$$;
create function public.competicion_inicio(modo text, inicio integer, zona text, clave date) returns timestamptz
language sql stable set search_path = '' as $$
  select case when clave is null or modo = 'ninguno' then null
    when modo = 'dia' then clave::timestamp at time zone zona
    else (clave::timestamp + make_interval(mins => inicio)) at time zone zona end
$$;
-- El periodo "actual": el que esta en curso o, entre uno y otro, el ultimo que ha terminado.
create function public.competicion_actual(modo text, inicio integer, fin integer, zona text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare clave date; en_curso boolean := true;
begin
  if modo = 'ninguno' then return null; end if;
  clave := public.competicion_periodo(modo, inicio, fin, zona, now());
  if clave is null then
    en_curso := false;
    select public.competicion_periodo(modo, inicio, fin, zona, now() - make_interval(mins => g))
      into clave from generate_series(1, 1445, 5) g
      where public.competicion_periodo(modo, inicio, fin, zona, now() - make_interval(mins => g)) is not null
      order by g limit 1;
  end if;
  return jsonb_build_object('clave', clave, 'en_curso', en_curso,
    'desde', public.competicion_inicio(modo, inicio, zona, clave),
    'hasta', public.competicion_fin(modo, inicio, fin, zona, clave));
end $$;

-- Permisos --------------------------------------------------------------
-- Puede apuntar en la competicion: quien participa, quien la creo y el admin (si la ve).
create function public.contador_compite(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contadores k where k.id = c and k.tipo = 'competicion' and public.contador_ve(c)
    and (k.creador = auth.uid() or public.es_admin()
      or exists (select 1 from public.contador_participantes p where p.contador_id = c and p.usuario_id = auth.uid())))
$$;

alter table public.contador_participantes enable row level security;
create policy "ver participantes" on public.contador_participantes for select to authenticated
  using (public.contador_ve(contador_id));
create policy "unirse o apuntar participantes" on public.contador_participantes for insert to authenticated
  with check (public.contador_gestiona(contador_id) or (usuario_id = (select auth.uid()) and public.contador_ve(contador_id)
    and exists (select 1 from public.contadores k where k.id = contador_id and k.tipo = 'competicion' and k.abierta)));
create policy "salir o quitar participantes" on public.contador_participantes for delete to authenticated
  using (public.contador_gestiona(contador_id) or usuario_id = (select auth.uid()));
revoke all on public.contador_participantes from anon, authenticated;
grant select, delete on public.contador_participantes to authenticated;
grant insert (contador_id, usuario_id) on public.contador_participantes to authenticated;
grant all on public.contador_participantes to service_role;

drop policy "apuntar entradas" on public.contador_entradas;
create policy "apuntar entradas" on public.contador_entradas for insert to authenticated
  with check (autor = (select auth.uid()) and (public.contador_suma(contador_id) or public.contador_compite(contador_id)));
drop policy "deshacer entradas" on public.contador_entradas;
create policy "deshacer entradas" on public.contador_entradas for delete to authenticated
  using ((autor = (select auth.uid()) and (public.contador_suma(contador_id) or public.contador_compite(contador_id)))
    or public.contador_gestiona(contador_id));

-- Disparadores ----------------------------------------------------------
create or replace function public.contadores_antes() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.titulo := btrim(new.titulo);
  new.sujeto_texto := nullif(btrim(new.sujeto_texto), '');
  if tg_op = 'INSERT' then
    new.valor := new.valor_inicial;
  elsif new.valor_inicial <> old.valor_inicial then
    new.valor := old.valor + new.valor_inicial - old.valor_inicial;
  end if;
  if new.tipo = 'contador' and new.desde is null then
    new.desde := case tg_op when 'UPDATE' then coalesce(old.desde, new.creado_en) else new.creado_en end;
  end if;
  if new.tipo = 'competicion' then
    new.valor_inicial := 0;
    perform now() at time zone new.zona; -- zona horaria valida o error
  end if;
  new.actualizado_en := now();
  return new;
end $$;

create or replace function public.entradas_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.contadores; delta integer := 0; suyo integer;
begin
  new.autor := auth.uid();
  new.texto := nullif(btrim(new.texto), '');
  select * into c from public.contadores where id = new.contador_id for update;
  if not found then raise exception 'No existe el marcador'; end if;
  new.creado_en := clock_timestamp();

  if c.tipo = 'competicion' then
    -- Solo se suma; para corregir se quita un +1 (asi la noche y el historico siempre cuadran).
    if new.tipo not in ('suma', 'nota') then raise exception 'En una competicion solo se suma; para corregir, quita un +1'; end if;
    new.para := coalesce(new.para, new.autor);
    if new.para is distinct from new.autor and not (c.creador = new.autor or public.es_admin()) then
      raise exception 'Solo puedes sumarte a ti.' using errcode = '42501';
    end if;
    if new.tipo = 'nota' then
      if new.texto is null and new.imagen_url is null then raise exception 'La nota esta vacia'; end if;
    else
      if not exists (select 1 from public.contador_participantes where contador_id = c.id and usuario_id = new.para) then
        raise exception 'No participa en esta competicion.' using errcode = '42501';
      end if;
      delta := 1;
      select count(*)::integer + 1 into new.valor from public.contador_entradas
        where contador_id = c.id and para = new.para and tipo = 'suma';
      new.periodo := public.competicion_periodo(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.creado_en);
      new.periodo_fin := public.competicion_fin(c.periodo, c.periodo_inicio, c.periodo_fin, c.zona, new.periodo);
    end if;
    update public.contadores set valor = c.valor + delta, ultima_en = new.creado_en where id = c.id;
    return new;
  end if;
  new.para := null;

  if new.tipo in ('suma', 'resta') then
    if c.tipo <> 'contador' then raise exception 'Solo se suma en los contadores'; end if;
    delta := case new.tipo when 'suma' then 1 else -1 end;
    if c.valor + delta < 0 then raise exception 'El contador ya esta a cero'; end if;
    new.valor := c.valor + delta;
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
    record_segundos = c.record_segundos, ultima_en = new.creado_en where id = c.id;
  return new;
end $$;

create or replace function public.entradas_borrada() returns trigger
language plpgsql security definer set search_path = '' as $$
declare delta integer := 0;
begin
  perform 1 from public.contadores where id = old.contador_id for update;
  if not found then return null; end if; -- se esta borrando el marcador entero

  if old.tipo in ('suma', 'resta') then
    delta := case old.tipo when 'suma' then 1 else -1 end;
    -- En las competiciones cada participante lleva su propia cuenta.
    update public.contador_entradas set valor = valor - delta
      where contador_id = old.contador_id and creado_en > old.creado_en and valor is not null
        and (old.para is null or para = old.para);
  elsif old.tipo = 'reinicio' then
    if exists (select 1 from public.contador_entradas where contador_id = old.contador_id
        and tipo = 'reinicio' and creado_en > old.creado_en) then
      raise exception 'Solo se puede deshacer el ultimo reinicio';
    end if;
    update public.contadores set desde = old.racha_desde where id = old.contador_id;
  end if;

  update public.contadores set valor = valor - delta,
    record_segundos = (select max(racha_segundos) from public.contador_entradas where contador_id = old.contador_id),
    ultima_en = (select max(creado_en) from public.contador_entradas where contador_id = old.contador_id)
  where id = old.contador_id;
  return null;
end $$;

-- Guardar: tambien los ajustes de la competicion y sus participantes ("participantes": lista de ids, o null para no tocarlos).
create or replace function public.guardar_contador(d jsonb, miembros jsonb default '[]') returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid := (d ->> 'id')::uuid;
begin
  if exists (select 1 from public.contadores where id = v_id) then
    update public.contadores set titulo = d ->> 'titulo', sujeto_usuario = (d ->> 'sujeto_usuario')::uuid,
      sujeto_texto = d ->> 'sujeto_texto', valor_inicial = coalesce((d ->> 'valor_inicial')::integer, 0),
      desde = (d ->> 'desde')::timestamptz, hasta = (d ->> 'hasta')::timestamptz, imagen_url = d ->> 'imagen_url',
      color_fondo = d ->> 'color_fondo', color_numero = d ->> 'color_numero', tipografia = d ->> 'tipografia',
      visibilidad = d ->> 'visibilidad', grupo_permiso = d ->> 'grupo_permiso',
      mostrar_desde = coalesce((d ->> 'mostrar_desde')::boolean, mostrar_desde),
      abierta = coalesce((d ->> 'abierta')::boolean, abierta), periodo = coalesce(d ->> 'periodo', periodo),
      periodo_inicio = coalesce((d ->> 'periodo_inicio')::integer, periodo_inicio),
      periodo_fin = coalesce((d ->> 'periodo_fin')::integer, periodo_fin), zona = coalesce(d ->> 'zona', zona)
    where id = v_id;
    if not found then raise exception 'No puedes editar este marcador'; end if;
  else
    insert into public.contadores (id, titulo, tipo, sujeto_usuario, sujeto_texto, valor_inicial, desde, hasta,
      imagen_url, color_fondo, color_numero, tipografia, visibilidad, grupo_permiso, mostrar_desde,
      abierta, periodo, periodo_inicio, periodo_fin, zona)
    values (v_id, d ->> 'titulo', d ->> 'tipo', (d ->> 'sujeto_usuario')::uuid, d ->> 'sujeto_texto',
      coalesce((d ->> 'valor_inicial')::integer, 0), (d ->> 'desde')::timestamptz, (d ->> 'hasta')::timestamptz,
      d ->> 'imagen_url', d ->> 'color_fondo', d ->> 'color_numero', d ->> 'tipografia',
      d ->> 'visibilidad', d ->> 'grupo_permiso', coalesce((d ->> 'mostrar_desde')::boolean, true),
      coalesce((d ->> 'abierta')::boolean, true), coalesce(d ->> 'periodo', 'noche'),
      coalesce((d ->> 'periodo_inicio')::integer, 1080), coalesce((d ->> 'periodo_fin')::integer, 480),
      coalesce(d ->> 'zona', 'Europe/Madrid'));
  end if;
  delete from public.contador_miembros where contador_id = v_id;
  insert into public.contador_miembros (contador_id, usuario_id, permiso)
    select v_id, (m ->> 'usuario_id')::uuid, m ->> 'permiso' from jsonb_array_elements(miembros) m;
  if jsonb_typeof(d -> 'participantes') = 'array' then
    delete from public.contador_participantes where contador_id = v_id
      and usuario_id not in (select (x #>> '{}')::uuid from jsonb_array_elements(d -> 'participantes') x);
    insert into public.contador_participantes (contador_id, usuario_id)
      select v_id, (x #>> '{}')::uuid from jsonb_array_elements(d -> 'participantes') x on conflict do nothing;
  end if;
  return v_id;
end $$;

-- Estado de las competiciones que ve quien llama (con su RLS): periodo actual, cuentas y ganadores de cada periodo.
create function public.competiciones_estado(ids uuid[] default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with k as (select * from public.contadores where tipo = 'competicion' and (ids is null or id = any (ids))),
  act as (select k.id, public.competicion_actual(k.periodo, k.periodo_inicio, k.periodo_fin, k.zona) a from k),
  e as (select contador_id, para, periodo, periodo_fin, creado_en, case tipo when 'suma' then 1 else -1 end d
    from public.contador_entradas where tipo in ('suma', 'resta') and contador_id in (select id from k)),
  tot as (select contador_id, para, sum(d)::integer n from e group by 1, 2),
  ahora as (select e.contador_id, e.para, sum(e.d)::integer n from e join act on act.id = e.contador_id
    where e.periodo = (act.a ->> 'clave')::date group by 1, 2),
  por as (select contador_id, periodo, para, sum(d)::integer n, max(creado_en) ultima, max(periodo_fin) fin
    from e where periodo is not null group by 1, 2, 3),
  gan as (select distinct on (contador_id, periodo) contador_id, periodo, para, n, fin from por
    where n > 0 and fin <= now() order by contador_id, periodo, n desc, ultima)
  select coalesce(jsonb_object_agg(k.id, jsonb_build_object(
    'actual', (select a from act where act.id = k.id),
    'participantes', (select coalesce(jsonb_agg(jsonb_build_object('usuario', p.usuario_id, 'unido_en', p.unido_en,
        'total', coalesce(t.n, 0), 'actual', coalesce(h.n, 0)) order by coalesce(h.n, 0) desc, coalesce(t.n, 0) desc, p.unido_en), '[]')
      from public.contador_participantes p
      left join tot t on t.contador_id = k.id and t.para = p.usuario_id
      left join ahora h on h.contador_id = k.id and h.para = p.usuario_id
      where p.contador_id = k.id),
    'ganadores', (select coalesce(jsonb_agg(jsonb_build_object('periodo', g.periodo, 'usuario', g.para, 'n', g.n, 'fin', g.fin)
        order by g.periodo desc), '[]') from (select * from gan where gan.contador_id = k.id order by periodo desc limit 60) g))), '{}')
  from k
$$;

-- Actividad: los +1 de las competiciones no salen (serian muchos); sale quien gana cada periodo.
create or replace view public.contadores_actividad with (security_invoker = true) as
  select e.id, e.tipo, e.autor, e.creado_en, e.racha_segundos, e.es_record, k.id as contador_id, k.titulo,
    null::integer as valor, null::text as periodo_tipo
  from public.contador_entradas e join public.contadores k on k.id = e.contador_id
  where e.tipo in ('suma', 'reinicio') and k.tipo <> 'competicion'
  union all
  select k.id, 'nuevo', k.creador, k.creado_en, null, false, k.id, k.titulo, null, null from public.contadores k
  union all
  select md5(g.contador_id::text || g.periodo::text)::uuid, 'gana', g.para, g.fin, null, false, g.contador_id, k.titulo, g.n, k.periodo
  from (select distinct on (contador_id, periodo) contador_id, periodo, para, n, fin from (
      select contador_id, periodo, para, sum(case tipo when 'suma' then 1 else -1 end)::integer n, max(creado_en) ultima, max(periodo_fin) fin
      from public.contador_entradas where tipo in ('suma', 'resta') and periodo is not null and para is not null group by 1, 2, 3) x
    where n > 0 and fin <= now() order by contador_id, periodo, n desc, ultima) g
  join public.contadores k on k.id = g.contador_id;
revoke all on public.contadores_actividad from anon, authenticated;
grant select on public.contadores_actividad to authenticated;

revoke execute on function public.competicion_periodo(text, integer, integer, text, timestamptz), public.competicion_fin(text, integer, integer, text, date),
  public.competicion_inicio(text, integer, text, date), public.competicion_actual(text, integer, integer, text), public.contador_compite(uuid),
  public.competiciones_estado(uuid[]) from public, anon, authenticated;
grant execute on function public.competicion_periodo(text, integer, integer, text, timestamptz), public.competicion_fin(text, integer, integer, text, date),
  public.competicion_inicio(text, integer, text, date), public.competicion_actual(text, integer, integer, text), public.contador_compite(uuid),
  public.competiciones_estado(uuid[]) to authenticated;

alter publication supabase_realtime add table public.contador_participantes;
