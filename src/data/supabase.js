// Optional cloud backup. If VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
// are not set, `supabase` is null and every function here quietly does
// nothing, so the app runs on the phone alone.
// Table setup: supabase/schema.sql

import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key) : null;

export async function pullAll() {
  if (!supabase) return null;
  try {
    const [t, s, st] = await Promise.all([
      supabase.from('trades').select('data'),
      supabase.from('sessions').select('data'),
      supabase.from('settings').select('data').eq('id', 'me').maybeSingle(),
    ]);
    if (t.error || s.error) throw t.error || s.error;
    return {
      trades: (t.data || []).map(r => r.data),
      sessions: (s.data || []).map(r => r.data),
      settings: st.data ? st.data.data : null,
    };
  } catch (e) {
    console.warn('Supabase pull failed, using phone data only', e);
    return null;
  }
}

export async function pushRow(table, id, data) {
  if (!supabase) return;
  const { error } = await supabase.from(table).upsert({ id, data, updated_at: new Date().toISOString() });
  if (error) console.warn(`Supabase save to ${table} failed`, error);
}

export async function deleteRow(table, id) {
  if (!supabase) return;
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) console.warn(`Supabase delete from ${table} failed`, error);
}
