-- Queue (várólista) nyitások naplója: a bot minden "Várólista indítása" gombnyomásnál ide ír egy sort.
-- A staff Munka részleg ebből számolja a teszterek queue nyitásait. Futtasd le egyszer a Supabase SQL editorban.
create table if not exists public.queue_opens (
  id bigint generated always as identity primary key,
  discord_id text not null,
  gamemode text not null,
  opened_at timestamptz not null default now()
);
create index if not exists queue_opens_discord_idx on public.queue_opens (discord_id, opened_at desc);
create index if not exists queue_opens_opened_idx on public.queue_opens (opened_at desc);
alter table public.queue_opens enable row level security;
