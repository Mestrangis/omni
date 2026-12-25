-- LA CAZA: escondite por la ciudad con un circulo que se cierra. Usa las salas de Juegos.
-- Todo lo que dice donde esta alguien (salida, circulos, posiciones, fotos pista y codigo) vive en el esquema "caza":
--  * no se puede leer desde la app: solo sale por juegos_sala_mio / juegos_sala_jugar, y a cada uno lo suyo;
--  * no va en la fila de la sala, que se manda por Realtime (guarda los mensajes unos dias) y entra en las copias de seguridad;
--  * son tablas sin registro (unlogged), copia_datos() solo lee "public" y ningun error lleva coordenadas en el texto;
--  * se borra al cerrarse la sala y, pase lo que pase, a las dos horas.
-- La posicion de los cazadores no llega nunca al servidor.
create schema caza;
revoke all on schema caza from public;

create unlogged table caza.sitios (sala uuid primary key, lat float8 not null, lng float8 not null, nombre text not null default '', zlat float8 not null, zlng float8 not null, zr float8 not null, en timestamptz not null default clock_timestamp());
create unlogged table caza.partidas (
  sala uuid primary key, oculto uuid not null, codigo text not null, creada timestamptz not null default clock_timestamp(),
  hasta timestamptz not null, empieza timestamptz, fin timestamptz, dura interval not null, cada interval not null, n integer not null,
  k integer not null default 0, prox integer not null default 0, avisado integer not null default 0, conf integer not null default 0, fallos integer not null default 0,
  falta boolean not null default false, lejos boolean not null default false, fuera boolean not null default false, malas integer not null default 0,
  lat float8, lng float8, prec float8, en timestamptz, clat float8, clng float8, rlat float8, rlng float8,
  toca timestamptz);
create unlogged table caza.circulos (sala uuid, n integer, lat float8 not null, lng float8 not null, r float8 not null, primary key (sala, n));
create unlogged table caza.puntos (id bigint generated always as identity primary key, sala uuid not null, lat float8 not null, lng float8 not null, en timestamptz not null);
create index on caza.puntos (sala);
create unlogged table caza.fotos (sala uuid, n integer, foto text not null, en timestamptz not null default clock_timestamp(), primary key (sala, n));
create unlogged table caza.intentos (sala uuid, usuario uuid, malos integer not null default 0, seguidos integer not null default 0, hasta timestamptz, primary key (sala, usuario));

alter table public.juegos_salas drop constraint juegos_salas_juego_check;
alter table public.juegos_salas add constraint juegos_salas_juego_check check (juego in ('probable', 'sintonia', 'ranking', 'telepatia', 'contesta', 'impostor', 'caza'));

-- Metros entre dos puntos. La misma cuenta que en el movil (caza-geo.js).
create function caza.metros(a float8, b float8, c float8, d float8) returns float8 language sql immutable set search_path to '' as $$
  select sqrt(power((c - a) * 111195, 2) + power((d - b) * 111195 * cos(radians((a + c) / 2)), 2)) $$;
create function caza.ms(t timestamptz) returns bigint language sql immutable set search_path to '' as $$ select floor(extract(epoch from t) * 1000)::bigint $$;
create function caza.nombre(u uuid) returns text language sql stable set search_path to '' as $$ select public.cuentas_nombre(u) $$;

-- CIRCULOS. Cada uno cae entero dentro del anterior y tiene dentro la ultima posicion confirmada, nunca en el centro.
-- Sortear el centro entre todos los que valen delataba al escondido: el circulo se iba hacia el, y en partidas de muchos cierres
-- acertaba hacia donde estaba casi siempre. En vez de eso se hace al reves: se piensa la posicion como la suma de los saltos que
-- faltan, cada uno en una direccion al azar, y se sortea el salto de ahora entre los que cuadran con esa suma. Asi, saber hacia donde
-- se ha movido el circulo no dice nada de en que lado esta (tests/caza.test.mjs lo mide).
-- radios(): el de cada cierre, de la zona a 40 m, haya los que haya. Encoge mas al principio.
create function caza.radios(r float8, n integer) returns float8[] language plpgsql immutable set search_path to '' as $$
declare c float8 := n / 3.0; t float8; q float8 := r; rs float8[] := array[r]; k integer;
begin
  -- Sin pasarse: de una vez, no menos de algo mas de la mitad (si hay cierres de sobra para ello).
  loop t := n * (n - 1) / 2.0 + n * c; exit when c > 1000 or power(40 / r, (n - 1 + c) / t) >= 0.54; c := c * 1.4; end loop;
  for k in 1..n loop q := q * power(40 / r, (n - k + c) / t); rs := rs || q; end loop;
  return rs;
end $$;
-- rs: el radio de ahora, el nuevo y los que vendran.
create function caza.sortea(clat float8, clng float8, rs float8[], plat float8, plng float8, out lat float8, out lng float8)
language plpgsql volatile set search_path to '' as $$
declare kx float8 := 111195 * cos(radians(clat)); r float8 := rs[1]; nr float8 := rs[2]; m float8 := greatest(0.01, r - nr - 0.005); fin float8 := rs[cardinality(rs)];
  nb constant integer := 24; h float8[] := array_fill(0.0::float8, array[24]); salto float8[] := '{}'; px float8; py float8; x float8; y float8; t float8; q float8; w float8; suma float8 := 0; i integer; j integer; s float8; ex float8; ey float8;
