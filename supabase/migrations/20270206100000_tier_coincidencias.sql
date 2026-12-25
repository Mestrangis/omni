-- COINCIDENCIAS (Tier lists): con quien coincido mas en una plantilla y en que. Todo se calcula aqui, al pedirlo.
-- Solo entran las versiones enviadas, y solo si ya puedo ver las de los demas y he enviado la mia.

-- Las frases de debajo de las caras. tramo: desde que porcentaje vale (hasta el siguiente). {nombre} es la otra persona.
create table public.tier_frases (
  id uuid primary key default gen_random_uuid(),
  tramo smallint not null check (tramo in (0, 15, 35, 50, 65, 80, 100)),
  texto text not null check (char_length(btrim(texto)) between 1 and 90),
  creado_en timestamptz not null default clock_timestamp()
);
create index on public.tier_frases (tramo);
alter table public.tier_frases enable row level security;
revoke all on public.tier_frases from anon, authenticated;
grant all on public.tier_frases to service_role;

insert into public.tier_frases (tramo, texto) values
  (0, 'Si {nombre} dice que sí, tú ya vas por la puerta'),
  (0, 'Elegir peli con {nombre}: seis horas y al final sin peli'),
  (0, 'Habéis visto la misma lista, pero no desde el mismo planeta'),
  (0, 'Lo único que compartís es el grupo de WhatsApp'),
  (0, '{nombre} y tú, la prueba de que la amistad es ciega'),
  (15, 'Alguien se equivoca, y {nombre} cree que eres tú'),
  (15, 'Os lleváis bien porque nunca habláis de esto'),
  (15, 'Con {nombre} no se discute: se pide la cuenta'),
  (15, 'Esto no lo arregla ni una barbacoa'),
  (15, '{nombre} y tú, mejor cada cual con su mando'),
  (35, '{nombre} y tú coincidís como un reloj parado: dos veces al día'),
  (35, 'No es odio, es mala puntería'),
  (35, 'Casi, pero para el otro lado'),
  (35, 'Compartís mesa, pero no el postre'),
  (35, 'Con {nombre}, de fiesta sí; de vacaciones, ya veremos'),
  (50, 'Coincidís lo justo para compartir taxi'),
  (50, '{nombre} y tú: ni fu ni fa, pero con cariño'),
  (50, 'Como con cualquiera, pero {nombre} te cae mejor'),
  (50, 'Hay algo ahí. Poco, pero hay'),
  (50, 'Lo vuestro da para unas cañas, no para un piso'),
  (65, '{nombre} podría pedir la cena por ti'),
  (65, 'Aquí hay buen gusto, o el mismo mal gusto'),
  (65, '{nombre} y tú, a una copa de montar un negocio'),
  (65, 'Os falta poco para acabaros las frases'),
  (65, 'Si {nombre} y tú vais a una, el grupo no tiene nada que hacer'),
  (80, '{nombre} y tú pensáis casi igual'),
  (80, 'Compartís neurona, y hoy le toca a {nombre}'),
  (80, 'Esto ya no es coincidencia, es un pacto'),
  (80, 'El mismo criterio en dos cuerpos. Qué peligro'),
  (80, 'Puedes irte a casa: {nombre} vota por ti'),
  (100, '{nombre} y tú, la misma persona con dos móviles'),
  (100, 'Cien por cien. Aquí alguien ha copiado'),
  (100, 'Ni una diferencia. Da hasta un poco de miedo'),
  (100, '¿Alguien os ha visto a la vez en la misma sala?'),
  (100, 'Pleno. Id a medias con la lotería');

-- Interna. La frase de esa pareja en esa plantilla: siempre la misma mientras no cambie de tramo, y la misma para los dos.
-- Se elige por su huella, no por su numero: al anadir o quitar una frase, las demas parejas siguen con la suya.
create function public.tier_frase(p uuid, a uuid, b uuid, porcentaje integer) returns text
language sql stable security definer set search_path = '' as $$
  select f.texto from public.tier_frases f
    where f.tramo = (select max(t) from unnest(array[0, 15, 35, 50, 65, 80, 100]) t where t <= porcentaje)
    order by md5(f.id::text || least(a, b)::text || greatest(a, b)::text || p::text), f.id limit 1
$$;

