-- Ban módosítási kérelmek: ha nem manager akar kitiltást feloldani / módosítani / újraküldeni,
-- a kérelmet a managernek kell elfogadnia. Addig a kitiltás változatlan marad.
-- Futtasd le egyszer a Supabase SQL Editorban.
create table if not exists ban_change_requests (
  id bigserial primary key,
  kind text not null check (kind in ('unban', 'edit', 'resend')),
  discord_id text not null,
  mc_name text,
  ban_id bigint,
  payload jsonb not null default '{}'::jsonb,
  note text,
  submitted_by text not null,
  submitted_by_discord text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create index if not exists ban_change_requests_status on ban_change_requests (status, id desc);
create index if not exists ban_change_requests_did on ban_change_requests (discord_id, status);
alter table ban_change_requests enable row level security;
