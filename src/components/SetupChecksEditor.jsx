// Settings -> Setup checklists: edit the reminder items each setup shows
// on the Log screen. One collapsible block per setup.
import { useState } from 'react';
import { SETUPS, DEFAULT_SETUP_CHECKS } from '../data/defaults.js';

export default function SetupChecksEditor({ checks, onChange }) {
  const all = checks || DEFAULT_SETUP_CHECKS;
  const [drafts, setDrafts] = useState({}); // new-item text per setup
  const items = setup => all[setup] ?? DEFAULT_SETUP_CHECKS[setup] ?? [];
  const save = (setup, list) => onChange({ ...all, [setup]: list });

  return (
    <div className="card stack" style={{ gap: 6 }}>
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
        What you check for each setup before entering. They show on the Log screen when you pick that setup. Reminders only: they never lock Save.
      </div>
      {SETUPS.map(setup => (
        <details key={setup} style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
            {setup} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>· {items(setup).length} item{items(setup).length === 1 ? '' : 's'}</span>
          </summary>
          <div className="stack" style={{ gap: 6, marginTop: 8 }}>
            {items(setup).map((item, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 40px', gap: 8, alignItems: 'center' }}>
                <input className="input" aria-label={`${setup} item ${i + 1}`} value={item}
                  onChange={e => save(setup, items(setup).map((x, j) => (j === i ? e.target.value : x)))} />
                <button className="icon-btn" aria-label={`Remove ${item}`} style={{ fontSize: 18 }}
                  onClick={() => save(setup, items(setup).filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 40px', gap: 8, alignItems: 'center' }}>
              <input className="input" aria-label={`New ${setup} item`} placeholder="Add an item" value={drafts[setup] || ''}
                onChange={e => setDrafts(d => ({ ...d, [setup]: e.target.value }))}
                onKeyDown={e => { if (e.key === 'Enter') add(setup); }} />
              <button className="icon-btn" aria-label={`Add ${setup} item`} style={{ fontSize: 20, color: 'var(--accent)' }} onClick={() => add(setup)}>+</button>
            </div>
          </div>
        </details>
      ))}
    </div>
  );

  function add(setup) {
    const text = (drafts[setup] || '').trim();
    if (!text) return;
    save(setup, [...items(setup), text]);
    setDrafts(d => ({ ...d, [setup]: '' }));
  }
}
