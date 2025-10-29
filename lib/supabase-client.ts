import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

// Client-side only Supabase client to avoid SSR issues
const createSupabaseClient = () => {
  if (typeof window === 'undefined') {
    // Return a mock client for SSR
    return {
      rpc: () => ({ data: null, error: null }),
      from: () => ({
        select: () => ({ data: null, error: null }),
        insert: () => ({ data: null, error: null }),
        eq: () => ({ data: null, error: null }),
        single: () => ({ data: null, error: null }),
        order: () => ({ data: null, error: null }),
      }),
    } as any;
  }

  const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';

  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
    }
  });
};

export const supabaseClient = createSupabaseClient();
