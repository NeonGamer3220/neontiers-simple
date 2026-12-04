import { notFound } from 'next/navigation';
import ProfileView from '../../../components/ProfileView';
import SiteShell from '../../../components/SiteShell';
import { getPlayers } from '../../../lib/data';
import { headUrl } from '../../../lib/head';
import { buildProfile } from '../../../lib/profile';
import { pageMeta } from '../../../lib/seo';
import { fmtPoints } from '../../../lib/tiers';

export const revalidate = 5;
export const generateStaticParams = () => [];

const load = async (raw) => {
  let name;
  try { name = decodeURIComponent(raw); } catch { return null; }
  const { players } = await getPlayers();
  return buildProfile(players, name);
};

export async function generateMetadata({ params }) {
  const prof = await load((await params).name);
  if (!prof) return { title: 'NeonTiers' };
  const bits = [prof.title.name, `${fmtPoints(prof.points)} pont`, `${prof.owned} / ${prof.total} játékmód`];
  if (prof.rank) bits.unshift(`#${prof.rank} a ranglistán`);
  return pageMeta({ title: `${prof.name} | NeonTiers`, description: `${prof.name} NeonTiers profilja: ${bits.join(', ')}.`, image: headUrl(prof.uuid, 256), path: `/jatekosok/${encodeURIComponent(prof.name)}` });
}

export default async function PlayerPage({ params }) {
  const prof = await load((await params).name);
  if (!prof) notFound();
  return (
    <SiteShell tabs={false}>
      <ProfileView prof={prof} />
    </SiteShell>
  );
}