begin
  if plat is null then t := random() * 2 * pi(); q := m * sqrt(random()); lat := clat + q * sin(t) / 111195; lng := clng + q * cos(t) / kx; return; end if;
  px := (plng - clng) * kx; py := (plat - clat) * 111195;
  for j in 2..cardinality(rs) - 1 loop salto := salto || (rs[j] - rs[j + 1]); end loop;
  -- Donde quedaria el escondido respecto al centro nuevo si los saltos que faltan fueran al azar.
  for i in 1..2500 loop
    x := fin * sqrt(0.04 + random() * 0.86); y := 0;
    foreach s in array salto loop t := random() * 2 * pi(); x := x + s * cos(t); y := y + s * sin(t); end loop;
    j := least(nb, 1 + floor(sqrt(x * x + y * y) / nr * nb)::integer); h[j] := h[j] + 1.0 / (2 * j - 1);
  end loop;
  for i in 1..600 loop
    t := random() * 2 * pi();
    if m <= nr * 0.94 then x := m * cos(t); y := m * sin(t);
    else -- pocos cierres: encoge tanto que el salto no puede ser siempre entero. Se sortea en que sitio del nuevo queda.
      q := nr * sqrt(0.04 + random() * 0.86); x := px + q * cos(t); y := py + q * sin(t); continue when x * x + y * y > m * m;
    end if;
    q := sqrt(power(px - x, 2) + power(py - y, 2)) / nr;
    continue when q < 0.2 or q > 0.96;
    w := h[least(nb, 1 + floor(q * nb)::integer)] + 0.05; suma := suma + w;
    if random() * suma < w then ex := x; ey := y; end if;
  end loop;
  -- Ningun salto normal lo deja dentro (estaba en una punta): cualquiera que valga y, si no, el que toca el borde por su lado.
  if ex is null then
    for i in 1..2000 loop
      t := random() * 2 * pi(); q := m * sqrt(random()); x := q * cos(t); y := q * sin(t); q := sqrt(power(px - x, 2) + power(py - y, 2)) / nr;
      if q between 0.2 and 0.96 then ex := x; ey := y; exit; end if;
    end loop;
  end if;
  if ex is null then t := greatest(sqrt(px * px + py * py), 0.01); ex := px / t * m; ey := py / t * m; end if;
  lat := clat + ey / 111195; lng := clng + ex / kx;
end $$;

create function caza.valor(k integer, n integer) returns integer language sql immutable set search_path to '' as $$ select round(250 - 190.0 * k / greatest(n, 1))::integer $$;
create function caza.siguiente_toque(p caza.partidas) returns timestamptz language sql stable set search_path to '' as $$
  select case when p.empieza is null then p.hasta when p.k >= p.n then p.fin
    else p.empieza + (p.k + 1) * p.cada - case when p.avisado <= p.k then interval '60 seconds' when p.prox <= p.k then interval '10 seconds' else interval '0' end end $$;
create function caza.visible(p caza.partidas) returns text language sql immutable set search_path to '' as $$ select case when p.fuera then 'fuera' when p.falta then 'falta' when p.lejos then 'lejos' end $$;
create function caza.borra(s uuid, todo boolean default true) returns void language plpgsql set search_path to '' as $$
begin
  delete from caza.partidas where sala = s; delete from caza.circulos where sala = s; delete from caza.puntos where sala = s; delete from caza.fotos where sala = s; delete from caza.intentos where sala = s;
  if todo then delete from caza.sitios where sala = s; end if;
end $$;

-- Se acaba la ronda. como: encontrado, escapado, nula (dos cierres sin confirmar), abandona (se ha ido el escondido) o parada.
create function caza.termina(s uuid, como text, quien uuid default null) returns void language plpgsql security definer set search_path to '' as $$
declare x public.juegos_salas; p caza.partidas; d jsonb; su jsonb := '{}'; m integer; v integer; lado text; dist float8;
begin
  select * into x from public.juegos_salas where id = s; select * into p from caza.partidas where sala = s; d := x.datos;
  m := greatest(0, floor(extract(epoch from least(clock_timestamp(), coalesce(p.fin, clock_timestamp())) - coalesce(p.empieza, clock_timestamp())) / 60))::integer;
  v := caza.valor(p.k, p.n);
  if como = 'encontrado' then
    lado := d -> 'equipos' ->> quien::text;
    select jsonb_object_agg(u, v) into su from jsonb_array_elements_text(d -> 'juegan') u where u <> p.oculto::text and (u = quien::text or (lado is not null and d -> 'equipos' ->> u = lado));
    su := su || jsonb_build_object(p.oculto::text, 5 * m);
  elsif como = 'escapado' then su := jsonb_build_object(p.oculto::text, 300); end if;
  select sum(caza.metros(a.lat, a.lng, a.l2, a.g2)) into dist from (select lat, lng, lead(lat) over (order by en, id) l2, lead(lng) over (order by en, id) g2 from caza.puntos where sala = s) a where a.l2 is not null;
  update caza.partidas set toca = null, fin = clock_timestamp(), falta = false, lejos = false, fuera = false where sala = s;
  delete from public.avisos where origen = s and tipo = 'juegos-caza';
  perform public.juegos_poner(s, (d - array['pide', 'visible', 'prox']) || jsonb_build_object('fase', 'resultado', 'como', como, 'quien', quien, 'minuto', m, 'valor', case when como = 'encontrado' then v end, 'metros', round(coalesce(dist, 0)),
    'sumas', su, 'puntos', public.juegos_puntuar(d -> 'puntos', su), 'listos', '[]'::jsonb));
