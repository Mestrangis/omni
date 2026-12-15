-- Herramientas fijadas en la barra inferior de cada persona (hasta 3, por su id de tools/manifiesto.js).
-- null = las de por defecto. Se guarda en el perfil para que sea la misma en todos sus dispositivos.
alter table public.usuarios add column barra text[]
  check (barra is null or (cardinality(barra) <= 3 and array_to_string(barra, ',') ~ '^([a-z]+(,[a-z]+)*)?$'));

grant update (nombre, foto_url, color, barra) on public.usuarios to authenticated;
