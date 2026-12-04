import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { supabaseAnonKey, supabaseUrl } from './env';

const db = () => createClient(supabaseUrl(), supabaseAnonKey(), { auth: { persistSession: false } });
const MISSING = ['PGRST205', '42P01'];

export const getTournaments = unstable_cache(async () => {
  const { data, error } = await db().from('public_tournaments').select('*').order('id', { ascending: false }).limit(40);
  if (error) {
    if (MISSING.includes(String(error.code))) return { tournaments: [], missing: true };
    throw error;
  }
  return { tournaments: data || [], missing: false };
}, ['public-tournaments'], { revalidate: 5 });

export const getTournament = (id) => unstable_cache(async () => {
  const c = db();
  const [t, entries, matches] = await Promise.all([
    c.from('public_tournaments').select('*').eq('id', id).maybeSingle(),
    c.from('public_tournament_entries').select('*').eq('tournament_id', id).order('seed', { ascending: true, nullsFirst: false }),
    c.from('public_tournament_matches').select('*').eq('tournament_id', id).order('round').order('idx'),
  ]);
  for (const r of [t, entries, matches]) if (r.error) { if (MISSING.includes(String(r.error.code))) return { missing: true }; throw r.error; }
  if (!t.data) return { notFound: true };
  return { tournament: t.data, entries: entries.data || [], matches: matches.data || [] };
}, ['public-tournament', String(id)], { revalidate: 5 })();
