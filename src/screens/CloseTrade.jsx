// Step 2: after exit. Pick the open trade, fill in the result and how it felt.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Screen, Field, Picker } from '../components/ui.jsx';
import { useStore } from '../data/store.jsx';
import { EMOTIONS_AFTER, MISTAKES } from '../data/defaults.js';
import { fmtTime, toMin, money } from '../lib/rules.js';

export default function CloseTrade({ now, go, toast }) {
  const { trades, settings, saveTrade, deleteTrade } = useStore();
  const open = trades.filter(t => t.status === 'open');
  const [selId, setSel] = useState(open[0]?.id);
  const sel = open.find(t => t.id === selId) || open[0];
  const pastFlat = now.getHours() * 60 + now.getMinutes() >= toMin(settings.flatBy);
  const [f, setF] = useState({ exit: '', pnl: '', emotionAfter: '', mistake: '', notes: '' });
  const set = k => e => setF(p => ({ ...p, [k]: e?.target ? e.target.value : e }));

  useEffect(() => { if (pastFlat && !f.mistake) setF(p => ({ ...p, mistake: 'Held past 9 PM' })); }, [pastFlat]);
  // Pre-pick "Outside window" for a trade opened outside the window (you can change it)
  useEffect(() => { if (sel && sel.inWindow === false) setF(p => (p.mistake ? p : { ...p, mistake: 'Outside window' })); }, [sel?.id]);

  const ready = sel && f.pnl !== '' && !isNaN(Number(f.pnl)) && f.emotionAfter && f.mistake;

  function save() {
    if (!ready) return;
    saveTrade({
      ...sel, status: 'closed', closedAt: now.toISOString(),
      exit: f.exit === '' ? '' : Number(f.exit), pnl: Number(f.pnl),
      emotionAfter: f.emotionAfter, mistake: f.mistake, notes: f.notes,
      allRules: sel.allRules && f.mistake === 'None (clean trade)',
    });
    setF({ exit: '', pnl: '', emotionAfter: '', mistake: '', notes: '' });
    toast(`Closed. ${settings.cooldownMin}-minute cooldown started.`);
    go('today');
  }

  if (!open.length) {
    return (
      <Screen eyebrow="Step 2 of 2" title="Close a trade">
        <div className="card empty">No open trades.<br />Log an entry first, then close it here when it ends.</div>
        <button className="ghost" onClick={() => go('log')}>Go to Log</button>
      </Screen>
    );
  }

  return (
    <Screen eyebrow="Step 2 of 2" title="Close a trade">
      {pastFlat && (
        <motion.div className="banner warn" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
          <strong style={{ color: 'var(--warn)' }}>It's past {fmtTime(settings.flatBy)}.</strong>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>Close it in MT5 now, log it, and log out. Nothing open while you sleep.</div>
        </motion.div>
      )}

      <div className="stack" style={{ gap: 8 }}>
        <span className="label" style={{ marginBottom: 0 }}>Open trades</span>
        {open.map(t => {
          const on = t.id === sel.id;
          return (
            <button key={t.id} onClick={() => setSel(t.id)} className="card"
              style={{ textAlign: 'left', borderColor: on ? 'var(--accent)' : 'var(--border)', background: on ? 'var(--accentSoft)' : 'var(--surface)' }}>
              <div className="row" style={{ fontWeight: 600 }}>
                <span>{t.index} · {t.side} {t.size}</span>
                <span style={{ fontSize: 12, color: on ? 'var(--accent)' : 'var(--muted)' }}>{on ? 'Selected' : 'Open'}</span>
              </div>
              <div className="muted num" style={{ fontSize: 12, marginTop: 4 }}>
                {t.demo ? 'DEMO · ' : ''}{t.setup} · {fmtTime(t.time)} · in {t.entry} · SL {t.sl} · risk {money(t.riskAtSl)}
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid2">
        <Field label="Exit price"><input className="input num" inputMode="decimal" value={f.exit} onChange={set('exit')} /></Field>
        <Field label="P/L ($)">
          <input className="input num" inputMode="decimal" value={f.pnl} onChange={set('pnl')} placeholder="-2.10 or 3.85"
            style={{ color: Number(f.pnl) > 0 ? 'var(--profit)' : Number(f.pnl) < 0 ? 'var(--loss)' : undefined, fontWeight: 600 }} />
        </Field>
      </div>

      <div>
        <span className="label">How do I feel after the exit?</span>
        <Picker variant="chips" options={EMOTIONS_AFTER} value={f.emotionAfter} onChange={set('emotionAfter')} />
      </div>
      <div>
        <span className="label">Mistake (if any)</span>
        <Picker variant="chips" options={MISTAKES} value={f.mistake} onChange={set('mistake')} />
      </div>
      <Field label="Notes">
        <textarea className="input" rows={3} value={f.notes} onChange={set('notes')} placeholder="What did I see? Did I follow the plan?" />
      </Field>

      <button className="primary" disabled={!ready} onClick={save}>Save and close trade</button>
      <button className="ghost" style={{ color: 'var(--loss)' }}
        onClick={() => { if (confirm('Delete this open trade? Use this only if you logged it by mistake.')) deleteTrade(sel.id); }}>
        Delete (logged by mistake)
      </button>
    </Screen>
  );
}
