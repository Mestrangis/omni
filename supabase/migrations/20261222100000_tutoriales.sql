-- Tutoriales: pocas pantallas por sitio, con textos que el admin edita desde el panel.
-- Cada pantalla tiene un id fijo (de el depende su ilustracion en la app); el admin cambia el titulo y el texto.
-- "defecto" guarda los textos originales para poder restaurarlos. Lo que ha visto cada uno, en su perfil.

create table public.tutoriales (
  id text primary key,
  nombre text not null,
  pantallas jsonb not null check (jsonb_typeof(pantallas) = 'array'),
  defecto jsonb not null,
  actualizado_en timestamptz not null default now()
);
alter table public.tutoriales enable row level security;
create policy "el grupo lee los tutoriales" on public.tutoriales for select to authenticated using (public.es_miembro());
revoke all on public.tutoriales from anon, authenticated;
grant select on public.tutoriales to authenticated;
grant all on public.tutoriales to service_role;

alter table public.usuarios add column tutoriales_vistos text[] not null default '{}';

-- Marca un tutorial como visto por quien llama: "cartas-crear" o, si tiene variante, "cartas-crear:rapido".
create function public.tutorial_visto(t text) returns void
language sql security definer set search_path = '' as $$
  update public.usuarios set tutoriales_vistos = array_append(tutoriales_vistos, t)
  where id = auth.uid() and activo and not (t = any (tutoriales_vistos))
    and exists (select 1 from public.tutoriales where id = split_part(t, ':', 1)) and char_length(t) <= 60
$$;

-- El admin cambia los textos: textos = [{ id, titulo, texto }]. Solo se tocan las pantallas que ya existen.
-- Con textos = null se vuelve a los originales.
create function public.tutorial_guardar(t text, textos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.es_admin() then raise exception 'Solo el admin cambia los tutoriales' using errcode = '42501'; end if;
  if textos is null then
    update public.tutoriales set pantallas = defecto, actualizado_en = now() where id = t returning pantallas into r;
    return r;
  end if;
  if exists (select 1 from jsonb_array_elements(textos) x
      where char_length(btrim(coalesce(x ->> 'titulo', ''))) not between 1 and 60
         or char_length(btrim(coalesce(x ->> 'texto', ''))) not between 1 and 400) then
    raise exception 'Cada pantalla necesita un título (hasta 60 letras) y un texto (hasta 400).';
  end if;
  update public.tutoriales k set actualizado_en = now(), pantallas = (
    select jsonb_agg(case when x.n is null then p
      else p || jsonb_build_object('titulo', btrim(x.n ->> 'titulo'), 'texto', btrim(x.n ->> 'texto')) end order by o)
    from jsonb_array_elements(k.pantallas) with ordinality e(p, o)
    left join lateral (select n from jsonb_array_elements(textos) n where n ->> 'id' = p ->> 'id' limit 1) x on true)
  where k.id = t returning pantallas into r;
  if r is null then raise exception 'No existe ese tutorial'; end if;
  return r;
end $$;

revoke execute on function public.tutorial_visto(text), public.tutorial_guardar(text, jsonb) from public, anon;
grant execute on function public.tutorial_visto(text), public.tutorial_guardar(text, jsonb) to authenticated;

-- Textos por defecto. "solo": la pantalla solo sale en ese modo (los atajos, en el modo rapido).
insert into public.tutoriales (id, nombre, pantallas, defecto)
select id, nombre, p, p from (values
('cartas', 'Cartas · Cómo descubrir', $j$[
  {"id": "que", "titulo": "Cartas del grupo", "texto": "Cartas coleccionables de la gente y las cosas que nos vamos encontrando. Cada una tiene su rareza, sus estadísticas y la firma de quien la creó."},
  {"id": "conseguir", "titulo": "Se consiguen adivinando", "texto": "Cada carta esconde claves secretas. Escribe palabras en Descubrir y pulsa Revelar: si aciertas las claves que hacen falta, la carta es tuya."},
  {"id": "claves", "titulo": "Da igual cómo lo escribas", "texto": "Cada clave admite varias formas: «fuego», «en llamas», «on fire». Mayúsculas, tildes y erratas pequeñas no cuentan. Eso sí: hay que acertarlas en la misma búsqueda."},
  {"id": "camino", "titulo": "Vas por buen camino", "texto": "Si aciertas alguna clave pero no las suficientes, la carta sale velada con lo que llevas (2/3) y se guarda en Casi encontradas. Con las mismas palabras puede haber más cartas: vuelve a pulsar Revelar."},
  {"id": "pistas", "titulo": "Pistas y comunitarias", "texto": "Cada lunes salen palabras sueltas de cartas que nadie ha descubierto. Las comunitarias se desbloquean para todos cuando alguien las descubre. Las regaladas no cuentan como descubiertas."}
]$j$::jsonb),
('cartas-crear', 'Cartas · Cómo crear', $j$[
  {"id": "basico", "titulo": "Lo básico", "texto": "Foto, nombre, descripción, rareza y estadísticas. Vamos con un ejemplo: «Miguel en llamas», épica, con un Peligro que da miedo."},
  {"id": "claves", "titulo": "Las claves", "texto": "Son las ideas que hay que adivinar. Clave 1, quién: miguel, michael, mitchell. Clave 2, qué le pasaba: fuego, en llamas, on fire. Clave 3, dónde: timate, discoteca."},
  {"id": "variantes", "titulo": "Variantes", "texto": "Dentro de cada clave, todas las formas en que alguien podría decirlo. No hacen la carta más fácil: solo evitan que alguien acierte la idea y falle por la forma. Cuantas más, más justa."},
  {"id": "necesarias", "titulo": "Claves necesarias", "texto": "Tú decides cuántas hay que acertar a la vez. Con «2 de 3» basta con «miguel fuego». Con «3 de 3» también hace falta el sitio. Más claves necesarias, carta más difícil."},
  {"id": "consejo", "titulo": "Piensa como el grupo", "texto": "Escribe las claves como las diría cualquiera de nosotros. Las cartas imposibles acaban en el tablón de pistas, y el admin puede castigar a quien las creó."},
  {"id": "comunitaria", "titulo": "Comunitaria", "texto": "Si la marcas, quien la descubra primero la desbloquea para todos. La gloria, para uno; la carta, para el grupo."},
  {"id": "atajos", "solo": "rapido", "titulo": "Atajos del modo rápido", "texto": "Enter pasa al siguiente campo. En las claves, Enter añade otra variante, Enter en vacío empieza una clave nueva y otro Enter en vacío termina. Rareza con las teclas 1 a 5. Ctrl+Enter guarda y pasa a la siguiente."}
]$j$::jsonb),
('porras', 'Porras', $j$[
  {"id": "pregunta", "titulo": "Una pregunta, una fecha", "texto": "Alguien plantea algo que pasará («¿Cuántos días dura Pablo con su novia?») y pone una fecha límite para apostar."},
  {"id": "apuesta", "titulo": "Apuesta a ciegas", "texto": "Apuestas una vez: un número, una fecha o una opción. Puedes cambiarla hasta el cierre, y nadie ve las apuestas de los demás hasta entonces."},
  {"id": "resultado", "titulo": "Llega la verdad", "texto": "Cuando se sabe qué pasó, el creador pone el resultado. Gana quien acierte o, si nadie lo clava, quien más se acerque."},
  {"id": "honor", "titulo": "Solo por honor", "texto": "Aquí no se juega nada más que el orgullo: cada victoria suma en el Cuadro de honor, y eso pesa más que el dinero."}
]$j$::jsonb)
) v(id, nombre, p);

