-- Küldetések / Zseton bolt (előzetes, csak manager). Futtasd le egyszer a Supabase SQL Editorban.
create table if not exists quest_wallets (
  discord_id text primary key,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists quest_purchases (
  id bigserial primary key,
  discord_id text not null,
  item text not null,
  price integer not null,
  created_at timestamptz not null default now()
);
create index if not exists quest_purchases_did on quest_purchases (discord_id, id desc);
alter table quest_wallets enable row level security;
alter table quest_purchases enable row level security;

-- Zseton napló: honnan érkezett a zseton (jóváírások)
create table if not exists quest_ledger (
  id bigserial primary key,
  discord_id text not null,
  amount integer not null,
  source text not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists quest_ledger_did on quest_ledger (discord_id, id desc);
alter table quest_ledger enable row level security;
-- Automatikus küldetések: egyedi kulcs, hogy ugyanaz a jutalom ne járjon kétszer
alter table quest_ledger add column if not exists ref text;
create unique index if not exists quest_ledger_ref on quest_ledger (ref);

-- Atomikus zseton-módosítás (v2): a napló-sor és az egyenleg EGY tranzakcióban változik,
-- így az egyenleg és a "Zsetonjaim" napló nem csúszhat szét. Futtasd le egyszer (újrafuttatható).
--   p_ref megadva: idempotens (ugyanaz a ref kétszer nem fizet); duplikáció esetén NULL-t ad vissza.
--   Negatív p_delta levonás; ha az egyenleg 0 alá menne, a művelet hibával visszagörgetődik.
create or replace function quest_apply(
  p_id text, p_delta integer, p_source text, p_note text default null, p_ref text default null
) returns integer
language plpgsql
as $$
declare v_bal integer;
begin
  if p_ref is not null then
    insert into quest_ledger (discord_id, amount, source, note, ref)
      values (p_id, p_delta, p_source, p_note, p_ref)
      on conflict (ref) do nothing;
    if not found then return null; end if;
  else
    insert into quest_ledger (discord_id, amount, source, note)
      values (p_id, p_delta, p_source, p_note);
  end if;
  insert into quest_wallets (discord_id, balance, updated_at)
    values (p_id, p_delta, now())
    on conflict (discord_id) do update
      set balance = quest_wallets.balance + p_delta, updated_at = now()
    returning balance into v_bal;
  return v_bal;
end;
$$;
