-- Tier visszaállítás (manager): a visszaállítás a result_history táblába is ír (source = 'rollback'),
-- hogy a Defensek és a következő visszaállítás a helyes állapotot lássa. Futtasd le egyszer a Supabase SQL Editorban,
-- ha a visszaállítás után a szerver naplójában "rollback history" hibát látsz (vagyis a source oszlopra CHECK szabály van).
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'result_history'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%source%'
  loop
    execute format('alter table result_history drop constraint %I', c.conname);
  end loop;
end $$;
