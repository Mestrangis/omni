-- Tema de la base, acento y fondo propio de cada persona (Perfil > Ajustes > Tema). Lo edita cada uno en su fila.
alter table public.usuarios add column apariencia jsonb not null default '{}'::jsonb;
alter table public.usuarios add constraint usuarios_apariencia_ok check (
  jsonb_typeof(apariencia) = 'object' and pg_column_size(apariencia) < 2000
  and coalesce(apariencia ->> 'tema', 'clasico') in ('clasico', 'grafito', 'tapete', 'cartel', 'nacar', 'atardecer', 'neon', 'papel', 'foto')
  and coalesce(apariencia ->> 'acento', '#000000') ~ '^#[0-9A-Fa-f]{6}$'
  and coalesce(apariencia ->> 'foto', 'https://res.cloudinary.com/x') ~ '^https://res\.cloudinary\.com/[^"''()\\[:space:]]+$'
  and coalesce(apariencia ->> 'textos', 'auto') in ('auto', 'claro', 'oscuro')
  and (not apariencia ? 'velo' or (jsonb_typeof(apariencia -> 'velo') = 'number' and (apariencia ->> 'velo')::numeric between 0 and 80))
);
grant update (nombre, foto_url, color, barra, inicio_contadores, apariencia) on public.usuarios to authenticated;