end $$;

-- Lo que toca por la hora: empezar, avisar un minuto antes, sortear el circulo 10 segundos antes, cerrar y acabar. La llaman el reloj y cualquier movil que pregunte.
create function caza.reloj(s uuid) returns void language plpgsql security definer set search_path to '' as $$
declare x public.juegos_salas; p caza.partidas; d jsonb; c caza.circulos; i integer; q record; ra float8[]; t timestamptz; cambia boolean := false;
begin
  perform 1 from caza.partidas where sala = s and toca <= clock_timestamp();
  if not found then return; end if;
  select * into x from public.juegos_salas where id = s for update;
  select * into p from caza.partidas where sala = s for update;
  if x.estado is distinct from 'jugando' or p.toca is null then return; end if;
  d := x.datos;
  loop
    t := caza.siguiente_toque(p);
    exit when t > clock_timestamp();
    cambia := true; i := p.k + 1;
    if p.empieza is null then
      p.empieza := t; p.fin := t + p.dura; p.clat := p.lat; p.clng := p.lng; p.rlat := p.lat; p.rlng := p.lng;
      if p.lat is not null then insert into caza.puntos (sala, lat, lng, en) values (s, p.lat, p.lng, t); end if;
      d := d || jsonb_build_object('fase', 'buscando', 'empieza', caza.ms(p.empieza), 'fin', caza.ms(p.fin), 'listos', '[]'::jsonb);
      perform public.avisar(array(select u::uuid from jsonb_array_elements_text(d -> 'juegan') u where u <> p.oculto::text), 'juegos-caza', '¡A buscar!', caza.nombre(p.oculto) || ' ya está escondido.', '#/juegos/sala/' || s, s);
    elsif p.k >= p.n then
      update caza.partidas z set (empieza, fin, k, prox, avisado, conf, fallos, falta) = (p.empieza, p.fin, p.k, p.prox, p.avisado, p.conf, p.fallos, p.falta) where z.sala = s;
      perform public.juegos_poner(s, d); perform caza.termina(s, 'escapado'); return;
    elsif p.avisado < i then
      p.avisado := i; d := d || jsonb_build_object('pide', i);
      if clock_timestamp() < t + interval '55 seconds' then
        perform public.avisar(array[p.oculto], 'juegos-caza', 'Cierre ' || i || ': confirma dónde estás', 'Tienes 1 minuto.' || case when (x.opciones ->> 'foto')::boolean then ' Toca foto pista.' else '' end, '#/juegos/sala/' || s, s);
      end if;
    elsif p.prox < i then
      select * into c from caza.circulos where sala = s and n = p.k;
      select caza.radios(z.r, p.n) into ra from caza.circulos z where z.sala = s and z.n = 0;
      select * into q from caza.sortea(c.lat, c.lng, ra[i:], p.clat, p.clng);
      insert into caza.circulos values (s, i, q.lat, q.lng, ra[i + 1]);
      p.prox := i; d := d || jsonb_build_object('prox', i);
    else
      p.k := i; p.malas := 0;
      if p.conf < i then p.fallos := p.fallos + 1; p.falta := true; else p.fallos := 0; p.falta := false; end if;
      d := (d - array['prox', 'pide']) || jsonb_build_object('k', i, 'visible', caza.visible(p), 'vale', caza.valor(i, p.n));
      if (x.opciones ->> 'foto')::boolean and not coalesce(d -> 'fotos', '{}') ? i::text then d := d || jsonb_build_object('fotos', coalesce(d -> 'fotos', '{}') || jsonb_build_object(i::text, false)); end if;
      if p.fallos >= 2 then
        update caza.partidas z set (k, fallos, falta) = (p.k, p.fallos, p.falta) where z.sala = s;
        perform public.juegos_poner(s, d); perform caza.termina(s, 'nula'); return;
      end if;
    end if;
  end loop;
  p.toca := caza.siguiente_toque(p);
  update caza.partidas z set (empieza, fin, k, prox, avisado, conf, fallos, falta, malas, clat, clng, rlat, rlng, toca) = (p.empieza, p.fin, p.k, p.prox, p.avisado, p.conf, p.fallos, p.falta, p.malas, p.clat, p.clng, p.rlat, p.rlng, p.toca) where z.sala = s;
  if cambia then perform public.juegos_poner(s, d); end if;
end $$;

-- El reloj del servidor, cada 5 segundos y solo mientras haya alguna partida en marcha: los moviles pueden estar todos bloqueados.
create function public.caza_tic() returns void language plpgsql security definer set search_path to '' as $$
declare s uuid;
begin
  for s in select sala from caza.partidas where toca <= clock_timestamp() loop
    begin perform caza.reloj(s); exception when others then raise warning 'caza: %', sqlstate; end;
  end loop;
  if not exists (select 1 from caza.partidas where toca is not null) and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    execute $q$delete from cron.job_run_details where jobid in (select jobid from cron.job where jobname = 'caza-reloj') and end_time < now() - interval '1 minute'$q$;
    execute $q$select cron.unschedule(jobid) from cron.job where jobname = 'caza-reloj'$q$;
  end if;
end $$;

