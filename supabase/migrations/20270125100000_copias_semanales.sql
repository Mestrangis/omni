-- Las copias pasan a ser una por semana, en la madrugada del lunes.
create or replace function public.copia_anotar(ok boolean, archivo text, bytes bigint, filas integer, detalle text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.copias_hechas (ok, archivo, bytes, filas, detalle) values (ok, left(archivo, 100), bytes, filas, left(detalle, 300));
  delete from public.copias_hechas c where c.en < now() - interval '400 days';
  if not ok then perform public.copia_avisar('Ha fallado la copia de seguridad', 'La copia de esta semana no se ha guardado bien. Las anteriores siguen a salvo.'); end if;
end $$;
create or replace function public.copias_vigilar() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.copias_hechas c where c.ok and c.en > now() - interval '8 days')
    and public.aviso_una_vez('copia:' || (now() at time zone 'Europe/Madrid')::date) then
    perform public.copia_avisar('Faltan copias de seguridad', 'Hace más de una semana que no se guarda ninguna copia de la base de datos.');
  end if;
end $$;
