// Public browser configuration only. The publishable key is designed for client use.
// Never place a Supabase secret/service-role key or database password in this file.
export const SUPABASE_URL = "https://lgclhlvrymswsrmazjbi.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sfPz3LugDw2JzZnGeerJhQ_CCj9weaG";
export const isSupabaseConfigured =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
  SUPABASE_PUBLISHABLE_KEY.length > 20 &&
  !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE");
