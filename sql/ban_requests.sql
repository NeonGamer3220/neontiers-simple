-- Ban kérelmek: a regulátorok által beküldött kitiltások, amíg a manager el nem fogadja őket.
-- Csak elfogadás után kerül sor a `bans` táblába (addig a játékos NINCS kitiltva). Futtasd le egyszer a Supabase SQL Editorban.
create table if not exists ban_requests (
  id bigserial primary key,
  discord_id text not null,
  mc_name text,
  reason text not null,
  expires_at timestamptz,
  images text[] not null default '{}',
  mod1 text not null,
  mod2 text not null,
  submitted_by text not null,
  submitted_by_discord text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  review_note text,
  ban_id bigint,
  created_at timestamptz not null default now()
);
create index if not exists ban_requests_status on ban_requests (status, id desc);
create index if not exists ban_requests_did on ban_requests (discord_id, id desc);
alter table ban_requests enable row level security;
