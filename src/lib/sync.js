// Deciding which copy wins when the phone and Supabase disagree.
// Plain functions with no React or Supabase in them, so they are easy to test.
//
// Every saved record (trade, session, settings) carries an updatedAt time.
// The newer copy wins. If the phone's copy is newer, it gets uploaded.

// When a record was last changed. Settings and sessions saved before v18
// have no updatedAt, so for the cloud copy we fall back to the row's
// updated_at column, which Supabase has always kept.
// Times are turned into one format first: Postgres writes "…+00:00" with
// microseconds, the app writes "…Z" with milliseconds, and text comparison
// only works when both look the same.
export function stamp(record, rowTime) {
  const t = (record && record.updatedAt) || rowTime;
  if (!t) return '';
  const d = new Date(t);
  return isNaN(d) ? '' : d.toISOString();
}

// Settings: one record. Returns which copy to keep and whether to upload it.
//   local      settings on the phone
//   remote     settings from Supabase (null if none saved yet)
//   remoteTime the cloud row's updated_at column
export function pickSettings(local, remote, remoteTime) {
  if (!remote) return { settings: local, upload: true };
  const l = stamp(local), r = stamp(remote, remoteTime);
  // A phone that has never stamped its settings (first start on v18):
  // keep the old behaviour once and take the cloud copy.
  // The cloud copy keeps its time, so later starts can compare.
  if (!l) return { settings: { ...remote, updatedAt: r || undefined }, upload: false };
  if (l >= r) return { settings: local, upload: l > r };
  return { settings: { ...remote, updatedAt: r }, upload: false };
}

// Trades or sessions: many records, matched by key. Returns the merged
// list and the records the phone should upload.
export function mergeByKey(localList, remoteList, key, remoteTimes = new Map()) {
  const out = new Map(localList.map(x => [key(x), x]));
  const remoteBy = new Map(remoteList.map(x => [key(x), x]));
  for (const [k, r] of remoteBy) {
    const l = out.get(k);
    if (!l || stamp(r, remoteTimes.get(k)) > stamp(l)) out.set(k, r);
  }
  const upload = [...out.values()].filter(x => {
    const r = remoteBy.get(key(x));
    return !r || stamp(x) > stamp(r, remoteTimes.get(key(x)));
  });
  return { list: [...out.values()], upload };
}
