import { NextResponse } from 'next/server';
import { getPlayers } from '../../../../lib/data';
import { buildProfile } from '../../../../lib/profile';

export const revalidate = 5;

// A pop-up profil ezt tölti be. Csak nyilvános adat: név, UUID, pontok, tierek, helyezések (Discord adat nincs benne).
export async function GET(_req, { params }) {
  const { name } = await params;
  let n;
  try { n = decodeURIComponent(name); } catch { return NextResponse.json({ error: 'Hibás név.' }, { status: 400 }); }
  const { players } = await getPlayers();
  const prof = buildProfile(players, n);
  if (!prof) return NextResponse.json({ error: 'Nincs ilyen játékos.' }, { status: 404 });
  const { name: pname, uuid, points, banned, tiers, rank, ranked, topPct, modes, owned, total, best, testerModes } = prof;
  return NextResponse.json(
    { name: pname, uuid, points, rank, banned, tiers, ranked, topPct, modes, owned, total, best, testerModes },
    { headers: { 'Cache-Control': 'public, max-age=5, s-maxage=5, stale-while-revalidate=30' } },
  );
}
