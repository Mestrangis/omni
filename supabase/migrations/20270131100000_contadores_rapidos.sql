-- Leer los marcadores costaba 80 ms con solo 55 anotaciones, porque el permiso se miraba fila por fila (y otra vez en cada tabla): con quince
-- moviles a la vez se atascaba la base. Ahora se calcula una vez por consulta que marcadores ve cada cual. Quien ve que no cambia.
create function public.contadores_mios() returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k.id), '{}') from public.contadores k where public.contador_ve(k.id) $$;
revoke execute on function public.contadores_mios() from public, anon;
grant execute on function public.contadores_mios() to authenticated;
alter policy "ver entradas" on public.contador_entradas using (contador_id = any ((select public.contadores_mios())::uuid[]));
alter policy "ver miembros" on public.contador_miembros using (contador_id = any ((select public.contadores_mios())::uuid[]));
alter policy "ver participantes" on public.contador_participantes using (contador_id = any ((select public.contadores_mios())::uuid[]));

do $$ declare a text := pg_get_functiondef('public.competiciones_estado(uuid[])'::regprocedure); b text;
begin
  b := replace(a, 'where tipo = ''competicion'' and (', 'where tipo = ''competicion'' and id = any ((select public.contadores_mios())::uuid[]) and (');
  if a = b then raise exception 'competiciones_estado no es la esperada'; end if;
  execute b;
end $$;
alter function public.competiciones_estado(uuid[]) security definer;
notify pgrst, 'reload schema';
