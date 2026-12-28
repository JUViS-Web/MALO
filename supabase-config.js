// MALO – Supabase configuration
// Public project URL and publishable key. These are intended for browser use.
// NEVER place a service_role or secret key in this frontend file.
export const SUPABASE_URL = "https://hfmffividuxznpatdyft.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_vFDZYK2MYLCw2hOz9JtKWw_-Extzqql";

export const isSupabaseConfigured =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_ANON_KEY.startsWith("sb_publishable_");