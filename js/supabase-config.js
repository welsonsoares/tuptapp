import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * Configuração do Supabase (Auth, PostgreSQL com RLS e Storage).
 * Enquanto SUPABASE_URL e SUPABASE_ANON_KEY estiverem como placeholders,
 * o aplicativo opera em modo demonstração local via js/store.js.
 */
const RAW_SUPABASE_URL = 'https://wvxxgyfrnhzuhsmisjky.supabase.co';
export const SUPABASE_URL = RAW_SUPABASE_URL.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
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

export const supabase = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

export function getSupabaseClient() {
  return supabase;
}

/**
 * Cliente isolado (sem persistência de sessão) usado pela Direção
 * para provisionar conta Auth (e-mail/senha) de um novo médium
 * sem desconectar o administrador logado.
 */
export function createIsolatedAuthClient() {
  if (!isSupabaseConfigured()) return null;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `tupta-provision-${Date.now()}`
    }
  });
}
