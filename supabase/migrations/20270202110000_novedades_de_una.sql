-- Las novedades de UNA herramienta. Antes se calculaban las de las diez para quedarse con una cada vez que alguien entraba
-- en cualquier sitio: seis veces mas trabajo, y con quince moviles entrando a la vez en una sala se nota.
create function public.novedades_de(h text) returns table (herramienta text, que text, id uuid, en uuid) language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare yo record; ultima_visita timestamptz;
begin
  select u.id, u.creado_en into yo from public.usuarios u where u.id = auth.uid() and u.activo;
  if not found then return; end if;
  ultima_visita := coalesce((select x.en from public.visitas x where x.usuario = yo.id and x.herramienta = h), yo.creado_en);
  case h
  when 'contadores' then
    return query select 'contadores', 'contador', k.id, null::uuid from public.contadores k
      where k.creado_en > ultima_visita and k.creador <> yo.id and not k.archivado and public.contador_ve(k.id)
    union all select 'contadores', 'competicion', k.id, null::uuid from public.contador_participantes p join public.contadores k on k.id = p.contador_id
      where p.usuario_id = yo.id and p.unido_en > ultima_visita and p.por <> yo.id and not k.archivado and public.contador_ve(k.id);
  when 'cartas' then
    return query select 'cartas', k.origen, k.carta_id, null::uuid from public.carta_coleccion k
      where k.usuario = yo.id and k.creado_en > ultima_visita and (k.origen = 'comunitaria' or (k.origen = 'regalada' and k.de is distinct from yo.id))
    union all (select 'cartas', 'por_descubrir', null::uuid, null::uuid from public.cartas c
      where c.creado_en > ultima_visita and c.creador <> yo.id and not exists (select 1 from public.carta_coleccion k where k.carta_id = c.id and k.usuario = yo.id) limit 1);
  when 'porras' then
    return query select 'porras', case when p.estado = 'resuelta' then 'resuelta' when p.creado_en > ultima_visita then 'nueva' else 'cierra' end, p.id, null::uuid from public.porras p
      where public.porra_ve(p.id) and (p.visibilidad = 'personas' or p.creado_en >= yo.creado_en or yo.id = any (p.apostadores)) and ((p.estado = 'resuelta' and p.resuelta_en > ultima_visita and p.resuelta_por is distinct from yo.id)
        or (p.estado = 'abierta' and p.cierre > now() and not (yo.id = any (p.apostadores))
          and ((p.creado_en > ultima_visita and p.creador is distinct from yo.id) or (p.cierre <= now() + interval '2 hours' and p.cierre - interval '2 hours' > ultima_visita))));
  when 'tierlists' then
    return query select 'tierlists', 'plantilla', p.id, null::uuid from public.tier_plantillas p where p.creado_en > ultima_visita and p.creador <> yo.id and public.tier_ve(p.id)
    union all select 'tierlists', 'comentario', c.id, c.plantilla_id from public.tier_comentarios c join public.tier_plantillas p on p.id = c.plantilla_id
      where c.creado_en > ultima_visita and not c.borrado and c.autor is distinct from yo.id and public.tier_ve(p.id)
        and (p.creador = yo.id or c.responde = yo.id or exists (select 1 from public.tier_comentarios r where r.id = c.padre and r.autor = yo.id));
  when 'juegos' then
    return query select 'juegos', 'sala', s.id, null::uuid from public.juegos_salas s
      where s.creada_en > ultima_visita and yo.id = any (s.jugadores) and not (yo.id = any (s.dentro)) and s.creador <> yo.id and s.estado <> 'cerrada' and s.actualizada_en > now() - interval '6 hours';
  when 'bingo' then
    return query select 'bingo', 'partida', b.id, null::uuid from public.bingo_partidas b where b.creada_en > ultima_visita and yo.id = any (b.jugadores) and b.creador is distinct from yo.id and b.estado = 'abierta';
  when 'piques' then
    return query select 'piques', 'duelo', d.id, d.juego from public.piques_duelos d where d.creado_en > ultima_visita and yo.id = any (d.a || d.b) and d.autor is distinct from yo.id;
  when 'cuentas' then
    return query select 'cuentas', 'grupo', m.grupo_id, null::uuid from public.cuentas_miembros m where m.usuario_id = yo.id and m.desde > ultima_visita and m.por <> yo.id
    union all select 'cuentas', 'gasto', g.id, g.grupo_id from public.cuentas_gastos g where g.creado_en > ultima_visita and g.creador is distinct from yo.id and public.cuentas_ve(g.grupo_id)
      and (g.pagador = yo.id or exists (select 1 from public.cuentas_reparto r where r.gasto_id = g.id and r.usuario_id = yo.id))
    union all select 'cuentas', 'pago', g.id, g.grupo_id from public.cuentas_pagos g where g.creado_en > ultima_visita and g.por is distinct from yo.id and yo.id in (g.de, g.a) and public.cuentas_ve(g.grupo_id);
  when 'encuestas' then
    return query select 'encuestas', 'nueva', k.id, null::uuid from public.encuestas k
      where k.creado_en > ultima_visita and k.creador is distinct from yo.id and not public.encuesta_cerrada(k) and public.encuesta_ve(k.id)
        and not exists (select 1 from public.encuestas_votos x where x.encuesta_id = k.id and x.usuario_id = yo.id);
  when 'capsulas' then
    return query select 'capsulas', 'capsula', c.id, null::uuid from public.capsulas c
      where c.abre > ultima_visita and c.abre <= now() and (c.abre at time zone 'Europe/Madrid')::date = (now() at time zone 'Europe/Madrid')::date
        and ((c.para is null and c.creado_en >= yo.creado_en) or yo.id = any (c.para)) and c.autor is distinct from yo.id
        and not exists (select 1 from public.capsulas_aperturas a where a.capsula = c.id and a.usuario = yo.id);
  else null;
  end case;
end $$;
revoke all on function public.novedades_de(text) from public, anon, authenticated;

create or replace function public.novedades_mias() returns table (herramienta text, que text, id uuid, en uuid) language sql stable security definer set search_path = '' as $$
  select n.* from unnest(array['contadores', 'cartas', 'porras', 'cuentas', 'tierlists', 'juegos', 'bingo', 'piques', 'capsulas', 'encuestas']) h, public.novedades_de(h) n
$$;

do $$ declare f text := pg_get_functiondef('public.novedades_entrar(text)'::regprocedure); a text := 'from public.novedades_mias() n where n.herramienta = h'; begin
  if position(a in f) = 0 then raise exception 'novedades_entrar ha cambiado'; end if;
  execute replace(f, a, 'from public.novedades_de(h) n');
end $$;
