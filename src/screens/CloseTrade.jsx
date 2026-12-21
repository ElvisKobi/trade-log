// Step 2: after exit. Pick the open trade, fill in the result and how it felt.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Screen, Field, Picker, SuggestChips } from '../components/ui.jsx';
import Screenshots from '../components/Screenshots.jsx';
import { useStore } from '../data/store.jsx';
import { EMOTIONS_AFTER, MISTAKES, EXIT_TYPES } from '../data/defaults.js';
import { fmtTime, toMin, money, pastValues, matching, rMultiple, matchMt5, exitTypeFromMt5, todayStr } from '../lib/rules.js';
import { findAccount, accountIdOf, accountSettings } from '../lib/accounts.js';

export default function CloseTrade({ now, go, toast }) {
  const { trades, settings: shared, saveTrade, deleteTrade, mt5, refreshMt5 } = useStore();
  const open = trades.filter(t => t.status === 'open');
  const [selId, setSel] = useState(open[0]?.id);
  const sel = open.find(t => t.id === selId) || open[0];
  // the selected trade's own account and limits
  const account = sel ? findAccount(shared, accountIdOf(sel)) : null;
  const settings = accountSettings(shared, account, todayStr(now));
  const backtest = account?.type === 'backtest';
  const pastFlat = !backtest && now.getHours() * 60 + now.getMinutes() >= toMin(settings.flatBy);
  // Notes you've written before, for suggestions while you type
  const pastNotes = pastValues(trades, 'notes', { limit: 200 });
  const blank = { revengeCleared: false, exitType: '', exit: '', pnl: '', emotionAfter: '', mistake: '', notes: '' };
  const [f, setF] = useState(blank);
  const set = k => e => setF(p => ({ ...p, [k]: e?.target ? e.target.value : e }));

  useEffect(() => { if (pastFlat && !f.mistake) setF(p => ({ ...p, mistake: 'Held past 9 PM' })); }, [pastFlat]);
  // Pre-pick "Outside window" for a trade opened outside the window (you can change it)
  useEffect(() => { if (sel && sel.inWindow === false) setF(p => (p.mistake ? p : { ...p, mistake: 'Outside window' })); }, [sel?.id]);
  // Switching to another open trade clears the result filled in for the last one
  useEffect(() => { setF(p => ({ ...p, exitType: '', exit: '', pnl: '', revengeCleared: false })); }, [sel?.id]);
  // Same for a trade saved with risk over the max
  useEffect(() => { if (sel && sel.riskOk === false) setF(p => (p.mistake ? p : { ...p, mistake: 'Risk over limit' })); }, [sel?.id]);

  // Picking how it ended fills in the exit price and an estimated P/L from
  // the plan: stop hit = minus the risk; target hit = risk x planned R.
  // Both stay editable, because spread and slippage change the real number.
  function pickExit(type) {
    setF(p => {
      const next = { ...p, exitType: type };
      const risk = Number(sel?.riskAtSl) || 0;
      if (type === 'Hit stop loss') {
        next.exit = sel?.sl ?? '';
        next.pnl = risk ? String(-risk) : '';
      } else if (type === 'Hit take profit') {
        next.exit = sel?.tp ?? '';
        next.pnl = risk && sel?.plannedR ? (risk * sel.plannedR).toFixed(2) : '';
      } else if (p.exitType && p.exitType !== 'Closed it myself') {
        next.exit = ''; next.pnl = ''; // clear the estimate we filled in
      }
      return next;
    });
  }
  const estimated = f.exitType === 'Hit stop loss' || f.exitType === 'Hit take profit';
  const manualWin = f.exitType === 'Closed it myself' && Number(f.pnl) > 0;

  const flagged = Array.isArray(sel?.autoTags) && sel.autoTags.includes('Revenge trade');
  // The MT5 position for this trade, if TradeSync has sent it
  useEffect(() => { refreshMt5(); }, [sel?.id]);
  const mt5Match = sel && !backtest ? matchMt5(sel, mt5, trades, 10, account) : null;
  const [linked, setLinked] = useState(null);   // the position you chose to use
  useEffect(() => { setLinked(null); }, [sel?.id]);
  function applyMt5() {
    const p = mt5Match;
    setLinked(p);
    setF(f0 => ({ ...f0, exitType: exitTypeFromMt5(p.close_reason), exit: p.close_price ?? '', pnl: String(p.net ?? '') }));
  }
  const ready = sel && f.exitType && f.pnl !== '' && !isNaN(Number(f.pnl)) && f.emotionAfter && f.mistake;

  function save() {
    if (!ready) return;
    const closed = {
      // a backtest trade has no real close time, so it keeps its chart time
      ...sel, status: 'closed', closedAt: backtest ? sel.openedAt : now.toISOString(),
      exitType: f.exitType, exit: f.exit === '' ? '' : Number(f.exit), pnl: Number(f.pnl),
      emotionAfter: f.emotionAfter, mistake: f.mistake, notes: f.notes,
      allRules: sel.allRules && f.mistake === 'None (clean trade)',
      // your answer sits NEXT TO the app's flag; autoTags is never changed
      revengeCleared: flagged ? f.revengeCleared : undefined,
      // the MT5 record this close came from: real prices, times, MFE/MAE
      mt5: linked ? {
        positionId: linked.position_id, openTime: linked.open_time, closeTime: linked.close_time,
        openPrice: linked.open_price, closePrice: linked.close_price, volume: linked.volume,
        originalSl: linked.original_sl, finalSl: linked.final_sl, net: linked.net, closeReason: linked.close_reason,
        mfePrice: linked.mfe_price, maePrice: linked.mae_price,
      } : sel.mt5,
    };
    closed.rMultiple = rMultiple(closed);
    saveTrade(closed);
    setF(blank);
    toast(backtest ? 'Backtest trade closed.' : `Closed. ${settings.cooldownMin}-minute cooldown started.`);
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
                {(() => { const a = findAccount(shared, accountIdOf(t)); return a ? `${a.name} · ` : ''; })()}{t.setup} · {fmtTime(t.time)} · in {t.entry} · SL {t.sl} · risk {money(t.riskAtSl)}
              </div>
            </button>
          );
        })}
      </div>

      {sel && mt5Match && (
        <div className="card stack" style={{ gap: 8, borderColor: linked ? 'var(--profit)' : 'var(--accent)' }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{linked ? 'Using the MT5 numbers' : 'MT5 trade found'}</div>
          <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
            {mt5Match.symbol} {mt5Match.side} {mt5Match.volume} lots · in {mt5Match.open_price} → out {mt5Match.close_price}
            {' · '}{exitTypeFromMt5(mt5Match.close_reason)} · <span className={mt5Match.net >= 0 ? 'profit' : 'loss'}>{money(Number(mt5Match.net), true)}</span>
          </div>
          {!linked && <button className="primary" onClick={applyMt5}>Use these numbers</button>}
          {linked && <div className="muted" style={{ fontSize: 11 }}>Exit, P/L and how it closed are filled in from MT5. Add your feelings and notes, then close.</div>}
        </div>
      )}

      {sel && flagged && (
        <div className="card stack" style={{ gap: 6, borderColor: 'var(--warn)' }}>
          <div style={{ fontSize: 13, lineHeight: 1.45 }}><strong style={{ color: 'var(--warn)' }}>The app flagged this as a revenge trade:</strong> it was entered soon after a losing trade.</div>
          <Picker options={['Keep the flag', 'Not revenge: clear it']} value={f.revengeCleared ? 'Not revenge: clear it' : 'Keep the flag'}
            onChange={v => setF(p => ({ ...p, revengeCleared: v !== 'Keep the flag' }))} cols={2} />
          <div className="muted" style={{ fontSize: 11 }}>Either way the app's original flag stays on record, so Summary can show "flagged vs cleared".</div>
        </div>
      )}

      <div>
        <span className="label">How did it close?</span>
        <Picker options={EXIT_TYPES} value={f.exitType} onChange={pickExit} cols={3} />
        {estimated && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Filled in from your plan. Check the real P/L in MT5: spread and slippage change it.</div>}
        {manualWin && <div className="muted" style={{ fontSize: 12, marginTop: 6, color: 'var(--warn)' }}>You closed a winner before your target. Was it planned, or fear?</div>}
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
        <SuggestChips suggestions={matching(pastNotes, f.notes)} onPick={v => setF(p => ({ ...p, notes: v }))} />
      </Field>

      {sel && <Screenshots trade={sel} />}

      <button className="primary" disabled={!ready} onClick={save}>Save and close trade</button>
      <button className="ghost" style={{ color: 'var(--loss)' }}
        onClick={() => { if (confirm('Delete this open trade? Use this only if you logged it by mistake.')) deleteTrade(sel.id); }}>
        Delete (logged by mistake)
      </button>
    </Screen>
  );
}
