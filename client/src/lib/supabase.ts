const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set in the root .env file.');
}

export { createClient } from '@supabase/supabase-js';
export const supabaseConfig = { url: supabaseUrl, anonKey: supabaseAnonKey };
