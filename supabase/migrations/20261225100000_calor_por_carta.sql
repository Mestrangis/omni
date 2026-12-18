-- Frio / caliente por carta: las tres cartas que no tienes que mas se parecen a lo escrito, cada una con su nivel.

-- Parecido (0 a 1) entre lo escrito y una variante. Por cada sitio de lo escrito se mira la variante desde
-- cualquiera de sus palabras: las palabras iguales (con las erratas de siempre) cuentan enteras, y la primera
-- que no lo es cuenta sus letras si es el principio de la palabra de la variante. Se divide por las letras de
-- toda la variante. Una palabra que no se parece no resta: solo deja de sumar.
create function public.cartas_parecido(escrito text[], variante text[]) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  total integer := (select sum(char_length(x)) from unnest(variante) x);
  mejor integer := 0; s integer; i integer; w text; t text;
begin
  if total is null or total = 0 then return 0; end if;
  for d in 1 .. coalesce(cardinality(escrito), 0) loop
    for j in 1 .. cardinality(variante) loop
      s := 0; i := 0;
      loop
        exit when d + i > cardinality(escrito) or j + i > cardinality(variante);
        w := escrito[d + i]; t := variante[j + i];
        if public.cartas_palabra_igual(w, t) then s := s + char_length(t); i := i + 1;
        else
          if char_length(w) < char_length(t) and left(t, char_length(w)) = w then s := s + char_length(w); end if;
          exit;
        end if;
      end loop;
      mejor := greatest(mejor, s);
    end loop;
  end loop;
  return least(1, mejor::numeric / total);
end $$;

-- Solo sale id, rareza y nivel (de 0 a 1, a saltos de 0,01) de las tres mejores; ninguna clave ni dato.
-- "claves": alguna carta tiene ya una clave entera (Revelar se enciende). "segura": alguna esta al 100 %.
create or replace function public.cartas_calor(texto text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  yo uuid := public.cartas_yo();
  escrito text[] := public.cartas_palabras(left(texto, 300));
  r jsonb;
begin
  if cardinality(escrito) = 0 then return jsonb_build_object('cartas', '[]'::jsonb, 'claves', false, 'segura', false); end if;
  if cardinality(escrito) > (select palabras from public.cartas_ajustes) then
    return jsonb_build_object('cartas', '[]'::jsonb, 'claves', false, 'segura', false, 'sobran', true);
  end if;
  with por_clave as (
    select v.carta_id, v.clave, max(public.cartas_parecido(escrito, v.palabras)) p
    from public.carta_variantes v
    where not exists (select 1 from public.carta_coleccion k where k.carta_id = v.carta_id and k.usuario = yo)
    group by v.carta_id, v.clave
  ), ordenadas as (
    select carta_id, p, row_number() over (partition by carta_id order by p desc) puesto from por_clave
  ), por_carta as (
    select c.id, c.rareza, least(1, sum(o.p) filter (where o.puesto <= c.claves_necesarias) / c.claves_necesarias) p,
      bool_or(o.p >= 1) entera
    from ordenadas o join public.cartas c on c.id = o.carta_id
    group by c.id, c.rareza, c.claves_necesarias
  )
  select jsonb_build_object(
    'cartas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'rareza', rareza, 'nivel', round(p, 2)) order by p desc, id)
      from (select * from por_carta where p > 0 order by p desc, id limit 3) t), '[]'::jsonb),
    'claves', coalesce(bool_or(entera), false),
    'segura', coalesce(bool_or(p >= 1), false)) into r
  from por_carta;
  return r;
end $$;

revoke execute on function public.cartas_parecido(text[], text[]) from public, anon, authenticated;
