import { createClient } from '@supabase/supabase-js';
import type { SessionRecord } from '../types';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

export async function saveSession(session: Omit<SessionRecord, 'id' | 'created_at'>): Promise<void> {
  const { error } = await supabase.from('sessions').insert(session);
  if (error) throw error;
}