-- Empieza una ronda: quien se esconde, los equipos y el primer circulo, que es la zona elegida.
create function caza.monta(s uuid, quien uuid) returns void language plpgsql security definer set search_path to '' as $$
declare x public.juegos_salas; o jsonb; z caza.sitios; a uuid[]; h uuid; ve jsonb; eq jsonb; d jsonb; n0 integer; n1 integer; u uuid; nn integer; hasta timestamptz;
begin
  select * into x from public.juegos_salas where id = s;
  a := public.juegos_mezclar(x.dentro); o := public.juegos_opciones('caza', x.opciones, x.dentro); ve := coalesce(x.datos -> 'veces', '{}');
  if cardinality(a) < 2 then raise exception 'Hacen falta al menos dos personas dentro.'; end if;
  select * into z from caza.sitios where sala = s;
  if not found then raise exception 'Coloca la salida en el mapa antes de empezar.'; end if;
  if o ->> 'quien' = 'elegir' and quien is null then raise exception 'Elige quién se esconde.'; end if;
  if quien is not null and not quien = any (a) then raise exception 'Esa persona no está en la sala.'; end if;
  h := coalesce(quien, (select k from unnest(a) k order by k::text = coalesce(x.datos ->> 'oculto', ''), coalesce((ve ->> k::text)::integer, 0), random() limit 1));
  if (o ->> 'equipos')::boolean then
    if cardinality(a) < 3 then raise exception 'Por equipos hacen falta al menos dos cazadores.'; end if;
    eq := o -> 'lados';
    -- Cada cazador en su equipo. Si uno se queda sin nadie, pasa alguien del otro.
    select count(*) filter (where eq ->> k::text = '0'), count(*) filter (where eq ->> k::text = '1') into n0, n1 from unnest(a) k where k <> h;
    if n0 = 0 or n1 = 0 then select k into u from unnest(a) k where k <> h limit 1; eq := eq || jsonb_build_object(u::text, case when n0 = 0 then 0 else 1 end); end if;
  end if;
  perform caza.borra(s, false);
  nn := ceil((o ->> 'min')::numeric / (o ->> 'cada')::numeric)::integer - 1; -- el que coincidiria con el final no se cuenta: la ronda ya ha acabado
  hasta := clock_timestamp() + make_interval(mins => (o ->> 'esconder')::integer);
  insert into caza.partidas (sala, oculto, codigo, hasta, dura, cada, n, toca)
    values (s, h, (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::integer, 1), '') from generate_series(1, 4)), hasta, make_interval(mins => (o ->> 'min')::integer), make_interval(mins => (o ->> 'cada')::integer), nn, hasta);
  insert into caza.circulos values (s, 0, z.zlat, z.zlng, z.zr);
  d := jsonb_build_object('fase', 'escondiendo', 'oculto', h, 'juegan', to_jsonb(a), 'orden', to_jsonb(a), 'listos', '[]'::jsonb, 'equipos', eq, 'iphone', coalesce(x.datos -> 'iphone', '[]'), 'veces', ve || jsonb_build_object(h::text, coalesce((ve ->> h::text)::integer, 0) + 1),
    'puntos', (select jsonb_object_agg(k, coalesce((x.datos -> 'puntos' ->> k::text)::integer, 0)) from unnest(a) k) || coalesce(x.datos -> 'puntos', '{}'),
    'hasta', caza.ms(hasta), 'n', nn, 'k', 0, 'cada', (o ->> 'cada')::integer * 60000, 'dura', (o ->> 'min')::integer * 60000, 'vale', caza.valor(0, nn), 'fotos', '{}'::jsonb);
  update public.juegos_salas set estado = 'jugando', ronda = ronda + 1, opciones = o, actualizada_en = now() where id = s;
  perform public.juegos_poner(s, d);
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('caza-reloj', '5 seconds', 'select public.caza_tic()') where not exists (select 1 from cron.job where jobname = 'caza-reloj')$q$;
  end if;
end $$;

-- Lecturas del movil del escondido: [{lat, lng, prec, en}]. Actualiza donde esta y si se ha salido. Devuelve la partida al dia.
create function caza.situa(p caza.partidas, l jsonb, confirma boolean, quieto boolean) returns caza.partidas language plpgsql security definer set search_path to '' as $$
declare e jsonb; a float8; b float8; pr float8; t timestamptz; c caza.circulos; m float8; g float8; u record; buenas integer := 0;
begin
  if jsonb_typeof(l) is distinct from 'array' or jsonb_array_length(l) not between 1 and 200 then raise exception 'No se ha podido leer tu ubicación.'; end if;
  select * into c from caza.circulos where sala = p.sala and n = p.k;
  for e in select v from jsonb_array_elements(l) v order by (v ->> 'en')::numeric nulls last loop
    a := (e ->> 'lat')::float8; b := (e ->> 'lng')::float8; pr := least(greatest(coalesce((e ->> 'prec')::float8, 50), 3), 5000);
    if a is null or b is null or not (a between -85 and 85 and b between -180 and 180) then continue; end if;
    t := least(clock_timestamp(), greatest(p.creada, coalesce(to_timestamp((e ->> 'en')::float8 / 1000), clock_timestamp())));
    if pr > 100 and not (confirma and p.lat is null) then continue; end if; -- demasiado mala para fiarse
    if p.en is not null and t < p.en - interval '1 second' then continue; end if; -- llega tarde
    buenas := buenas + 1;
    p.lat := a; p.lng := b; p.prec := pr; p.en := t;
    if p.empieza is null then continue; end if;
    select * into u from caza.puntos where sala = p.sala order by en desc, id desc limit 1;
    if u is null or caza.metros(u.lat, u.lng, a, b) > greatest(6, least(pr, 25) / 2) then insert into caza.puntos (sala, lat, lng, en) values (p.sala, a, b, t); end if;
    -- Fuera: hace falta pasarse del margen de error tres veces seguidas (dos al confirmar). Dentro: basta con una.
    m := caza.metros(c.lat, c.lng, a, b);
    if m > c.r + 5 + least(pr, 40) then p.malas := p.malas + 1; if p.malas >= (case when confirma then 2 else 3 end) then p.fuera := true; end if;
    elsif m <= c.r + 3 then p.malas := 0; p.fuera := false; end if;
  end loop;
  if confirma and p.lat is not null then
    if buenas = 0 and p.en < clock_timestamp() - interval '90 seconds' then raise exception 'La señal del GPS es muy mala. Acércate a la calle y prueba otra vez.'; end if;
    p.clat := p.lat; p.clng := p.lng;
    if p.rlat is null then p.rlat := p.lat; p.rlng := p.lng; end if;
    if p.empieza is not null then insert into caza.puntos (sala, lat, lng, en) values (p.sala, p.lat, p.lng, clock_timestamp()); end if;
    -- Quieto: mas de 50 m desde donde se escondio, con el margen del GPS.
    p.lejos := quieto and p.empieza is not null and caza.metros(p.rlat, p.rlng, p.lat, p.lng) > 50 + least(p.prec, 25);
  end if;
  return p;
