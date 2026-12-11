import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Projeto Supabase: wvxxgyfrnhzuhsmisjky (reativar no painel caso esteja pausado)
const SUPABASE_URL = window.ENV?.SUPABASE_URL || 'https://wvxxgyfrnhzuhsmisjky.supabase.co';
const SUPABASE_ANON_KEY = window.ENV?.SUPABASE_ANON_KEY || 'SUBSTITUIR_PELA_ANON_KEY_DO_PROJETO';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true
  }
});

export function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}
