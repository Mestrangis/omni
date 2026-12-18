-- Frio / caliente mas rapido: filtro barato antes de mirar erratas, y niveles de una sola carta (para pruebas).

create or replace function public.cartas_encajes(escrito text[], variante text[])
returns table (mascara integer, letras integer, total integer)
language plpgsql immutable set search_path = '' as $$
declare
  tot integer := (select sum(char_length(x)) from unnest(variante) x);
  s integer; m integer; i integer; w text; t text;
begin
  if tot is null or tot = 0 then return; end if;
  for d in 1 .. coalesce(cardinality(escrito), 0) loop
    for j in 1 .. cardinality(variante) loop
      s := 0; m := 0; i := 0;
      loop
        exit when d + i > cardinality(escrito) or j + i > cardinality(variante);
        w := escrito[d + i]; t := variante[j + i];
        -- Antes de mirar erratas, un filtro barato: o empiezan igual o lo de despues coincide (cambio en la primera letra).
        if w = t or ((left(w, 1) = left(t, 1) or substr(w, 2, 2) = substr(t, 2, 2) or substr(w, 2, 2) = left(t, 2) or left(w, 2) = substr(t, 2, 2))
            and abs(char_length(w) - char_length(t)) <= 5 and public.cartas_palabra_igual(w, t)) then s := s + char_length(t); m := m | (1 << (d + i - 1)); i := i + 1;
        else
          if char_length(w) < char_length(t) and left(t, char_length(w)) = w then s := s + char_length(w); m := m | (1 << (d + i - 1)); end if;
          exit;
        end if;
      end loop;
      if s > 0 then mascara := m; letras := least(s, tot); total := tot; return next; end if;
    end loop;
  end loop;
end $$;

drop function public.cartas_niveles(uuid, text[]);
create function public.cartas_niveles(yo uuid, escrito text[], solo uuid default null)
returns table (carta uuid, rareza text, nivel numeric, entera boolean)
language sql stable set search_path = '' as $$
  with recursive op as (
    select v.carta_id, v.clave, e.mascara, e.letras, e.total
    from public.carta_variantes v cross join lateral public.cartas_encajes(escrito, v.palabras) e
    where (solo is null or v.carta_id = solo)
      and not exists (select 1 from public.carta_coleccion k where k.carta_id = v.carta_id and k.usuario = yo)
  ), pt as (
    select o.carta_id, o.clave, o.mascara, case when o.letras >= o.total then 1::numeric
      else o.letras::numeric / (select max(u.total) from op u where u.carta_id = o.carta_id and u.mascara = o.mascara
        and u.letras >= o.letras and u.letras < u.total) end p
    from op o
  ), pk as (
    select carta_id, clave, mascara, max(p) p from pt group by 1, 2, 3
  ), ks as (
    select carta_id, clave, row_number() over (partition by carta_id order by clave) i from (select distinct carta_id, clave from pk) x
  ), rec as (
    select c.id carta, 0::bigint i, 0 usado, 0 cuantas, 0::numeric suma, c.claves_necesarias nec
    from public.cartas c where c.id in (select carta_id from pk)
    union all
    select r.carta, r.i + 1, r.usado | coalesce(o.mascara, 0), r.cuantas + (o.p is not null)::int, r.suma + coalesce(o.p, 0), r.nec
    from rec r join ks k on k.carta_id = r.carta and k.i = r.i + 1
    cross join lateral (
      select pk.mascara, pk.p from pk where pk.carta_id = r.carta and pk.clave = k.clave and pk.mascara & r.usado = 0 and r.cuantas < r.nec
      union all select null, null) o
  )
  select c.id, c.rareza::text, least(1, max(r.suma) / c.claves_necesarias),
    exists (select 1 from pk where pk.carta_id = c.id and pk.p >= 1)
  from rec r join public.cartas c on c.id = r.carta
  group by c.id, c.rareza, c.claves_necesarias
$$;

revoke execute on function public.cartas_niveles(uuid, text[], uuid) from public, anon, authenticated;
