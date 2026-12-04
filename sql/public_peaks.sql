-- Peak (legmagasabb valaha elért) tier játékmódonként a nyilvános profilhoz. Futtasd le a Supabase SQL editorban egyszer.
-- A result_history (minden tier módosítás) és a results (jelenlegi tier) közül a legtöbb pontot érő tiert adja. discord_id nincs benne.
create or replace view public.public_peaks as
select distinct on (x.mc_name, x.gamemode) x.mc_name, x.gamemode, x.tier
from (
  select p.mc_name, h.gamemode, h.tier from public.result_history h join public.players p on p.discord_id = h.discord_id
  union all
  select p.mc_name, r.gamemode, r.tier from public.results r join public.players p on p.discord_id = r.discord_id
) x
join public.tier_points t on t.tier = x.tier
order by x.mc_name, x.gamemode, t.points desc;

revoke all on public.public_peaks from anon, authenticated;
grant select on public.public_peaks to anon, authenticated;
