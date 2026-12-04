export async function recordStaffChange(db, { kind, target, before, after, actor }) {
  try {
    let mc = null;
    if (target.discordId) {
      const { data } = await db.from('players').select('mc_uuid,mc_name').eq('discord_id', target.discordId).maybeSingle();
      mc = data;
    }
    const { error } = await db.from('staff_changes').insert({
      kind,
      target_discord_id: target.discordId || null, target_name: target.display,
      target_mc_uuid: mc?.mc_uuid || null, target_mc_name: mc?.mc_name || null,
      roles_before: before || [], roles_after: after || [],
      actor_discord_id: actor.discordId || null, actor_name: actor.displayName,
      actor_mc_uuid: actor.mcUuid || null, actor_mc_name: actor.mcName || null,
    });
    if (error) console.error('staff_changes írás sikertelen (futtasd le az sql/staff_roles.sql fájlt):', error.message);
  } catch (e) { console.error('staff_changes hiba', e); }
}
