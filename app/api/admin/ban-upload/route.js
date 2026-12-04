import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { adminDb, getSession } from '../../../../lib/admin';
import { BAN_BUCKET, BAN_IMAGE_TYPES, BAN_MAX_IMAGES, BAN_MAX_IMAGE_BYTES, BAN_MAX_TOTAL_BYTES } from '../../../../lib/bans';

export const dynamic = 'force-dynamic';

const bad = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  const session = await getSession();
  if (!session) return bad('Nincs jogosultság.', 401);
  const b = await req.json().catch(() => null);
  const files = Array.isArray(b?.files) ? b.files : null;
  if (!files || files.length < 1) return bad('Hibás kérés.');
  if (files.length > BAN_MAX_IMAGES) return bad(`Legfeljebb ${BAN_MAX_IMAGES} kép csatolható.`);

  let total = 0;
  for (const f of files) {
    const size = Number(f?.size);
    if (!BAN_IMAGE_TYPES[String(f?.type)]) return bad('Csak PNG, JPG, GIF és WebP kép csatolható.');
    if (!Number.isFinite(size) || size < 1) return bad('Üres fájl nem tölthető fel.');
    if (size > BAN_MAX_IMAGE_BYTES) return bad('Egy kép legfeljebb 20 MB lehet.');
    total += size;
  }
  if (total > BAN_MAX_TOTAL_BYTES) return bad('A képek összmérete legfeljebb 60 MB lehet.');

  const db = adminDb();
  const uploads = [];
  for (const f of files) {
    const path = `bans/${crypto.randomUUID()}.${BAN_IMAGE_TYPES[f.type]}`;
    const { data, error } = await db.storage.from(BAN_BUCKET).createSignedUploadUrl(path);
    if (error || !data?.signedUrl) {
      console.error('ban-upload:', error?.message);
      return bad('A képfeltöltés nem érhető el. Futtasd le egyszer az sql/full_setup.sql fájlt a Supabase SQL Editorban (létrehozza a ban-evidence tárolót).', 500);
    }
    uploads.push({ path, url: data.signedUrl });
  }
  return NextResponse.json({ uploads });
}