-- Con quien coincido. null si aun no puedo verlo.
-- [{ u, n: en comun, faltan: cuantos para llegar a 5, pct, frase, contra: contra todo el grupo o solo lo mas raro,
--    raras: [{ e, g: el nivel mediano de los demas, solo: nadie mas lo pone ahi }], clavadas: [e], pegan: [e] }]
-- Valor de un nivel: su posicion, de 0 a 1. Distancia: la diferencia elevada a 1,3.
-- D: suma de distancias entre los dos. E: suma de lo lejos que esta cada uno del resto (de media entre los dos). Al resto
-- se le anaden 2 votos ficticios repartidos por igual entre los niveles. Parecido = (1 - D/E) x n/(n+2); porcentaje = 50 + 50 x parecido.
-- Sin bucles anidados: el planificador no sabe cuantas filas hay en cada paso y, con 200 elementos, tardaba segundos.
create function public.tier_coincidencias(p uuid) returns jsonb
language sql stable security definer set search_path = '' set enable_nestloop = off as $$
  with nivel as materialized (
    select id, (row_number() over (order by orden, id) - 1)::integer as i,
      case when count(*) over () > 1 then (row_number() over (order by orden, id) - 1)::float8 / (count(*) over () - 1) else 0 end as x
    from public.tier_niveles where plantilla_id = p),
  -- De cada nivel, lo que suman los 2 votos ficticios.
  ficticio as materialized (
    select a.i, 2 * avg(power(abs(a.x - b.x), 1.3)) as f from nivel a, nivel b group by a.i),
  voto as materialized (
    select v.usuario_id as u, v.elemento_id as e, n.i, n.x from public.tier_votos v
      join nivel n on n.id = v.nivel_id
      join public.tier_envios s on s.plantilla_id = p and s.usuario_id = v.usuario_id
    where v.plantilla_id = p and public.tier_cuenta(p, v.usuario_id)),
  elemento as materialized (
    select v.e, k.orden, count(*)::integer as votos, sum(v.i)::float8 as suma, round(stddev_pop(v.i), 6) as separa
    from voto v join public.tier_elementos k on k.id = v.e group by v.e, k.orden),
  -- Lo lejos que esta de todos los votos (y de los ficticios) quien pone ese elemento en ese nivel.
  lejos as materialized (
    select a.e, a.i, sum(power(abs(a.x - b.x), 1.3)) + min(f.f) as d
    from (select distinct e, i, x from voto) a join voto b on b.e = a.e join ficticio f on f.i = a.i group by a.e, a.i),
  par as materialized (
    select o.u, o.e, m.i as mio, o.i as suyo, k.orden, k.separa, k.votos - 2 as otros,
      power(abs(m.x - o.x), 1.3) as d,
      -- Entre los votos estan los dos: el propio esta a 0 y el de la otra persona se quita. Con los 2 ficticios, divide lo mismo.
      ((a.d - power(abs(m.x - o.x), 1.3)) + (b.d - power(abs(m.x - o.x), 1.3))) / 2 / k.votos as espera,
      case when k.votos > 2 then round(abs(m.i - (k.suma - m.i - o.i) / (k.votos - 2))::numeric, 6) end as aparte
    from voto m join voto o on o.e = m.e and o.u <> m.u join elemento k on k.e = m.e
      join lejos a on a.e = m.e and a.i = m.i join lejos b on b.e = o.e and b.i = o.i
    where m.u = auth.uid()),
  -- Los iguales. De los demas solo se habla si son 3 o mas.
  igual as materialized (
    select q.*, g.i as grupo, coalesce(g.solo, false) as solo, coalesce(q.aparte >= 1.5 and g.i <> q.mio, false) as contra
    from par q left join lateral (
      select percentile_disc(0.5) within group (order by v.i) as i, count(*) filter (where v.i = q.mio) = 0 as solo
      from voto v where v.e = q.e and v.u <> q.u and v.u <> auth.uid() having count(*) >= 3) g on true
    where q.mio = q.suyo),
  modo as (select u, bool_or(contra) as contra from igual group by u),
  puesto as (
    select i.*, m.contra as en_contra, row_number() over (partition by i.u order by
      case when m.contra then i.contra end desc nulls last, case when m.contra then i.aparte end desc nulls last, i.separa desc, i.aparte desc nulls last, i.orden, i.e) as k
    from igual i join modo m using (u)),
  cuenta as (
    select u, count(*)::integer as n, sum(d) as d, sum(espera) as espera from par group by u),
  nota as (
    select c.u, c.n, case when c.n < 5 or c.espera <= 0 then null when c.d = 0 then 100
      else least(99, round(greatest(0, 50 + 50 * (1 - c.d / c.espera) * c.n / (c.n + 2.0))))::integer end as pct from cuenta c),
  gente as (select s.usuario_id as u from public.tier_envios s where s.plantilla_id = p and s.usuario_id <> auth.uid() and public.tier_cuenta(p, s.usuario_id))
  select case when public.tier_ve_resto(p) and public.tier_enviada(p) then (
    select coalesce(jsonb_agg(jsonb_build_object('u', g.u, 'n', coalesce(t.n, 0), 'faltan', greatest(0, 5 - coalesce(t.n, 0)))
      || case when t.n >= 5 then jsonb_build_object('pct', t.pct, 'frase', public.tier_frase(p, auth.uid(), g.u, t.pct),
        'contra', coalesce((select m.contra from modo m where m.u = g.u), false),
        'raras', (select coalesce(jsonb_agg(jsonb_build_object('e', x.e, 'g', (select n.id from nivel n where n.i = x.grupo), 'solo', x.solo) order by x.k), '[]')
          from puesto x where x.u = g.u and x.k <= 3 and (x.contra or not x.en_contra)),
        'clavadas', (select coalesce(jsonb_agg(x.e order by x.separa desc, x.aparte desc nulls last, x.orden, x.e), '[]')
          from puesto x where x.u = g.u and not (x.k <= 3 and (x.contra or not x.en_contra))),
        'pegan', (select coalesce(jsonb_agg(x.e order by x.k), '[]') from (
          select q.e, row_number() over (order by abs(q.mio - q.suyo) desc, q.separa desc, q.orden, q.e) as k
          from par q where q.u = g.u and abs(q.mio - q.suyo) >= 2) x where x.k <= 2)) else '{}' end
      order by t.pct desc nulls last, coalesce(t.n, 0) desc, g.u), '[]')
    from gente g left join nota t on t.u = g.u) end
