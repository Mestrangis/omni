-- Herramienta Capsulas: mensajes, fotos y predicciones que nadie puede leer hasta su fecha, ni quien las deja ni el admin.

-- Lo que se ve mientras esta sellada: quien, para quien y cuando. Nada de aqui puede dar pistas de lo que hay dentro.
create table public.capsulas (
  id uuid primary key default gen_random_uuid(),
  autor uuid references public.usuarios (id) on delete set null,
  para uuid[] check (para is null or cardinality(para) between 1 and 200), -- null: todo el grupo, tambien quien entre despues
  creado_en timestamptz not null default now(),
  abre timestamptz not null,
  aviso_en timestamptz not null, -- el dia que se abre, por la manana
  avisada boolean not null default false,
  abierta_en timestamptz,        -- la primera vez que alguien la abre, y quien
  abierta_por uuid references public.usuarios (id) on delete set null,
  cambios integer not null default 0 -- se toca con cada voto: es lo que se escucha en directo
);
create index on public.capsulas (aviso_en) where not avisada;

-- Lo de dentro. No esta en Realtime ni tiene permisos de escritura, y solo se lee por la politica de abajo.
create table public.capsulas_contenido (
  capsula uuid primary key references public.capsulas (id) on delete cascade,
  mensaje text not null default '' check (char_length(mensaje) <= 1000),
  fotos text[] not null default '{}' check (cardinality(fotos) <= 10),
  predicciones jsonb not null default '[]' -- [{ t: frase, v: { persona: true o false } }]
);
-- Quien la ha abierto ya con su gesto.
create table public.capsulas_aperturas (
  capsula uuid not null references public.capsulas (id) on delete cascade,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  abierta_en timestamptz not null default now(),
  primary key (capsula, usuario)
);
-- Quien ha apagado "Avisarme el dia que se abra".
create table public.capsulas_sin_aviso (
  capsula uuid not null references public.capsulas (id) on delete cascade,
  usuario uuid not null references public.usuarios (id) on delete cascade,
  primary key (capsula, usuario)
);
create table public.capsulas_ajustes (
  id integer primary key default 1 check (id = 1),
  max_anos integer not null default 5 check (max_anos between 1 and 50)
);
insert into public.capsulas_ajustes default values;

-- El candado: ha llegado la fecha, es para esta persona (o suya) y ya la ha abierto. Sin excepcion para el autor ni el admin.
create function public.capsulas_leible(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and exists (select 1 from public.capsulas x join public.capsulas_aperturas a on a.capsula = x.id and a.usuario = auth.uid()
    where x.id = c and x.abre <= now() and (x.autor = auth.uid() or x.para is null or auth.uid() = any (x.para)))
$$;

alter table public.capsulas enable row level security;
alter table public.capsulas_contenido enable row level security;
alter table public.capsulas_aperturas enable row level security;
alter table public.capsulas_sin_aviso enable row level security;
alter table public.capsulas_ajustes enable row level security;
create policy "se ve que existe" on public.capsulas for select to authenticated
  using ((select public.es_miembro()) and (autor = (select auth.uid()) or para is null or (select auth.uid()) = any (para)));
create policy "el contenido, solo abierta" on public.capsulas_contenido for select to authenticated using (public.capsulas_leible(capsula));
create policy "mis aperturas" on public.capsulas_aperturas for select to authenticated using (usuario = (select auth.uid()) and (select public.es_miembro()));
create policy "mis avisos apagados" on public.capsulas_sin_aviso for select to authenticated using (usuario = (select auth.uid()) and (select public.es_miembro()));
create policy "el maximo lo ve el grupo" on public.capsulas_ajustes for select to authenticated using ((select public.es_miembro()));
-- El contenido, ni para la clave de servicio de las funciones: no le hace falta a ninguna.
revoke all on public.capsulas, public.capsulas_contenido, public.capsulas_aperturas, public.capsulas_sin_aviso, public.capsulas_ajustes from anon, authenticated, service_role;
grant select on public.capsulas, public.capsulas_contenido, public.capsulas_aperturas, public.capsulas_sin_aviso, public.capsulas_ajustes to authenticated;
alter publication supabase_realtime add table public.capsulas;

-- Avisos
alter table public.avisos drop constraint avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago',
  'tierlists-nueva', 'porras-nueva', 'porras-resultado', 'bingo-invita', 'bingo-canta', 'piques-duelo', 'piques-trono', 'capsulas-abre'));
