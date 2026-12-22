// Step 1: before entry. Every rule check must pass before Save unlocks.
import { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Screen, Field, Picker, Check, SuggestInput } from '../components/ui.jsx';
import { IconLock, IconUnlock, IconGear } from '../components/icons.jsx';
import { useStore, newId } from '../data/store.jsx';
import { SETUPS, SIDES, EMOTIONS_BEFORE, DEFAULT_SETUP_CHECKS } from '../data/defaults.js';
import AccountSelect from '../components/AccountSelect.jsx';
import { activeAccount, findAccount, accountSettings, tradesOf, personalStopStatus } from '../lib/accounts.js';
import { entryChecks, todayStr, timeStr, fmtTime, money, pastValues, revengeFlag, withMt5Trades, accountBalance, riskBudget } from '../lib/rules.js';

export default function LogEntry({ now, go, toast }) {
  const { trades: logged, settings: shared, saveTrade, setActiveAccount, mt5, refreshMt5 } = useStore();
  useEffect(() => { refreshMt5(); }, [refreshMt5]);
  // logged trades + MT5 trades you didn't log: limits, cooldown and the
  // revenge flag count both (lib/rules.js withMt5Trades)
  const trades = useMemo(() => withMt5Trades(logged, mt5, shared.accounts), [logged, mt5, shared.accounts]);
  const instruments = (shared.instruments || []).filter(i => i.name && i.name.trim());
  const last = logged[logged.length - 1];
  // Size to pre-fill: the instrument's default from Settings, else the
  // size you last used on that instrument.
  const sizeFor = name => {
    const inst = instruments.find(i => i.name === name);
    if (inst && inst.size !== '' && inst.size != null) return String(inst.size);
    const prev = [...trades].reverse().find(t => t.index === name);
    return prev ? String(prev.size) : '';
  };
  const firstIndex = instruments.some(i => i.name === last?.index) ? last.index : (instruments[0]?.name || '');
  const blank = () => ({
    index: firstIndex, other: '', size: sizeFor(firstIndex), setup: '', side: 'Buy',
    entry: '', sl: '', tp: '', riskAtSl: '', emotionBefore: '', candleClose: false,
    accountId: activeAccount(shared)?.id || '', when: '', ticks: {},
  });
  const [f, setF] = useState(blank);
  const set = k => e => setF(p => ({ ...p, [k]: e?.target ? e.target.value : e }));

  const pickIndex = e => {
    const name = e.target.value;
    setF(p => ({ ...p, index: name, size: name === '__other' ? p.size : sizeFor(name) }));
  };
  const instrumentName = f.index === '__other' ? f.other.trim() : f.index;
  // The picked setup's own checklist (from Settings). Reminders only.
  const setupItems = f.setup ? (shared.setupChecks?.[f.setup] ?? DEFAULT_SETUP_CHECKS[f.setup] ?? []).filter(i => i.trim()) : [];
  const pickSetup = s => setF(p => ({ ...p, setup: s, ticks: {} }));
  const toggleTick = item => setF(p => ({ ...p, ticks: { ...p.ticks, [item]: !p.ticks[item] } }));
  const ticked = setupItems.filter(i => f.ticks[i]).length;
  // Instruments you've traded before that aren't already in the dropdown
  const pastInstruments = useMemo(() => pastValues(trades, 'index', { exclude: instruments.map(i => i.name) }), [trades, instruments]);

  // Each account is checked on its own: its own limits, cooldown and open
  // trade (lib/accounts.js). The personal daily stop covers all real ones.
  const account = findAccount(shared, f.accountId) || activeAccount(shared);
  const backtest = account?.type === 'backtest';
  const settings = accountSettings(shared, account, todayStr(now));
  const sameAcct = useMemo(() => (account ? tradesOf(trades, account.id) : trades), [trades, account?.id]);
  // risk budget: a fixed % of this account's balance (lib/rules.js)
  const balance = accountBalance({ account, trades: logged, positions: mt5 });
  const budget = riskBudget(balance, settings.riskPct ?? 2);
  const personal = account?.type === 'real' ? personalStopStatus({ trades, settings: shared, date: todayStr(now) }) : null;
  // Backtest trades take the date and time of the chart, not now.
  const when = backtest && f.when ? new Date(f.when) : now;
  // The app's own revenge check: an entry soon after a losing trade
  const revenge = !backtest && revengeFlag(sameAcct, now, settings.cooldownMin || 15);
  const gate = useMemo(() => entryChecks({ now, form: { ...f, index: instrumentName }, settings, trades: sameAcct, backtest, personal }),
    [now, f, settings, sameAcct, backtest, personal?.hit, personal?.pnl]);
  const left = gate.checks.filter(c => !c.ok && !c.soft).length;
  const outside = gate.canSave && !gate.inWindow;
  const overRisk = gate.canSave && !gate.riskOk;
  const flagged = outside || overRisk; // saves allowed, but logged as a broken rule

  function save() {
    if (!gate.canSave) return;
    if (backtest && !f.when) { toast('Pick the date and time of the backtest trade.'); return; }
    if (outside && !confirm('You are outside your trading window. Save this entry as a broken rule ("Outside window")?')) return;
    if (overRisk && !confirm(`Risk ${money(Number(f.riskAtSl))} is over your ${money(settings.maxLossPerTrade)} max. Save this entry as a broken rule ("Risk over limit")?`)) return;
    saveTrade({
      id: newId(), status: 'open', date: todayStr(when), time: timeStr(when), openedAt: when.toISOString(),
      accountId: account?.id, backtest: backtest || undefined,
      index: instrumentName, setup: f.setup, side: f.side, size: Number(f.size) || f.size,
      entry: Number(f.entry) || f.entry, sl: Number(f.sl), originalSl: Number(f.sl), tp: f.tp === '' ? '' : Number(f.tp),
      autoTags: revenge ? ['Revenge trade'] : [],
      demo: account ? account.type !== 'real' : false, riskAtSl: Number(f.riskAtSl), plannedR: gate.rr.r != null ? +gate.rr.r.toFixed(2) : null, emotionBefore: f.emotionBefore, candleClose: f.candleClose,
      inWindow: gate.inWindow, slSet: gate.slSet, riskOk: gate.riskOk, cooldownOk: gate.cooldownOk,
      allRules: gate.allOk,
      setupChecklist: setupItems.map(item => ({ item, ticked: !!f.ticks[item] })),
      setupChecklistDone: setupItems.length ? ticked === setupItems.length : null,
    });
    if (account) setActiveAccount(account.id);
    setF({ ...blank(), accountId: account?.id || '' });
    toast('Entry saved. Close it on the Close tab when it ends.');
    go('close');
  }

  return (
    <Screen eyebrow={`Step 1 of 2 · ${fmtTime(timeStr(now))}`} title="Before entry"
      right={<button className="icon-btn" aria-label="Settings" onClick={() => go('settings')}><IconGear size={20} /></button>}>

      <div className="stack" style={{ gap: 6 }}>
        <span className="label">Account</span>
        <AccountSelect settings={shared} value={account?.id || ''} onChange={id => setF(p => ({ ...p, accountId: id }))} onManage={() => go('settings')} />
      </div>

      {backtest && (
        <Field label="Backtest trade: date and time on the chart">
          <input className="input num" type="datetime-local" value={f.when} onChange={set('when')} />
        </Field>
      )}

      {revenge && (
        <div className="card" style={{ borderColor: 'var(--warn)', fontSize: 13, lineHeight: 1.45 }}>
          <strong style={{ color: 'var(--warn)' }}>Revenge check:</strong> you closed a losing trade in the last {settings.cooldownMin || 15} minutes. If you save, the app tags this trade "Revenge trade". You can clear the tag when you close it.
        </div>
      )}

      <div className="grid2">
        <Field label="Index">
          <select className="input" value={f.index} onChange={pickIndex}>
            {instruments.map(i => <option key={i.name} value={i.name}>{i.name}</option>)}
            <option value="__other">Other…</option>
          </select>
        </Field>
        <Field label="Size (lots)">
          <input className="input num" inputMode="decimal" value={f.size} onChange={set('size')} placeholder="0.5" />
        </Field>
      </div>

      {f.index === '__other' && (
        <Field label="Instrument name">
          <SuggestInput options={pastInstruments} value={f.other} onChange={set('other')} placeholder="e.g. Micro Crude (MCL)" />
        </Field>
      )}

      <div>
        <span className="label">Setup</span>
        <Picker options={SETUPS} value={f.setup} onChange={pickSetup} cols={2} />
        {f.setup && setupItems.length > 0 && (
          <div className="card" style={{ marginTop: 8, padding: '6px 14px' }}>
            <div className="row" style={{ fontSize: 13, padding: '6px 0' }}>
              <strong>{f.setup} checklist</strong>
              <span className="muted num">{ticked}/{setupItems.length}</span>
            </div>
            {setupItems.map(item => (
              <Check key={item} ok={!!f.ticks[item]} label={item} tag="reminder" onClick={() => toggleTick(item)} />
            ))}
          </div>
        )}
        {!f.setup && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Pick a setup to see its checklist.</div>}
      </div>
      <Picker options={SIDES} value={f.side} onChange={set('side')} />

      <div className="grid3">
        <Field label="Entry"><input className="input num" inputMode="decimal" value={f.entry} onChange={set('entry')} /></Field>
        <Field label="Stop loss"><input className="input num" inputMode="decimal" value={f.sl} onChange={set('sl')} /></Field>
        <Field label="Take profit"><input className="input num" inputMode="decimal" value={f.tp} onChange={set('tp')} /></Field>
      </div>

      {gate.rr.dist != null && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="muted" style={{ fontSize: 12 }}>Risk distance {gate.rr.dist.toFixed(2)} pts · {settings.targetR ?? 2}R target</div>
            <div className="num" style={{ fontSize: 18, fontWeight: 600, color: 'var(--accent)' }}>{gate.rr.target(settings.targetR ?? 2)}</div>
            {!gate.rr.sideOk && <div style={{ fontSize: 12, color: 'var(--loss)' }}>Stop should be {f.side === 'Sell' ? 'above' : 'below'} entry for a {f.side.toLowerCase()}.</div>}
          </div>
          <button type="button" className="ghost" style={{ width: 'auto', padding: '10px 14px' }}
            onClick={() => setF(p => ({ ...p, tp: String(gate.rr.target(settings.targetR ?? 2)) }))}>
            Use {settings.targetR ?? 2}R
          </button>
        </div>
      )}

      <Field label={`Loss if stop is hit · max ${money(settings.maxLossPerTrade)}`}>
        <input className="input num" inputMode="decimal" value={f.riskAtSl} onChange={set('riskAtSl')} placeholder="Check in MT5" />
      </Field>
      {budget != null && (
        <div className="muted" style={{ fontSize: 12, marginTop: -6 }}>
          {settings.riskPct ?? 2}% of your {money(balance)} balance = <strong>{money(budget)}</strong> per trade.
          {Number(f.riskAtSl) > budget ? ' This trade risks more: pick a smaller lot.' : ''}
        </div>
      )}

      <div>
        <span className="label">How do I feel right now?</span>
        <Picker variant="chips" options={EMOTIONS_BEFORE} value={f.emotionBefore} onChange={set('emotionBefore')} />
      </div>

      <div className="card" style={{ paddingTop: 6, paddingBottom: 6 }}>
        {gate.checks.map(c => (
          <Check key={c.key} ok={c.ok} label={c.label} tag={c.soft && !c.ok ? 'warning' : c.auto ? 'auto' : 'tap'}
            onClick={c.key === 'candle' ? () => setF(p => ({ ...p, candleClose: !p.candleClose })) : undefined} />
        ))}
      </div>

      <motion.button className="primary" disabled={!gate.canSave} onClick={save}
        animate={gate.canSave ? { scale: [1, 1.03, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}
        style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8,
          ...(flagged ? { background: 'var(--warn)', color: 'var(--bg)' } : {}) }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={gate.canSave ? 'u' : 'l'} initial={{ rotate: -30, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }}
            exit={{ rotate: 30, opacity: 0 }} transition={{ duration: 0.2 }} style={{ display: 'grid' }}>
            {gate.canSave ? <IconUnlock size={18} /> : <IconLock size={18} />}
          </motion.span>
        </AnimatePresence>
        {!gate.canSave ? `Locked · ${left} check${left > 1 ? 's' : ''} left` : outside && overRisk ? 'Save entry (2 broken rules)' : outside ? 'Save entry (outside window)' : overRisk ? 'Save entry (risk over limit)' : 'Save entry'}
      </motion.button>
    </Screen>
  );
}
