-- Actividad de Cartas sin fugas: a quien no tiene la carta solo le llega el tipo de entrada, el autor, la fecha y la rareza.
-- Ni nombre, ni id de la carta (tampoco escondido en el id de la entrada), ni foto.
-- Las creaciones seguidas de una misma persona (menos de 1 h entre una y la siguiente) van en una sola entrada.
create or replace function public.cartas_actividad(cuantas integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare yo uuid := public.cartas_yo();
begin
  return (
    with c1 as (
      select id, creador, creado_en, rareza,
        case when creado_en - lag(creado_en) over (partition by creador order by creado_en, id) <= interval '1 hour' then 0 else 1 end nuevo
      from public.cartas),
    c2 as (select *, sum(nuevo) over (partition by creador order by creado_en, id) grupo from c1),
    todo as (
      select 'creada' tipo, creador autor, max(creado_en) en, min(creado_en) desde, count(*)::integer n,
        array_agg(id order by creado_en, id) ids, array_agg(rareza order by creado_en, id) rarezas
      from c2 group by creador, grupo
      union all
      select 'comunitaria', descubierta_por, descubierta_en, descubierta_en, 1, array[id], array[rareza]
      from public.cartas where comunitaria and descubierta_en is not null
      union all
      select 'descubierta', e.usuario, e.creado_en, e.creado_en, 1, array[e.carta_id], array[z.rareza]
      from public.carta_coleccion e join public.cartas z on z.id = e.carta_id and not z.comunitaria
      where e.origen = 'descubierta'),
    ult as (select * from todo order by en desc limit least(greatest(cuantas, 1), 200))
    select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', md5(u.tipo || coalesce(u.autor::text, '') || u.desde::text),
          'tipo', u.tipo, 'autor', u.autor, 'creado_en', u.en, 'cuantas', u.n,
          'rareza', u.rarezas[1], -- en los grupos, la de la primera (las versiones viejas de la app la necesitan)
          'rarezas', (select jsonb_object_agg(r, k) from (select r, count(*) k from unnest(u.rarezas) r group by r) q))
        || case when u.n = 1 and exists (select 1 from public.carta_coleccion k where k.carta_id = u.ids[1] and k.usuario = yo)
             then (select jsonb_build_object('carta_id', c.id, 'nombre', c.nombre) from public.cartas c where c.id = u.ids[1])
             else '{}' end
        order by u.en desc), '[]')
    from ult u);
end $$;
revoke execute on function public.cartas_actividad(integer) from public, anon;
grant execute on function public.cartas_actividad(integer) to authenticated;
