-- Mas diales para Sintonia: ahora cada persona recibe el suyo al empezar. Se carga una sola vez; se cambian desde la app y el panel de admin.
insert into public.juegos_entradas (bote, texto, normal, extra)
  select x.b, p.v ->> 'texto', p.v ->> 'normal', nullif(p.v -> 'extra', 'null') from (select 'diales', k.a, jsonb_build_object('der', k.b) from (values
  ('Frío', 'Caliente'), ('Barato', 'Caro'), ('Blando', 'Duro'), ('Huele mal', 'Huele bien'), ('Aburrido', 'Divertido'),
  ('Fácil', 'Difícil'), ('Inútil', 'Imprescindible'), ('Pasado de moda', 'De moda'), ('Da pena', 'Da envidia'), ('Lento', 'Rápido'),
  ('Silencioso', 'Ruidoso'), ('De pobres', 'De ricos'), ('Normal', 'Rarísimo'), ('Sano', 'Fatal para la salud'), ('Seguro', 'Peligroso'),
  ('Para niños', 'Para mayores'), ('Feo', 'Bonito'), ('Mala comida', 'Manjar'), ('Relajante', 'Estresante'), ('Olvidable', 'Inolvidable'),
  ('Se hace en privado', 'Se hace en público'), ('Película mala', 'Peliculón'), ('Mal regalo', 'Regalazo'), ('Excusa mala', 'Excusa perfecta'), ('No da miedo', 'Da pánico'),
  ('Pequeño', 'Enorme'), ('Trabajo horrible', 'Trabajo soñado'), ('Perdonable', 'Imperdonable'), ('De día', 'De noche'), ('Mentira', 'Verdad absoluta'),
  ('Mal compañero de piso', 'Compañero ideal'), ('Ducha rápida', 'Baño de dos horas'), ('Se come con las manos', 'Se come con cubiertos'), ('De verano', 'De invierno'), ('Vergonzoso', 'Para presumir')
) k(a, b)) x(b, t, e), lateral (select public.juegos_preparar(x.b, x.t, x.e) v) p
  on conflict do nothing;
