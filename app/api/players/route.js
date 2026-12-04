import { NextResponse } from 'next/server';
import { getPlayers } from '../../../lib/data';

export const revalidate = 5;

export async function GET() {
  const { players } = await getPlayers();
  return NextResponse.json(players.map((p) => [p.name, p.uuid, p.points]), {
    headers: { 'Cache-Control': 'public, max-age=5, s-maxage=5, stale-while-revalidate=30' },
  });
}
