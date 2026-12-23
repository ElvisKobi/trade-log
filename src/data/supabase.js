// Optional cloud backup. If VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
// are not set, `supabase` is null and every function here quietly does
// nothing, so the app runs on the phone alone.
// Table setup: supabase/schema.sql

import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key) : null;

// Cloud health, for the warning in Settings. ok = the last call worked.
let status = { ok: true, failedAt: null, what: '' };
const listeners = new Set();
export function onCloudStatus(fn) { listeners.add(fn); fn(status); return () => listeners.delete(fn); }
function report(ok, what) {
  if (ok && status.ok) return;
  status = ok ? { ok: true, failedAt: null, what: '' } : { ok: false, failedAt: new Date().toISOString(), what };
  listeners.forEach(fn => fn(status));
}

export async function pullAll() {
  if (!supabase) return null;
  try {
    const [t, s, st] = await Promise.all([
      supabase.from('trades').select('data, updated_at'),
      supabase.from('sessions').select('id, data, updated_at'),
      supabase.from('settings').select('data, updated_at').eq('id', 'me').maybeSingle(),
    ]);
    if (t.error || s.error || st.error) throw t.error || s.error || st.error;
    report(true);
    return {
      trades: (t.data || []).map(r => r.data),
      sessions: (s.data || []).map(r => r.data),
      // the row's own save time, for records saved before they carried updatedAt
      sessionTimes: new Map((s.data || []).map(r => [r.id, r.updated_at])),
      settings: st.data ? st.data.data : null,
      settingsTime: st.data ? st.data.updated_at : null,
    };
  } catch (e) {
    console.warn('Supabase pull failed, using phone data only', e);
    report(false, 'load');
    return null;
  }
}

// Returns true when the save reached Supabase.
export async function pushRow(table, id, data) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from(table).upsert({ id, data, updated_at: new Date().toISOString() });
    if (error) throw error;
    report(true);
    return true;
  } catch (e) {
    console.warn(`Supabase save to ${table} failed`, e);
    report(false, 'save');
    return false;
  }
}

export async function deleteRow(table, id) {
  if (!supabase) return;
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) console.warn(`Supabase delete from ${table} failed`, error);
}

// ---------- chart screenshots ----------
// Images live in Supabase Storage (bucket "screenshots"), not in the
// database: big files would bloat it. A separate "screenshots" table maps
// each image to its trade (one trade -> many images) and keeps the file path.
const BUCKET = 'screenshots';
export const screenshotsEnabled = () => !!supabase;

// Shrink a photo before upload: longest side 1600px, JPEG. A phone photo of a
// chart drops from several MB to a few hundred KB and stays readable.
async function shrink(file, max = 1600) {
  const img = await new Promise((res, rej) => {
    const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file);
  });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(img.src);
  return await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.82));
}

// kind: 'entry' | 'exit' | 'other'. The trade row must exist first (the
// screenshots table points at it), so it's saved again before the insert.
export async function addScreenshot(trade, kind, file) {
  if (!supabase) throw new Error('Screenshots need cloud backup (Supabase).');
  await pushRow('trades', trade.id, trade);
  const blob = await shrink(file);
  const path = `${trade.id}/${Date.now()}-${kind}.jpg`;
  const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const row = await supabase.from('screenshots').insert({ trade_id: trade.id, kind, path });
  if (row.error) { await supabase.storage.from(BUCKET).remove([path]); throw row.error; }
}

// The trade's screenshots, each with a temporary link (valid 1 hour) to show it.
export async function listScreenshots(tradeId) {
  if (!supabase) return [];
  const { data, error } = await supabase.from('screenshots').select('id, kind, path, created_at').eq('trade_id', tradeId).order('created_at');
  if (error || !data?.length) return [];
  const signed = await supabase.storage.from(BUCKET).createSignedUrls(data.map(r => r.path), 3600);
  return data.map((r, i) => ({ ...r, url: signed.data?.[i]?.signedUrl || null }));
}

export async function removeScreenshot(shot) {
  if (!supabase) return;
  await supabase.storage.from(BUCKET).remove([shot.path]);
  await supabase.from('screenshots').delete().eq('id', shot.id);
}

// Before deleting a trade: grab its image paths and remove the FILES.
// Storage and the database don't talk to each other, so the cascade only
// clears the screenshot rows; once those rows are gone, nothing would point
// at the files and they'd sit in Storage forever.
export async function removeTradeScreenshots(tradeId) {
  if (!supabase) return;
  const { data } = await supabase.from('screenshots').select('path').eq('trade_id', tradeId);
  if (data?.length) await supabase.storage.from(BUCKET).remove(data.map(r => r.path));
}

// ---------- MT5 auto-import ----------
// Closed positions sent by the TradeSync robot in MT5.
// All MT5 positions, newest first. Supabase returns at most 1000 rows per
// request, so read in pages until a page comes back short (cap: 20,000).
export async function pullMt5() {
  if (!supabase) return [];
  const page = 1000, all = [];
  for (let from = 0; from < 20000; from += page) {
    const { data, error } = await supabase.from('mt5_positions').select('*')
      .order('close_time', { ascending: false }).range(from, from + page - 1);
    if (error) { console.warn('Supabase MT5 pull failed', error); return all; }
    all.push(...(data || []));
    if (!data || data.length < page) break;
  }
  return all;
}
