-- Küldetések: vásárlások jutalom-átadása (Kezelés → Vásárlások, csak manager). Újrafuttatható, adatot nem töröl.
-- A korábbi vásárlások "Függő" állapotban indulnak, a manager jelöli át "Átadva"-ra, amikor a jutalmat odaadta.
alter table public.quest_purchases add column if not exists fulfilled_at timestamptz;
alter table public.quest_purchases add column if not exists fulfilled_by text;
alter table public.quest_purchases add column if not exists fulfill_note text;
create index if not exists quest_purchases_pending on public.quest_purchases (id desc) where fulfilled_at is null;