end $$;

create function caza.hacer(s uuid, accion text, d jsonb, x public.juegos_salas) returns void language plpgsql security definer set search_path to '' as $$
#variable_conflict use_variable
declare yo uuid := auth.uid(); q jsonb; f text; p caza.partidas; p2 caza.partidas; jefe boolean; i integer; o jsonb; v text;
begin
  if not yo = any (x.dentro) then raise exception 'Has salido de la sala. Vuelve a entrar.'; end if;
  perform caza.reloj(s);
  select * into x from public.juegos_salas where id = s;
  jefe := x.creador = yo; q := x.datos; f := coalesce(q ->> 'fase', '');
  if accion in ('opciones', 'zona', 'empezar', 'siguiente', 'otra', 'parar', 'sin') and not jefe then raise exception 'Eso lo hace quien lleva la sala.' using errcode = '42501'; end if;

  if accion = 'opciones' then
    if x.estado <> 'esperando' then raise exception 'La partida ya ha empezado.'; end if;
    update public.juegos_salas set opciones = public.juegos_opciones('caza', x.opciones || d, x.dentro), actualizada_en = now() where id = s;
    return;
  elsif accion = 'zona' then
    if x.estado <> 'esperando' then raise exception 'La partida ya ha empezado.'; end if;
    if not coalesce((d ->> 'lat')::float8 between -80 and 80 and (d ->> 'lng')::float8 between -180 and 180 and (d ->> 'zlat')::float8 between -80 and 80 and (d ->> 'zlng')::float8 between -180 and 180, false) then raise exception 'Ese punto no vale.'; end if;
    if caza.metros((d ->> 'lat')::float8, (d ->> 'lng')::float8, (d ->> 'zlat')::float8, (d ->> 'zlng')::float8) > 5000 then raise exception 'La zona está muy lejos de la salida.'; end if;
    insert into caza.sitios values (s, (d ->> 'lat')::float8, (d ->> 'lng')::float8, left(coalesce(btrim(d ->> 'nombre'), ''), 60), (d ->> 'zlat')::float8, (d ->> 'zlng')::float8, least(2000, greatest(150, coalesce((d ->> 'zr')::float8, 850))))
      on conflict (sala) do update set lat = excluded.lat, lng = excluded.lng, nombre = excluded.nombre, zlat = excluded.zlat, zlng = excluded.zlng, zr = excluded.zr, en = clock_timestamp();
    update public.juegos_salas set opciones = x.opciones || '{"sitio": true}', actualizada_en = now() where id = s;
    return;
  elsif accion = 'soy' then
    if x.estado = 'esperando' and coalesce((d ->> 'iphone')::boolean, false) and not coalesce(q -> 'iphone', '[]') ? yo::text then perform public.juegos_poner(s, q || jsonb_build_object('iphone', coalesce(q -> 'iphone', '[]') || to_jsonb(yo))); end if;
    return;
  elsif accion = 'empezar' then
    if x.estado = 'esperando' then perform caza.monta(s, case when x.opciones ->> 'quien' = 'elegir' then (x.opciones ->> 'oculto')::uuid end); end if;
    return;
  elsif accion = 'siguiente' then
    if f = 'resultado' then perform caza.monta(s, (d ->> 'oculto')::uuid); end if;
    return;
  elsif accion = 'otra' then
    if f <> 'resultado' then return; end if;
    perform caza.borra(s, false);
    update public.juegos_salas set estado = 'esperando', datos = jsonb_build_object('puntos', q -> 'puntos', 'veces', q -> 'veces', 'oculto', q -> 'oculto', 'iphone', q -> 'iphone'), actualizada_en = now(), esperando_desde = clock_timestamp(),
      opciones = opciones || jsonb_build_object('sitio', exists (select 1 from caza.sitios z where z.sala = s)) where id = s;
    return;
  elsif accion = 'sin' then
    if (d ->> 'u')::uuid <> yo and (d ->> 'u')::uuid = any (x.dentro) then perform public.juegos_sin(s, (d ->> 'u')::uuid); end if;
    return;
  end if;

  if x.estado <> 'jugando' or f not in ('escondiendo', 'buscando') then
    if accion in ('punto', 'confirma', 'foto', 'codigo', 'parar', 'escondido', 'salida') then return; end if; -- ha acabado justo ahora
    raise exception 'Eso ya no toca.';
  end if;
  if accion = 'parar' then perform caza.termina(s, 'parada'); return; end if;
  if not q -> 'juegan' ? yo::text then raise exception 'Entras en la ronda siguiente.'; end if;
  select * into p from caza.partidas where sala = s for update;
  if not found then raise exception 'La ronda se ha perdido. Quien lleva la sala puede pararla y empezar otra.'; end if;

  if accion in ('punto', 'confirma', 'foto', 'escondido') then
    if p.oculto <> yo then raise exception 'Eso lo hace quien se esconde.' using errcode = '42501'; end if;
    if accion = 'foto' then
      i := (d ->> 'n')::integer; v := d ->> 'foto';
      if f <> 'buscando' or not coalesce((x.opciones ->> 'foto')::boolean, false) or i is null or i < 1 or not (i = p.k or (i = p.k + 1 and p.avisado = i)) then raise exception 'Esa foto ya no toca.'; end if;
      if v is null or v !~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/=]+$' or length(v) > 500000 then raise exception 'Esa foto no vale. Haz otra.'; end if;
      insert into caza.fotos values (s, i, v) on conflict (sala, n) do update set foto = excluded.foto, en = clock_timestamp();
      perform public.juegos_poner(s, q || jsonb_build_object('fotos', coalesce(q -> 'fotos', '{}') || jsonb_build_object(i::text, true), 'foto_en', caza.ms(clock_timestamp())));
      return;
    end if;
    p2 := caza.situa(p, d -> 'p', accion <> 'punto', coalesce((x.opciones ->> 'quieto')::boolean, false));
    if accion = 'escondido' and f = 'escondiendo' then p2.hasta := clock_timestamp(); p2.toca := p2.hasta;
    elsif accion = 'confirma' and p.avisado > p.k then p2.conf := p.avisado; end if;
    if accion = 'confirma' then p2.falta := false; end if;
    update caza.partidas z set (hasta, toca, conf, falta, lejos, fuera, malas, lat, lng, prec, en, clat, clng, rlat, rlng) = (p2.hasta, p2.toca, p2.conf, p2.falta, p2.lejos, p2.fuera, p2.malas, p2.lat, p2.lng, p2.prec, p2.en, p2.clat, p2.clng, p2.rlat, p2.rlng) where z.sala = s;
    if caza.visible(p2) is distinct from caza.visible(p) or p2.conf <> p.conf then
      perform public.juegos_poner(s, case when p2.conf > p.k then q - 'pide' else q end || jsonb_build_object('visible', caza.visible(p2)));
      if p2.fuera and not p.fuera then
        delete from public.avisos where origen = s and tipo = 'juegos-caza' and titulo = 'Fuera del círculo';
        perform public.avisar(array(select u::uuid from jsonb_array_elements_text(q -> 'juegan') u where u <> yo::text), 'juegos-caza', 'Fuera del círculo', caza.nombre(yo) || ' se ha salido. Ábrelo y lo ves en el mapa.', '#/juegos/sala/' || s, s);
      end if;
    end if;
    if accion = 'escondido' then perform caza.reloj(s); end if;
    return;
  end if;

  if p.oculto = yo then raise exception 'Eso lo hacen los demás.'; end if;
  if accion = 'salida' then
    if f = 'escondiendo' and not q -> 'listos' ? yo::text then perform public.juegos_poner(s, q || jsonb_build_object('listos', (q -> 'listos') || to_jsonb(yo))); end if;
  elsif accion = 'codigo' then
    if f <> 'buscando' then raise exception 'Todavía se está escondiendo.'; end if;
    insert into caza.intentos (sala, usuario) values (s, yo) on conflict do nothing;
    if exists (select 1 from caza.intentos z where z.sala = s and z.usuario = yo and z.hasta > clock_timestamp()) then return; end if;
    if upper(btrim(coalesce(d ->> 'c', ''))) = p.codigo then perform caza.termina(s, 'encontrado', yo);
    else update caza.intentos z set malos = z.malos + 1, seguidos = (z.seguidos + 1) % 2, hasta = case when z.seguidos = 1 then clock_timestamp() + interval '1 minute' end where z.sala = s and z.usuario = yo; end if;
  else raise exception 'Eso ya no toca.'; end if;
