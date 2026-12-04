// A tier rögzítés közös lépései (Keresés és tierek űrlap, tournament tier javaslat).

export async function announce(db, session, id, gamemode, tier, oldTier, details, posted = false) {
  const row = { discord_id: id, gamemode, tier, old_tier: oldTier || null, set_by_name: session.displayName, set_by_discord: session.discordId || null };
  if (posted) row.posted_at = new Date().toISOString();
  let { error } = await db.from('result_announcements').insert(details ? { ...row, details } : row);
  if (error && details) ({ error } = await db.from('result_announcements').insert(row));
  if (error) console.error('result_announcements:', error.message);
}

export async function applyTier(db, id, gmLabel, tier, who) {
  const r = await db.from('results').upsert(
    { discord_id: id, gamemode: gmLabel, tier, tester_id: who, updated_at: new Date().toISOString() },
    { onConflict: 'discord_id,gamemode' });
  if (r.error) return r;
  // a history és a cooldown egymástól független: egyszerre futnak (1 hálózati kör a kettő helyett)
  const [h, c] = await Promise.all([
    db.from('result_history').insert({ discord_id: id, gamemode: gmLabel, tier, tester_id: who, source: 'kiiras' }),
    tier === 'LT3'
      ? db.from('cooldowns').delete().eq('discord_id', id).eq('gamemode', gmLabel)
      : db.from('cooldowns').upsert(
          { discord_id: id, gamemode: gmLabel, available_at: new Date(Date.now() + 30 * 86400000).toISOString(), notified_at: null },
          { onConflict: 'discord_id,gamemode' }),
  ]);
  return h.error ? h : c;
}
