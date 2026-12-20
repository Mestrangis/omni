-- Contadores: tema (capa animada, letra del numero y colores). Sin tema (null) todo queda como estaba.
-- El tema solo es un nombre: si la app no lo conoce, el contador se ve sin tema.
alter table public.contadores
  add column tema text check (tema ~ '^[a-z]{2,20}$'),
  add column tema_letra boolean not null default true,    -- el numero usa la letra del tema (si no, la elegida)
  add column tema_suma boolean not null default true,     -- animacion del tema al sumar
  add column tema_quieto boolean not null default false;  -- en la lista, la capa no se mueve
grant insert (tema, tema_letra, tema_suma, tema_quieto), update (tema, tema_letra, tema_suma, tema_quieto) on public.contadores to authenticated;

-- Igual que antes, con el tema. Una version vieja de la app no manda "tema" y entonces no se toca.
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
      periodo_fin = coalesce((d ->> 'periodo_fin')::integer, periodo_fin), zona = coalesce(d ->> 'zona', zona),
      tema = case when d ? 'tema' then d ->> 'tema' else tema end,
      tema_letra = coalesce((d ->> 'tema_letra')::boolean, tema_letra),
      tema_suma = coalesce((d ->> 'tema_suma')::boolean, tema_suma),
      tema_quieto = coalesce((d ->> 'tema_quieto')::boolean, tema_quieto)
    where id = v_id;
    if not found then raise exception 'No puedes editar este marcador'; end if;
  else
    insert into public.contadores (id, titulo, tipo, sujeto_usuario, sujeto_texto, valor_inicial, desde, hasta,
      imagen_url, color_fondo, color_numero, tipografia, visibilidad, grupo_permiso, mostrar_desde,
      abierta, periodo, periodo_inicio, periodo_fin, zona, tema, tema_letra, tema_suma, tema_quieto)
    values (v_id, d ->> 'titulo', d ->> 'tipo', (d ->> 'sujeto_usuario')::uuid, d ->> 'sujeto_texto',
      coalesce((d ->> 'valor_inicial')::integer, 0), (d ->> 'desde')::timestamptz, (d ->> 'hasta')::timestamptz,
      d ->> 'imagen_url', d ->> 'color_fondo', d ->> 'color_numero', d ->> 'tipografia',
      d ->> 'visibilidad', d ->> 'grupo_permiso', coalesce((d ->> 'mostrar_desde')::boolean, true),
      coalesce((d ->> 'abierta')::boolean, true), coalesce(d ->> 'periodo', 'noche'),
      coalesce((d ->> 'periodo_inicio')::integer, 1080), coalesce((d ->> 'periodo_fin')::integer, 480),
      coalesce(d ->> 'zona', 'Europe/Madrid'), d ->> 'tema', coalesce((d ->> 'tema_letra')::boolean, true),
      coalesce((d ->> 'tema_suma')::boolean, true), coalesce((d ->> 'tema_quieto')::boolean, false));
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