$$;

-- Las frases, desde el panel de admin.
create function public.tier_frases_lista() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  return (select jsonb_agg(jsonb_build_object('tramo', t.t, 'frases', (select coalesce(jsonb_agg(f.texto order by f.creado_en, f.id), '[]') from public.tier_frases f where f.tramo = t.t)) order by t.t)
    from unnest(array[0, 15, 35, 50, 65, 80, 100]) t(t));
end $$;
-- Deja en ese tramo justo esas frases. Las que ya estaban siguen siendo las mismas (y sus parejas, con ellas).
create function public.tier_frases_guardar(cual integer, textos text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare l text[];
begin
  if not public.es_admin() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  if cual is null or cual not in (0, 15, 35, 50, 65, 80, 100) then raise exception 'Ese tramo no existe.'; end if;
  select coalesce(array_agg(t order by o), '{}') into l from (select btrim(x) t, min(o) o from unnest(textos) with ordinality y(x, o) where btrim(x) <> '' group by btrim(x)) z;
  if cardinality(l) = 0 then raise exception 'Deja al menos una frase.'; end if;
  if cardinality(l) > 30 then raise exception 'Como mucho, 30 frases por tramo.'; end if;
  if exists (select 1 from unnest(l) t where char_length(t) > 90) then raise exception 'Cada frase, de 90 letras como mucho.'; end if;
  delete from public.tier_frases f where f.tramo = cual and f.texto <> all (l);
  insert into public.tier_frases (tramo, texto) select cual, t from unnest(l) with ordinality x(t, o)
    where not exists (select 1 from public.tier_frases f where f.tramo = cual and f.texto = t) order by o;
end $$;

revoke execute on function public.tier_frase(uuid, uuid, uuid, integer), public.tier_coincidencias(uuid), public.tier_frases_lista(), public.tier_frases_guardar(integer, text[]) from public, anon, authenticated;
grant execute on function public.tier_coincidencias(uuid), public.tier_frases_lista(), public.tier_frases_guardar(integer, text[]) to authenticated;

-- La copia del movil: coinciden-<plantilla>.
create or replace function public.una_copia(k text, zona text) returns jsonb language plpgsql stable set search_path = '' as $$
declare m text[] := regexp_match(k, '^(cuentas|tierlists2|coinciden|contador|lote|bote)-([0-9a-z-]{1,40})$'); c public.contadores;
begin
  case k
    when 'gente' then return (select coalesce(jsonb_agg(to_jsonb(u) order by u.id), '[]') from public.usuarios u);
    when 'contadores' then return public.contadores_todo();
    when 'porras' then return public.porras_todo();
    when 'encuestas' then return public.encuestas_lista();
    when 'cuentas' then return public.cuentas_resumen();
    when 'tierlists2' then return public.tier_resumen();
    when 'piques' then return jsonb_build_object('juegos', (select coalesce(jsonb_agg(to_jsonb(j) order by j.creado_en, j.id), '[]') from public.piques_juegos j),
      'duelos', (select coalesce(jsonb_agg(to_jsonb(d) order by d.creado_en, d.id), '[]') from public.piques_duelos d));
    when 'capsulas' then return jsonb_build_object(
      'capsulas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'autor', x.autor, 'para', x.para, 'creado_en', x.creado_en, 'abre', x.abre, 'abierta_en', x.abierta_en, 'abierta_por', x.abierta_por) order by x.abre, x.id), '[]') from public.capsulas x),
      'abiertas', (select coalesce(jsonb_object_agg(a.capsula, a.abierta_en), '{}') from public.capsulas_aperturas a),
      'mudas', (select coalesce(jsonb_agg(s.capsula order by s.capsula), '[]') from public.capsulas_sin_aviso s),
      'max', (select a.max_anos from public.capsulas_ajustes a where a.id = 1));
    when 'capsulas-dentro' then return (select coalesce(jsonb_agg(to_jsonb(x) order by x.capsula), '[]') from public.capsulas_contenido x);
    when 'azar-listas' then return (select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object('miembros', (select coalesce(jsonb_agg(w.usuario_id order by w.usuario_id), '[]') from public.azar_listas_miembros w where w.lista_id = l.id)) order by l.nombre, l.id), '[]') from public.azar_listas l);
    -- Las noches acabadas se guardan en el movil; las que se estan jugando, no.
    when 'bingo', 'bingo-abiertas' then return (select coalesce(jsonb_agg(to_jsonb(p) - 'n' order by p.creada_en desc, p.id), '[]') from (
      select b.id, b.nombre, b.creador, b.lado, b.jugadores, b.marcas, b.premios, b.estado, b.creada_en, b.terminada_en from public.bingo_partidas b order by b.creada_en desc, b.id limit 60) p where (p.estado = 'abierta') = (k = 'bingo-abiertas'));
    when 'bingo-ideas' then return public.bingo_frases();
    when 'juegos' then return public.juegos_totales();
    when 'juegos-salas' then return public.juegos_salas_abiertas();
    else null;
  end case;
  case m[1]
    when 'cuentas' then return public.cuentas_detalle(m[2]::uuid);
    when 'tierlists2' then return public.tier_detalle(m[2]::uuid);
    when 'coinciden' then return public.tier_coincidencias(m[2]::uuid);
    when 'contador' then
      select * into c from public.contadores x where x.id = m[2]::uuid;
      if not found then return null; end if;
      return jsonb_build_object('entradas', (select coalesce(jsonb_agg(to_jsonb(e) order by e.creado_en desc), '[]') from (select * from public.contador_entradas z where z.contador_id = c.id order by z.creado_en desc limit 6) e),
        'est', case when c.tipo = 'contador' then public.contador_estadisticas(c.id, zona) end,
        'rachas', case when c.tipo = 'tiempo' then (select coalesce(jsonb_agg(to_jsonb(e) order by e.creado_en desc), '[]') from public.contador_entradas e where e.contador_id = c.id and e.tipo = 'reinicio') end);
    when 'bote' then return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'texto', e.texto, 'tono', e.tono, 'extra', e.extra, 'creado_en', e.creado_en, 'apartada_en', e.apartada_en) order by e.creado_en desc, e.id), '[]')
      from public.juegos_entradas e where e.bote = m[2] and e.autor = auth.uid());
    when 'lote' then return public.juegos_lote_vale(m[2]);
    else raise exception 'Algo ha fallado. Prueba otra vez.';
  end case;
end $$;
