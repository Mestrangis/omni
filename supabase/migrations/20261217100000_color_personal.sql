-- Color personal de cada persona: se asigna solo al registrarse (el primero libre de la paleta)
-- y cada uno lo puede cambiar en Perfil. La paleta es la misma que web/js/core/gente.js (PALETA_PERSONAS).

alter table public.usuarios add column color text check (color ~ '^#[0-9A-F]{6}$');

create function public.color_libre() returns text
language sql stable set search_path = '' as $$
  with paleta(color, orden) as (
    select c, o from unnest(array[
      '#2E6BF0', '#F2543D', '#F5B21B', '#19B7B0', '#E2378E', '#9BD12E', '#FF7A1A', '#4CC3F5', '#F4EAD5',
      '#E8443A', '#1E4FB8', '#FF9A85', '#C98B00', '#0E8580', '#F584BD', '#6E9B12', '#C75A00', '#1F8FC4'
    ]) with ordinality as t(c, o)
  )
  select coalesce(
    (select p.color from paleta p
      where not exists (select 1 from public.usuarios u where u.color = p.color and u.activo)
      order by p.orden limit 1),
    (select p.color from paleta p where p.orden = 1 + (select count(*) from public.usuarios) % 18))
$$;

create function public.usuarios_color() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.color is null then new.color := public.color_libre(); end if;
  return new;
end $$;

create trigger usuarios_color before insert on public.usuarios
  for each row execute function public.usuarios_color();

-- Los que ya estan, por orden de llegada.
do $$
declare r record;
begin
  for r in select id from public.usuarios where color is null order by creado_en, id loop
    update public.usuarios set color = public.color_libre() where id = r.id;
  end loop;
end $$;

grant update (nombre, foto_url, color) on public.usuarios to authenticated;
revoke execute on function public.color_libre(), public.usuarios_color() from public, anon, authenticated;