alter table public.avisos_apagados drop constraint avisos_apagados_tipo_check;
alter table public.avisos_apagados add constraint avisos_apagados_tipo_check check (tipo in ('cuentas-grupo', 'cuentas-gasto', 'cuentas-pago',
  'tierlists-nueva', 'porras-nueva', 'porras-resultado', 'bingo-invita', 'bingo-canta', 'piques-duelo', 'piques-trono', 'capsulas-abre'));

-- d: { mensaje, fotos: [url], predicciones: [frase], para: null o [ids], dia: 'AAAA-MM-DD' }. Se abre a las 00:00 de ese dia.
create function public.capsula_crear(d jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r uuid; hoy date := (now() at time zone 'Europe/Madrid')::date; dia date; tope integer; texto text := btrim(coalesce(d ->> 'mensaje', '')); gente uuid[];
  fotos text[] := array(select v from jsonb_array_elements_text(coalesce(nullif(d -> 'fotos', 'null'), '[]')) with ordinality q(v, o) order by o);
  frases text[] := array(select btrim(v) from jsonb_array_elements_text(coalesce(nullif(d -> 'predicciones', 'null'), '[]')) with ordinality q(v, o) where btrim(v) <> '' order by o);
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  dia := (d ->> 'dia')::date;
  select max_anos into tope from public.capsulas_ajustes;
  if dia is null or dia <= hoy then raise exception 'Elige un día a partir de mañana.'; end if;
  if dia > (hoy + make_interval(years => tope))::date then raise exception 'Como mucho puede tardar % en abrirse.', case tope when 1 then '1 año' else tope || ' años' end; end if;
  if texto = '' and cardinality(fotos) = 0 and cardinality(frases) = 0 then raise exception 'Mete algo en la cápsula: un mensaje, fotos o una predicción.'; end if;
  if char_length(texto) > 1000 then raise exception 'El mensaje es demasiado largo (máximo 1000 letras).'; end if;
  if cardinality(fotos) > 10 or cardinality(frases) > 10 then raise exception 'Como mucho, 10 fotos y 10 predicciones.'; end if;
  if exists (select 1 from unnest(fotos) f where f !~ '^https://res\.cloudinary\.com/[^\s"''()<>]+$') then raise exception 'Alguna foto no se ha subido bien.'; end if;
  if exists (select 1 from unnest(frases) f where char_length(f) > 140) then raise exception 'Las predicciones, de 140 letras como mucho.'; end if;
  if jsonb_typeof(d -> 'para') = 'array' then
    gente := array(select distinct v::uuid from jsonb_array_elements_text(d -> 'para') v);
    if cardinality(gente) = 0 then raise exception 'Elige para quién es.'; end if;
    if exists (select 1 from unnest(gente) g where not exists (select 1 from public.usuarios u where u.id = g and u.activo)) then raise exception 'Alguna de esas personas ya no está en el grupo.'; end if;
  end if;
  insert into public.capsulas (autor, para, abre, aviso_en)
    values (auth.uid(), gente, dia::timestamp at time zone 'Europe/Madrid', (dia::timestamp + interval '9 hours') at time zone 'Europe/Madrid') returning id into r;
  insert into public.capsulas_contenido (capsula, mensaje, fotos, predicciones)
    values (r, texto, fotos, coalesce((select jsonb_agg(jsonb_build_object('t', f, 'v', '{}'::jsonb) order by o) from unnest(frases) with ordinality q(f, o)), '[]'));
  return r;
end $$;

-- Solo quien la dejo y solo mientras esta sellada. No hay forma de editarla.
create function public.capsula_borrar(c uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.capsulas where id = c and autor = auth.uid() and abre > now() and public.es_miembro();
  if not found then raise exception 'Solo puede borrarla quien la dejó, y mientras está sellada.'; end if;
end $$;

-- El gesto de abrir: lo apunta y, la primera vez, queda en la capsula.
create function public.capsula_abrir(c uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.capsulas;
begin
  select * into x from public.capsulas where id = c and public.es_miembro() and (autor = auth.uid() or para is null or auth.uid() = any (para)) for update;
  if not found then raise exception 'Esa cápsula no existe.'; end if;
  if x.abre > now() then raise exception 'Todavía está sellada.'; end if;
  insert into public.capsulas_aperturas (capsula, usuario) values (c, auth.uid()) on conflict do nothing;
  if x.abierta_en is null then update public.capsulas set abierta_en = now(), abierta_por = auth.uid() where id = c; end if;
end $$;

-- Votar "se cumplio" en la prediccion n (desde 0). si null: quitar el voto. Solo los destinatarios.
create function public.capsula_votar(c uuid, n integer, si boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.capsulas; yo text := auth.uid()::text;
begin
  select * into x from public.capsulas where id = c for update;
  if not found or not public.capsulas_leible(c) then raise exception 'Primero hay que abrirla.'; end if;
  if x.para is not null and not auth.uid() = any (x.para) then raise exception 'Solo votan las personas para las que es.'; end if;
  update public.capsulas_contenido k set predicciones = jsonb_set(k.predicciones, array[n::text, 'v'],
      case when si is null then (k.predicciones -> n -> 'v') - yo else (k.predicciones -> n -> 'v') || jsonb_build_object(yo, si) end)
    where k.capsula = c and n >= 0 and n < jsonb_array_length(k.predicciones);
  if not found then raise exception 'Esa predicción no existe.'; end if;
  update public.capsulas set cambios = cambios + 1 where id = c;
end $$;

create function public.capsula_avisarme(c uuid, si boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.capsulas where id = c and public.es_miembro() and (autor = auth.uid() or para is null or auth.uid() = any (para))) then raise exception 'Esa cápsula no existe.'; end if;
  if si then delete from public.capsulas_sin_aviso where capsula = c and usuario = auth.uid();
  else insert into public.capsulas_sin_aviso values (c, auth.uid()) on conflict do nothing; end if;
end $$;

-- Cada 5 minutos: avisa de las que se abren hoy a quien no lo haya apagado ni la haya abierto ya.
create function public.capsulas_avisar() returns void
language plpgsql security definer set search_path = '' as $$
declare c public.capsulas; a uuid[]; dejada text;
begin
  for c in select * from public.capsulas where not avisada and aviso_en <= now() and abre <= now() order by abre for update skip locked loop
    a := array(select u.id from public.usuarios u where (u.id = c.autor or c.para is null or u.id = any (c.para))
      and not exists (select 1 from public.capsulas_sin_aviso s where s.capsula = c.id and s.usuario = u.id)
      and not exists (select 1 from public.capsulas_aperturas s where s.capsula = c.id and s.usuario = u.id));
    dejada := 'Dejada el ' || to_char(c.creado_en at time zone 'Europe/Madrid', 'FMDD/MM/YYYY') || '. Ya puedes abrirla.';
    perform public.avisar(array_remove(a, c.autor), 'capsulas-abre', 'Se abre hoy la cápsula de ' || coalesce((select nombre from public.usuarios where id = c.autor), 'alguien que ya no está'), dejada, '#/capsulas/' || c.id, c.id);
    if c.autor = any (a) then perform public.avisar(array[c.autor], 'capsulas-abre', 'Se abre hoy tu cápsula', dejada, '#/capsulas/' || c.id, c.id); end if;
    update public.capsulas set avisada = true where id = c.id;
  end loop;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('capsulas-avisar', '*/5 * * * *', 'select public.capsulas_avisar()');
  end if;
end $$;

create function public.capsulas_admin_maximo(anos integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo el admin puede hacer esto.' using errcode = '42501'; end if;
  if anos is null or anos not between 1 and 50 then raise exception 'Pon de 1 a 50 años.'; end if;
  update public.capsulas_ajustes set max_anos = anos where id = 1;
end $$;

revoke execute on function public.capsulas_leible(uuid), public.capsula_crear(jsonb), public.capsula_borrar(uuid), public.capsula_abrir(uuid), public.capsula_votar(uuid, integer, boolean),
  public.capsula_avisarme(uuid, boolean), public.capsulas_avisar(), public.capsulas_admin_maximo(integer) from public, anon, authenticated, service_role;
grant execute on function public.capsulas_leible(uuid), public.capsula_crear(jsonb), public.capsula_borrar(uuid), public.capsula_abrir(uuid), public.capsula_votar(uuid, integer, boolean),
  public.capsula_avisarme(uuid, boolean), public.capsulas_admin_maximo(integer) to authenticated;
