import { createClient } from '@supabase/supabase-js';
import { createPontoAuthStorage, pontoAuthStorageKey, usesNativeAuthStorage } from './pontoAuthStorage';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn("Missing Supabase credentials. Make sure to set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.");
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder-anon-key',
  usesNativeAuthStorage() ? {
    auth: {
      storageKey: pontoAuthStorageKey,
      storage: createPontoAuthStorage(`sb-${new URL(supabaseUrl || 'https://placeholder.supabase.co').hostname.split('.')[0]}-auth-token`),
    },
  } : undefined
);

// Cliente secundário sem persistência de sessão (usado para o Admin cadastrar novos usuários
// sem ser deslogado do sistema no frontend).
export const supabaseAdmin = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder-anon-key',
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  }
);
