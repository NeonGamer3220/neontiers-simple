-- Gyanús aktivitás (admin panel: Staff → Gyanús aktivitás, csak manager). Újrafuttatható, adatot nem töröl.
-- A találatokat a weboldal a meglévő táblákból számolja; ez a tábla csak azt tárolja, melyiket nézte át a manager.
create table if not exists public.suspicious_reviews (
  id          text primary key,
  status      text not null check (status in ('ok', 'flagged')),
  note        text,
  reviewed_by text not null,
  reviewed_at timestamptz not null default now()
);
alter table public.suspicious_reviews enable row level security;
revoke all on public.suspicious_reviews from anon, authenticated;

-- A belépési riasztások (korábban a Discord gyanús-aktivitás csatornába mentek) már itt jelennek meg.
create table if not exists public.security_alerts (
  id   bigint generated always as identity primary key,
  at   timestamptz not null default now(),
  kind text not null,
  key  text not null
);
alter table public.security_alerts add column if not exists detail jsonb;
create index if not exists security_alerts_at_idx on public.security_alerts (at desc);
alter table public.security_alerts enable row level security;
revoke all on public.security_alerts from anon, authenticated;
