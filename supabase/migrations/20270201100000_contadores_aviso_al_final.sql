-- El aviso de los marcadores sale al guardar y no a mitad: si no, un movil podia preguntar antes de que la suma estuviera y quedarse sin verla.
do $$ declare t text; begin
  foreach t in array array['contador_entradas', 'contadores', 'contador_miembros', 'contador_participantes'] loop
    execute format('drop trigger difunde on public.%I', t);
    execute format('create constraint trigger difunde after insert or update or delete on public.%I deferrable initially deferred for each row execute function public.contadores_difunde()', t);
  end loop;
end $$;
