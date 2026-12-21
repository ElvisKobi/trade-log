// Chart screenshots for one trade: thumbnails + "Add entry shot" /
// "Add exit shot" buttons. Tap a thumbnail to see it full size.
// Uses Supabase Storage (see data/supabase.js); without cloud backup it
// explains that screenshots need it.
import { useEffect, useRef, useState } from 'react';
import { addScreenshot, listScreenshots, removeScreenshot, screenshotsEnabled } from '../data/supabase.js';

export default function Screenshots({ trade, canRemove = true }) {
  const [shots, setShots] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [big, setBig] = useState(null);
  const fileRef = useRef(null);
  const kindRef = useRef('entry');

  const load = () => listScreenshots(trade.id).then(setShots).catch(() => {});
  useEffect(() => { if (screenshotsEnabled()) load(); }, [trade.id]);

  if (!screenshotsEnabled()) {
    return <div className="muted" style={{ fontSize: 12 }}>Chart screenshots need cloud backup (Supabase) switched on.</div>;
  }

  function pick(kind) { kindRef.current = kind; fileRef.current?.click(); }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setBusy(`Uploading ${kindRef.current} shot…`);
    try { await addScreenshot(trade, kindRef.current, file); await load(); }
    catch (err) { setError('Upload failed. Check your connection and try again.'); console.warn(err); }
    setBusy('');
  }

  async function remove(shot) {
    if (!confirm(`Remove this ${shot.kind} screenshot?`)) return;
    await removeScreenshot(shot); await load();
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <span className="label">Chart screenshots</span>
      {shots.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
          {shots.map(s => (
            <div key={s.id} style={{ position: 'relative' }}>
              <button type="button" onClick={() => setBig(s)} aria-label={`Open ${s.kind} screenshot`}
                style={{ padding: 0, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', width: '100%', aspectRatio: '4 / 3', background: 'var(--surface)' }}>
                {s.url ? <img src={s.url} alt={`${s.kind} chart`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
              </button>
              <span className="muted" style={{ fontSize: 11, textTransform: 'capitalize' }}>{s.kind}</span>
              {canRemove && (
                <button type="button" className="icon-btn" aria-label={`Remove ${s.kind} screenshot`} onClick={() => remove(s)}
                  style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, fontSize: 15, background: 'var(--bg)', borderRadius: 13 }}>×</button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="grid2">
        <button type="button" className="ghost" disabled={!!busy} onClick={() => pick('entry')}>+ Entry shot</button>
        <button type="button" className="ghost" disabled={!!busy} onClick={() => pick('exit')}>+ Exit shot</button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile} />
      {busy && <div className="muted" style={{ fontSize: 12 }}>{busy}</div>}
      {error && <div className="loss" style={{ fontSize: 12 }}>{error}</div>}

      {big && (
        <div role="dialog" aria-label={`${big.kind} screenshot`} onClick={() => setBig(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 50, display: 'grid', placeItems: 'center', padding: 12 }}>
          <img src={big.url} alt={`${big.kind} chart, full size`} style={{ maxWidth: '100%', maxHeight: '90vh', borderRadius: 8 }} />
          <span style={{ color: '#fff', fontSize: 13, marginTop: 8 }}>Tap anywhere to close</span>
        </div>
      )}
    </div>
  );
}
