-- Llegar a una sala en una sola peticion: que juego es, entrar si hace falta y como esta para mi. Eran cuatro por movil,
-- y con quince entrando a la vez se notaba.
create function public.juegos_sala_llegar(s uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.es_miembro() then raise exception 'No tienes permiso para hacer esto.' using errcode = '42501'; end if;
  r := public.juegos_estado(s, -1);
  if r is null or (r #>> '{sala,estado}' <> 'cerrada' and not (r #> '{sala,dentro}') ? auth.uid()::text) then
    perform public.juegos_sala_entrar(s, null);
    r := public.juegos_estado(s, -1);
  end if;
  return r;
end $$;
revoke execute on function public.juegos_sala_llegar(uuid) from public, anon;
grant execute on function public.juegos_sala_llegar(uuid) to authenticated;
notify pgrst, 'reload schema';
