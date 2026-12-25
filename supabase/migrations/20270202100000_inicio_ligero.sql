-- Abrir el inicio eran unas 16 peticiones por movil, y con quince a la vez la base se quedaba atascada mas de medio minuto.
-- Ahora es una sola. Lo que ve cada cual no cambia: cada parte sale de las mismas funciones y permisos de siempre.

-- 1. El candado de las pistas era para todo el grupo: cada movil que abria el inicio esperaba a los demas, ocupando una conexion.
-- Con las pistas del turno ya puestas no hay nada que hacer; si faltan, solo se espera a uno mismo (o al reloj, que las pone a todos).
do $$ declare a text := pg_get_functiondef('public.cartas_publicar_pistas(uuid)'::regprocedure); b text;
begin
  b := replace(a, 'perform pg_advisory_xact_lock(73122);', 'if quien is null then perform pg_advisory_xact_lock(73122);
  else
    if (select count(*) from public.carta_pistas p where p.usuario = quien and p.turno = t) >= (select pistas from public.cartas_ajustes) then return; end if;
    perform pg_advisory_xact_lock_shared(73122);
    perform pg_advisory_xact_lock(73122, hashtext(quien::text));
  end if;');
  if a = b then raise exception 'cartas_publicar_pistas no es la esperada'; end if;
  execute b;
end $$;

-- 2. Cada apunte de "ultima vez" avisa a todos los moviles abiertos: como mucho, uno cada diez minutos.
create or replace function public.latido() returns void
language sql security definer set search_path = '' as $$
  update public.usuarios set ultima_vez = now() where id = auth.uid() and activo and (ultima_vez is null or ultima_vez < now() - interval '10 minutes')
$$;

-- 3. El permiso de las porras, una vez por consulta y no una por fila (como en Contadores).
create function public.porras_mias() returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k.id), '{}') from public.porras k where public.es_miembro() and (k.visibilidad = 'grupo' or k.creador = auth.uid()
    or exists (select 1 from public.porra_miembros m where m.porra_id = k.id and m.usuario_id = auth.uid())) $$;
create function public.porras_destapadas() returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k.id), '{}') from public.porras k where k.id = any (public.porras_mias()) and (k.estado <> 'abierta' or k.cierre <= now()) $$;
alter policy "ver porras" on public.porras using (id = any ((select public.porras_mias())::uuid[]));
alter policy "ver miembros" on public.porra_miembros using (porra_id = any ((select public.porras_mias())::uuid[]));
alter policy "ver apuestas" on public.porra_apuestas using (porra_id = any ((select public.porras_mias())::uuid[])
  and (usuario_id = (select auth.uid()) or porra_id = any ((select public.porras_destapadas())::uuid[])));

-- Las tres tablas de una vez, y sin el corte de las mil filas.
create function public.porras_todo() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'porras', (select coalesce(jsonb_agg(to_jsonb(p) order by p.creado_en desc), '[]') from public.porras p),
    'apuestas', (select coalesce(jsonb_agg(to_jsonb(a) order by a.porra_id, a.usuario_id), '[]') from public.porra_apuestas a),
    'miembros', (select coalesce(jsonb_agg(to_jsonb(m) order by m.porra_id, m.usuario_id), '[]') from public.porra_miembros m)) $$;

-- 4. Todo el inicio en una peticion. desde: la marca de Cartas que ya tiene el movil. usos: herramientas abiertas aun sin apuntar.
-- abre: acaba de abrir la app (trae tambien la gente y los avisos). Si una parte falla, va sin ella y el movil la pide aparte.
create function public.inicio_todo(desde timestamptz default null, usos jsonb default null, abre boolean default false) returns jsonb
language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare r jsonb := '{}'; k text; v jsonb;
begin
  if not public.es_miembro() then return jsonb_build_object('gente', '[]'::jsonb); end if;
  foreach k in array array['usos', 'orden', 'contadores', 'porras', 'novedades', 'enlaces', 'encuestas', 'tablon', 'cartas'] || case when abre then array['latido', 'gente', 'avisos', 'push'] else '{}' end loop
    begin
      v := null;
      case k
        when 'usos' then if usos is not null then perform public.herramientas_usar(usos); v := 'true'; end if;
        when 'orden' then v := (select jsonb_build_object('usos', o.usos, 'orden', o.orden, 'inicio', o.inicio) from public.herramientas_orden o where o.usuario = auth.uid()); v := coalesce(v, '{}');
        when 'contadores' then v := public.contadores_todo();
        when 'porras' then v := public.porras_todo();
        when 'novedades' then v := to_jsonb(public.novedades());
        when 'enlaces' then v := public.enlaces_mios();
        when 'encuestas' then v := public.encuestas_lista();
        when 'tablon' then v := public.cartas_tablon();
        when 'cartas' then v := public.cartas_novedades(desde);
        when 'latido' then perform public.latido();
        when 'gente' then v := (select coalesce(jsonb_agg(to_jsonb(u)), '[]') from public.usuarios u);
        when 'avisos' then v := (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (select a.id, a.tipo, a.titulo, a.texto, a.ruta, a.origen from public.avisos a where not a.visto order by a.id desc limit 50) x);
        when 'push' then v := jsonb_build_object('app', public.push_app());
      end case;
      if v is not null then r := r || jsonb_build_object(k, v); end if;
    exception when others then raise warning 'inicio_todo %: %', k, sqlerrm;
    end;
  end loop;
  return r;
end $$;
revoke execute on function public.porras_mias(), public.porras_destapadas(), public.porras_todo(), public.inicio_todo(timestamptz, jsonb, boolean) from public, anon;
grant execute on function public.porras_mias(), public.porras_destapadas(), public.porras_todo(), public.inicio_todo(timestamptz, jsonb, boolean) to authenticated;
notify pgrst, 'reload schema';
