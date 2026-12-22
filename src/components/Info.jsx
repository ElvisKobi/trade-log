// The ⓘ button next to a metric: tap to show a short plain-words explanation.
import { useState } from 'react';

export default function Info({ children, label = 'What does this mean?' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(o => !o)}
        style={{ background: 'none', border: 0, padding: '0 4px', color: 'var(--accent)', fontSize: 14, cursor: 'pointer', verticalAlign: 'middle' }}>ⓘ</button>
      {open && <div className="muted" style={{ fontSize: 12, lineHeight: 1.5, marginTop: 6, flexBasis: '100%' }}>{children}</div>}
    </>
  );
}
