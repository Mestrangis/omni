-- QUIEN LA TIENE ============================================================
-- Solo para quien tiene la carta en su coleccion, y para el admin siempre. A los demas, ni siquiera si la carta existe.
-- De quien no la tiene solo va el id: nada de si la tiene a medias.
create function public.cartas_tienen(c uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  if not exists (select 1 from public.carta_coleccion k where k.carta_id = c and k.usuario = yo)
    and not (public.es_admin() and exists (select 1 from public.cartas z where z.id = c)) then
    raise exception 'Esta carta no está en tu colección.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'tienen', (select coalesce(jsonb_agg(jsonb_build_object('usuario', x.usuario, 'como', x.como, 'de', x.de, 'fecha', x.creado_en)
        order by array_position(array['creada', 'primera'], x.como), x.creado_en, x.usuario), '[]')
      from (select k.usuario, k.creado_en, case when k.origen = 'regalada' and k.usuario is distinct from z.creador then k.de end de,
          case when k.usuario = z.creador then 'creada' when k.usuario = z.descubierta_por then 'primera' else k.origen end como
        from public.carta_coleccion k join public.cartas z on z.id = k.carta_id join public.usuarios u on u.id = k.usuario and u.activo
        where k.carta_id = c) x),
    'faltan', (select coalesce(jsonb_agg(u.id order by lower(u.nombre)), '[]') from public.usuarios u
      where u.activo and not exists (select 1 from public.carta_coleccion k where k.carta_id = c and k.usuario = u.id)));
end $$;
revoke all on function public.cartas_tienen(uuid) from public, anon;
grant execute on function public.cartas_tienen(uuid) to authenticated;
