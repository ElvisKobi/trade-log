// Small building blocks shared by every screen: headers, chip pickers,
// rule checkboxes, animated numbers. Change a look here and it changes
// everywhere.

import { motion, animate, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useId, useState } from 'react';

export function Screen({ eyebrow, title, right, children }) {
  return (
    <motion.main
      className="screen"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <header className="head">
        <div>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h1 className="title">{title}</h1>
        </div>
        {right}
      </header>
      <div className="stack">{children}</div>
    </motion.main>
  );
}

export function Field({ label, children }) {
  return (
    <label style={{ display: 'block', minWidth: 0 }}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

// Single-choice picker. The highlight slides between options.
export function Picker({ options, value, onChange, variant = 'seg', cols }) {
  const id = useId();
  const Wrap = variant === 'seg' ? 'div' : 'div';
  return (
    <Wrap
      className={variant === 'seg' ? 'seg' : 'chips'}
      style={variant === 'seg' ? { gridTemplateColumns: `repeat(${cols || options.length}, minmax(0,1fr))` } : undefined}
      role="radiogroup"
    >
      {options.map(o => {
        const on = o === value;
        return (
          <button key={o} type="button" role="radio" aria-checked={on}
            className={`${variant === 'seg' ? '' : 'chip'} ${on ? 'on' : ''}`} onClick={() => onChange(o)}>
            {on && <motion.span layoutId={`sel-${id}`} className="sel-bg" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            {o}
          </button>
        );
      })}
    </Wrap>
  );
}

export function Check({ ok, label, tag, onClick }) {
  return (
    <button type="button" className="check" onClick={onClick} disabled={!onClick} aria-pressed={ok}
      style={{ cursor: onClick ? 'pointer' : 'default', color: 'var(--text)' }}>
      <motion.span className={`box ${ok ? 'ok' : ''}`} animate={{ scale: ok ? [1, 1.18, 1] : 1 }} transition={{ duration: 0.25 }}>
        {ok && <Tick />}
      </motion.span>
      <span style={{ color: ok ? 'var(--text)' : 'var(--muted)' }}>{label}</span>
      {tag && <span className="tag">{tag}</span>}
    </button>
  );
}

export function Tick() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} />
    </svg>
  );
}

// Number that counts up to its value.
export function CountUp({ value, format = v => v.toFixed(0), className }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, v => format(v));
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.8, ease: [0.2, 0.8, 0.2, 1] });
    return c.stop;
  }, [value]);
  return <motion.span className={className}>{text}</motion.span>;
}

export function Bar({ pct, color = 'var(--accent)' }) {
  return (
    <div className="bar">
      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }} style={{ background: color }} />
    </div>
  );
}

export function Toast({ text }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
      style={{ position: 'fixed', left: 16, right: 16, bottom: 'calc(env(safe-area-inset-bottom) + 92px)', zIndex: 20,
        maxWidth: 488, margin: '0 auto', background: 'var(--text)', color: 'var(--bg)', borderRadius: 14,
        padding: '13px 16px', fontWeight: 600, fontSize: 14, textAlign: 'center' }}>
      {text}
    </motion.div>
  );
}

// A number box you can fully clear and retype. While you type, it keeps
// your exact text (so "" or "2." are fine) and only saves a valid number.
// If you leave it empty or invalid, it goes back to the last saved value.
export function NumberInput({ value, onCommit, placeholder, ariaLabel }) {
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setDraft(value == null ? '' : String(value)); }, [value, editing]);
  const valid = v => v.trim() !== '' && !isNaN(Number(v));
  return (
    <input className="input num" inputMode="decimal" aria-label={ariaLabel} placeholder={placeholder} value={draft}
      onFocus={e => { setEditing(true); e.target.select(); }}
      onChange={e => { const v = e.target.value; setDraft(v); if (valid(v)) onCommit(Number(v)); }}
      onBlur={() => { setEditing(false); if (!valid(draft)) setDraft(value == null ? '' : String(value)); }} />
  );
}

// A text box that suggests values you've used before, using the browser's
// own suggestion list (shows above the keyboard on a phone).
export function SuggestInput({ options = [], ...props }) {
  const id = useId();
  return (
    <>
      <input className="input" list={id} autoComplete="off" {...props} />
      <datalist id={id}>{options.map(o => <option key={o} value={o} />)}</datalist>
    </>
  );
}

// Tappable chips under a long text box (like Notes) showing past entries
// that match what you're typing. Tapping one fills it in.
export function SuggestChips({ suggestions, onPick }) {
  if (!suggestions.length) return null;
  return (
    <div className="chips" style={{ marginTop: 6 }}>
      <span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>Used before:</span>
      {suggestions.map(s => (
        <button key={s} type="button" className="chip" onClick={() => onPick(s)}
          style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s}</button>
      ))}
    </div>
  );
}
