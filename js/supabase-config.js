import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * Configuração do Supabase (Auth, PostgreSQL com RLS e Storage).
 * Substitua SUPABASE_URL e SUPABASE_ANON_KEY pelas credenciais do seu projeto no Supabase Dashboard.
 * Enquanto estiverem como placeholders, o aplicativo opera em modo demonstração local via js/store.js.
 */
export const SUPABASE_URL = 'https://wvxxgyfrnhzuhsmisjky.supabase.co/rest/v1/';
export const SUPABASE_ANON_KEY = 'sb_publishable_eQ9otSqjldNT9kTt6GflYQ_6dbYFFff';

export function isSupabaseConfigured() {
  return Boolean(
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('SEU-PROJETO') &&
    !SUPABASE_ANON_KEY.startsWith('SUA_')
  );
}

let supabaseInstance = null;

export function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (!supabaseInstance) {
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }
  return supabaseInstance;
}
