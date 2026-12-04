import { getPlayers } from '../lib/data';
import HomeView from '../components/HomeView';
import SiteShell from '../components/SiteShell';
import { discordUrl } from '../lib/env';
import { boardOrder } from '../lib/profile';
import { GAMEMODES, POINTS, isFullRetired } from '../lib/tiers';

export const revalidate = 5;

export default async function Home() {
  const { players, error } = await getPlayers();
  const visible = players.filter((p) => Object.keys(p.tiers).length > 0 && !isFullRetired(p.tiers));
  // a kitiltottak a lista alján, névsorban (a helyezésük is számolódik)
  const active = boardOrder(visible);
  // játékmódonkénti listák: ugyanazon az oldalon váltható fülekhez
  const modes = Object.fromEntries(GAMEMODES.map((g) => [g.slug, visible
    .filter((p) => p.tiers[g.slug])
    .sort((a, b) => POINTS[b.tiers[g.slug]] - POINTS[a.tiers[g.slug]] || b.points - a.points)
    .map((p) => ({ name: p.name, uuid: p.uuid, tier: p.tiers[g.slug] }))]));
  return (
    <SiteShell>
      <h1 className="sr">Magyar Minecraft PvP tierlista</h1>
      {error && <p className="err">{error}</p>}
      <HomeView players={active} modes={modes} discord={discordUrl()} />
    </SiteShell>
  );
}
