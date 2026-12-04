const pick = (...names) => names.map((n) => process.env[n]).find(Boolean);

export const supabaseUrl = () => pick('SUPABASE_URL', 'NEXT_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
export const supabaseAnonKey = () => pick('SUPABASE_ANON_KEY', 'NEXT_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
export const discordUrl = () => pick('DISCORD_URL', 'NEXT_DISCORD_URL', 'NEXT_PUBLIC_DISCORD_URL');
