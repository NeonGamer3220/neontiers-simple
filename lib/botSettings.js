const TTL = 30 * 1000;
let cache = { at: 0, map: new Map() };

export async function botSettings(db) {
  if (Date.now() - cache.at < TTL) return cache.map;
  try {
    const client = db || (await import('./admin')).adminDb();
    const { data, error } = await client.from('bot_settings').select('key,value');
    if (!error) cache = { at: Date.now(), map: new Map((data || []).map((r) => [r.key, String(r.value)])) };
    else console.error('bot_settings:', error.message);
  } catch (e) { console.error('bot_settings:', e?.message); }
  return cache.map;
}

export const botSetting = async (key, db) => (await botSettings(db)).get(key) || null;
