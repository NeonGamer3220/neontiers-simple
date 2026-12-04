-- Bridge rendszer. Supabase -> SQL Editor -> futtasd le egyszer (újrafuttatható).
--   • Bridge-et az kap, akit valaki más magas tesztjében az azonos tierből kipörgettek, és megveri a kihívót úgy, hogy az nem éri el a
--     tiergapet (LT3-nál elég a győzelem). A kihívó ilyenkor nem mehet tovább.
--   • A bridge-es játékos a saját magas ticketjében kihagyhatja az azonos tierű lépést. Egyszeri, játékmódonként egy aktív lehet.
--   • A cooldownt a bridge nem váltja ki.
create table if not exists public.bridges (
  id               bigint generated always as identity primary key,
  discord_id       text not null,
  gamemode         text not null,
  tier             text not null,                 -- a tier, amelyikben a bridge született (csak ugyanazzal a tierrel használható)
  status           text not null default 'active' check (status in ('active', 'used', 'revoked')),
  source           text not null default 'auto' check (source in ('auto', 'manual')),
  ref              text,                          -- a ticket csatorna, ahol a bridge született
  challenger_id    text,
  challenger_name  text,
  score            text,                          -- pl. '2-4' (kihívó - védő)
  note             text,
  created_by       text,
  created_at       timestamptz not null default now(),
  used_at          timestamptz,
  used_ref         text,                          -- a ticket csatorna, ahol felhasználták
  ended_by         text                           -- ki vonta vissza (revoked)
);
create unique index if not exists bridges_one_active_idx on public.bridges (discord_id, gamemode) where status = 'active';
create index if not exists bridges_status_idx on public.bridges (status, created_at desc);
create index if not exists bridges_player_idx on public.bridges (discord_id);

alter table public.bridges enable row level security;
revoke all on public.bridges from anon, authenticated;
notify pgrst, 'reload schema';
