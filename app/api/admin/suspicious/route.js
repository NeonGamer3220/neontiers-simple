import { NextResponse } from 'next/server';
import { adminDb, canControl, getSession } from '../../../../lib/admin';
import { logPanel } from '../../../../lib/settings';
import { isMissing, loadSuspicious, setReview } from '../../../../lib/suspicious';

export const dynamic = 'force-dynamic';
const err = (error, status = 400) => NextResponse.json({ error }, { status });

// Csak manager: a gyanús aktivitás staff tagokról és IP-címekről is szól.
async function guard() {
  const s = await getSession();
  if (!s) return { res: err('Nincs jogosultság.', 401) };
  if (!canControl(s)) return { res: err('A gyanús aktivitást csak a manager látja.', 403) };
  return { session: s };
}

export async function GET(req) {
  const g = await guard();
  if (g.res) return g.res;
  try {
    const days = Number(new URL(req.url).searchParams.get('days')) || 7;
    return NextResponse.json(await loadSuspicious({ days }));
  } catch (e) {
    console.error(e);
    return err('Adatbázis hiba, a gyanús aktivitás nem tölthető be.', 500);
  }
}

// Egy találat átnézettnek jelölése (status: ok | flagged), vagy visszaállítása újra (status: new).
export async function POST(req) {
  const g = await guard();
  if (g.res) return g.res;
  const b = await req.json().catch(() => null);
  const id = String(b?.id || '');
  const status = String(b?.status || '');
  const note = String(b?.note || '').trim().slice(0, 300);
  if (!/^[\w:.|-]{3,200}$/.test(id)) return err('Hibás azonosító.');
  if (!['ok', 'flagged', 'new'].includes(status)) return err('Hibás állapot.');
  const db = adminDb();
  const error = await setReview(db, id, { status, note, by: g.session.displayName });
  if (error) {
    if (isMissing(error)) return err('Hiányzik a suspicious_reviews tábla: futtasd le egyszer az sql/suspicious.sql fájlt a Supabase SQL Editorban.', 500);
    console.error(error);
    return err('A mentés nem sikerült.', 500);
  }
  await logPanel(db, g.session.displayName, 'sus_review', `${id} → ${status}${note ? `: ${note}` : ''}`);
  return NextResponse.json({ ok: true });
}