end $$;

-- Lo que le toca saber a cada uno. El punto exacto, solo mientras este a la vista (fuera, sin confirmar o alejado en "Quieto").
create function caza.mi(x public.juegos_salas, yo uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare p caza.partidas; m jsonb := '{}'; f text := x.datos ->> 'fase'; z caza.sitios; juega boolean := coalesce(x.datos -> 'juegan' ? yo::text, false);
begin
  if not yo = any (x.dentro) then return m; end if;
  select * into z from caza.sitios where sala = x.id;
  if found then m := jsonb_build_object('salida', jsonb_build_object('lat', z.lat, 'lng', z.lng, 'nombre', z.nombre), 'zona', jsonb_build_object('lat', z.zlat, 'lng', z.zlng, 'r', z.zr)); end if;
  if x.estado <> 'jugando' then return m; end if;
  select * into p from caza.partidas where sala = x.id;
  if p.sala is null then return m || '{"perdida": true}'; end if;
  if not juega and not (f = 'resultado' and coalesce(x.datos -> 'sin' ? yo::text, false)) then return m; end if;
  if f = 'resultado' then
    return m || jsonb_build_object('circulos', (select jsonb_agg(jsonb_build_object('lat', c.lat, 'lng', c.lng, 'r', c.r) order by c.n) from caza.circulos c where c.sala = x.id and c.n <= p.k),
      'recorrido', (select coalesce(jsonb_agg(jsonb_build_array(round(c.lat::numeric, 6), round(c.lng::numeric, 6)) order by c.en, c.id), '[]') from caza.puntos c where c.sala = x.id));
  end if;
  m := m || jsonb_build_object('circulo', (select jsonb_build_object('n', c.n, 'lat', c.lat, 'lng', c.lng, 'r', c.r) from caza.circulos c where c.sala = x.id and c.n = p.k),
    'prox', (select jsonb_build_object('n', c.n, 'lat', c.lat, 'lng', c.lng, 'r', c.r) from caza.circulos c where c.sala = x.id and c.n = p.k + 1));
  if p.oculto = yo then return m || jsonb_build_object('codigo', p.codigo, 'conf', p.conf, 'fallos', p.fallos); end if;
  return m || jsonb_build_object('malos', coalesce((select i.malos from caza.intentos i where i.sala = x.id and i.usuario = yo), 0),
    'espera', (select caza.ms(i.hasta) from caza.intentos i where i.sala = x.id and i.usuario = yo and i.hasta > clock_timestamp()),
    'punto', case when f = 'buscando' and caza.visible(p) is not null and p.lat is not null then jsonb_build_object('lat', p.lat, 'lng', p.lng, 'en', caza.ms(p.en)) end);
end $$;

-- Alguien sale (o le sacan) y alguien vuelve.
create function caza.sin(s uuid, u uuid) returns void language plpgsql security definer set search_path to '' as $$
declare x public.juegos_salas; d jsonb;
begin
  select * into x from public.juegos_salas where id = s; d := x.datos;
  if x.estado <> 'jugando' or not d ->> 'fase' in ('escondiendo', 'buscando') or not d -> 'juegan' ? u::text then return; end if;
  d := d || jsonb_build_object('juegan', (d -> 'juegan') - u::text, 'sin', coalesce(d -> 'sin', '[]') || to_jsonb(u), 'salio', jsonb_build_object('u', u, 'en', caza.ms(clock_timestamp())));
  if d ->> 'oculto' = u::text then perform caza.termina(s, 'abandona'); return; end if;
  perform public.juegos_poner(s, d);
  if jsonb_array_length(d -> 'juegan') < 2 then perform caza.termina(s, 'parada'); end if;
end $$;
create function caza.vuelve(s uuid, u uuid) returns void language plpgsql security definer set search_path to '' as $$
declare d jsonb;
begin
  select datos into d from public.juegos_salas where id = s and estado = 'jugando';
  if d ->> 'fase' in ('escondiendo', 'buscando') and d -> 'sin' ? u::text and d ->> 'oculto' <> u::text then
    perform public.juegos_poner(s, d || jsonb_build_object('juegan', (d -> 'juegan') || to_jsonb(u), 'sin', (d -> 'sin') - u::text));
  end if;
end $$;

-- Una foto pista, para quien juega la ronda.
create function public.caza_foto(s uuid, n integer) returns text language sql stable security definer set search_path to '' as $$
  select f.foto from caza.fotos f join public.juegos_salas x on x.id = f.sala where f.sala = s and f.n = caza_foto.n and x.estado = 'jugando' and auth.uid() = any (x.dentro) and x.datos -> 'juegan' ? auth.uid()::text and public.es_miembro() $$;

-- Al cerrarse la sala no queda nada.
create function caza.al_cerrar() returns trigger language plpgsql security definer set search_path to '' as $$ begin perform caza.borra(old.id); return null; end $$;
create trigger caza_cierra after update of estado on public.juegos_salas for each row when (new.estado = 'cerrada' and old.juego = 'caza') execute function caza.al_cerrar();
create trigger caza_borra after delete on public.juegos_salas for each row when (old.juego = 'caza') execute function caza.al_cerrar();
create function caza.caduca() returns void language plpgsql security definer set search_path to '' as $$
declare s uuid;
begin
  for s in select sala from caza.partidas where creada < clock_timestamp() - interval '115 minutes' loop
    if exists (select 1 from public.juegos_salas where id = s and estado = 'jugando' and datos ->> 'fase' <> 'resultado') then perform caza.termina(s, 'parada'); end if;
    perform caza.borra(s);
  end loop;
  delete from caza.sitios z where z.en < clock_timestamp() - interval '115 minutes' and not exists (select 1 from caza.partidas p where p.sala = z.sala);
  delete from caza.puntos where en < clock_timestamp() - interval '115 minutes';
  delete from caza.fotos where en < clock_timestamp() - interval '115 minutes';
end $$;

-- Los enganches en lo que ya habia.
do $$
declare c record; a text; b text;
begin
  for c in select * from (values
    ('public.juegos_minimo(text)', $a$j in ('ranking', 'telepatia')$a$, $a$j in ('ranking', 'telepatia', 'caza')$a$),
    ('public.juegos_nombre(text)', $a$when 'impostor' then 'El impostor'$a$, $a$when 'impostor' then 'El impostor' when 'caza' then 'La caza'$a$),
    ('public.juegos_visto(text)', $a$'contesta', 'impostor')$a$, $a$'contesta', 'impostor', 'caza')$a$),
    ('public.juegos_sala_abrir(text,uuid[])', $a$'contesta', 'impostor')$a$, $a$'contesta', 'impostor', 'caza')$a$),
    ('public.juegos_opciones(text,jsonb,uuid[])', $a$  elsif j = 'impostor' then$a$, $a$  elsif j = 'caza' then
    -- Los que no tienen equipo se reparten.
    return jsonb_build_object('modo', case when o ->> 'modo' in ('rapida', 'larga', 'medida') then o ->> 'modo' else 'normal' end,
      'min', case o ->> 'modo' when 'rapida' then 20 when 'larga' then 45 when 'medida' then least(90, greatest(10, coalesce((o ->> 'min')::integer, 30))) else 30 end,
      'cada', case o ->> 'modo' when 'rapida' then 2 when 'larga' then 7 when 'medida' then least(15, greatest(2, coalesce((o ->> 'cada')::integer, 5)), least(90, greatest(10, coalesce((o ->> 'min')::integer, 30))) / 2) else 5 end,
      'esconder', case when o ->> 'esconder' in ('5', '15') then (o ->> 'esconder')::integer else 10 end,
      'foto', coalesce((o ->> 'foto')::boolean, true), 'quieto', coalesce((o ->> 'quieto')::boolean, false), 'equipos', coalesce((o ->> 'equipos')::boolean, false), 'sitio', coalesce((o ->> 'sitio')::boolean, false),
      'quien', case when o ->> 'quien' = 'elegir' then 'elegir' else 'azar' end, 'oculto', case when (o ->> 'oculto')::uuid = any (para) then o -> 'oculto' end,
      'lados', coalesce((select jsonb_object_agg(u, case when o -> 'lados' ->> u::text in ('0', '1') then (o -> 'lados' ->> u::text)::integer else (w.pos % 2)::integer end) from unnest(para) with ordinality w(u, pos)), '{}'));
  elsif j = 'impostor' then$a$),
    ('public.juegos_hacer(uuid,text,jsonb,integer)', $a$  if not yo = any (x.dentro) then raise exception 'Has salido$a$, $a$  if x.juego = 'caza' then
    if r is null or r = x.ronda or accion in ('soy', 'opciones', 'zona') then perform caza.hacer(s, accion, d, x); end if;
    return;
  end if;
  if not yo = any (x.dentro) then raise exception 'Has salido$a$),
    ('public.juegos_estado(uuid,integer)', $a$  select * into x from public.juegos_salas c where c.id = s and yo = any (c.jugadores);$a$, $a$  perform caza.reloj(s);
  select * into x from public.juegos_salas c where c.id = s and yo = any (c.jugadores);$a$),
    -- En La caza los moviles van en el bolsillo: que no de senales quien lleva la sala no quiere decir que se haya ido.
    ('public.juegos_estado(uuid,integer)', $a$    if x.creador <> yo and not exists$a$, $a$    if x.creador <> yo and not (x.juego = 'caza' and x.estado = 'jugando') and not exists$a$),
    ('public.juegos_estado(uuid,integer)', $a$  if x.juego = 'probable' then$a$, $a$  if x.juego = 'caza' then m := caza.mi(x, yo);
  elsif x.juego = 'probable' then$a$),
    ('public.juegos_sin(uuid,uuid)', $a$  d := x.datos; f := d ->> 'fase';$a$, $a$  if x.juego = 'caza' then perform caza.sin(s, u); return; end if;
  d := x.datos; f := d ->> 'fase';$a$),
    ('public.juegos_sala_entrar(uuid,text)', $a$    d := x.datos;$a$, $a$    if x.juego = 'caza' then perform caza.vuelve(x.id, auth.uid()); end if;
    d := x.datos;$a$),
    ('public.juegos_salas_cerrar()', $a$  update public.juegos_salas s set estado = 'cerrada' where s.estado <> 'cerrada' and$a$, $a$  perform caza.caduca();
  update public.juegos_salas s set estado = 'cerrada' where s.estado <> 'cerrada' and not (s.juego = 'caza' and s.estado = 'jugando' and s.datos ->> 'fase' in ('escondiendo', 'buscando')) and$a$),
    ('public.avisos_tipos()', $a$'juegos-invita',$a$, $a$'juegos-invita', 'juegos-caza',$a$),
    -- Los de una partida en marcha llegan tambien con el "no molestar": sin ellos se pierde la ronda.
    ('public.push_tomar()', $a$and not public.aviso_en_silencio(x.usuario)$a$, $a$and (x.tipo = 'juegos-caza' or not public.aviso_en_silencio(x.usuario))$a$),
    ('public.avisos_reloj()', $a$where q.estado = 'espera' and not q.guardado$a$, $a$where q.estado = 'espera' and q.tipo <> 'juegos-caza' and not q.guardado$a$)
  ) z(f, de, por) loop
    a := pg_catalog.pg_get_functiondef(c.f::regprocedure); b := replace(a, c.de, c.por);
    if (length(a) - length(replace(a, c.de, ''))) / length(c.de) <> 1 then raise exception 'No encuentro una vez en %: %', c.f, c.de; end if;
    execute b;
  end loop;
end $$;

revoke execute on all functions in schema caza from public;
revoke execute on function public.caza_tic(), public.caza_foto(uuid, integer) from public, anon, authenticated;
grant execute on function public.caza_foto(uuid, integer) to authenticated;
