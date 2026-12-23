// History: every trade, newest first. Filter by account, setup and result,
// then tap a trade to open its full review card (plan, checklist, feelings,
// how it closed, notes). Read-only: closed trades are never edited here.
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '../data/store.jsx';
import { Screen, Picker } from '../components/ui.jsx';
import { SETUPS } from '../data/defaults.js';
import { fmtTime, money, rMultiple, mistakeTags, chicagoHour, hourLabel, excursionR, exitTypeFromMt5, mt5Stats, excursionPts, fmtPts } from '../lib/rules.js';
import Screenshots from '../components/Screenshots.jsx';
import AccountSelect from '../components/AccountSelect.jsx';
import { findAccount, accountIdOf, accountForLogin } from '../lib/accounts.js';

const RESULT_FILTER = ['All', 'Wins', 'Losses', 'Open'];

export default function History({ go }) {
  const { trades, mt5, settings } = useStore();
  const [acct, setAcct] = useState('all');   // an account id, or 'all'
  const nameOf = t => findAccount(settings, accountIdOf(t))?.name || '';
  const [result, setResult] = useState('All');
  const [setup, setSetup] = useState('All setups');
  const [openId, setOpenId] = useState(null);

  // Setups to filter by: your setup list plus any older names found in trades
  const setupOptions = useMemo(() => {
    const names = new Set(SETUPS);
    trades.forEach(t => t.setup && names.add(t.setup));
    return ['All setups', ...names];
  }, [trades]);

  const list = useMemo(() => trades
    .filter(t => acct === 'all' || accountIdOf(t) === acct)
    .filter(t => setup === 'All setups' || t.setup === setup)
    .filter(t => result === 'All'
      || (result === 'Open' && t.status === 'open')
      || (result === 'Wins' && t.status === 'closed' && t.pnl > 0)
      || (result === 'Losses' && t.status === 'closed' && t.pnl <= 0))
    .sort((a, b) => (b.openedAt || '').localeCompare(a.openedAt || '')),
  [trades, acct, setup, result]);

  // Group by date so the list reads like a diary
  const groups = useMemo(() => {
    const g = [];
    for (const t of list) {
      const last = g[g.length - 1];
      if (last && last.date === t.date) last.items.push(t); else g.push({ date: t.date, items: [t] });
    }
    return g;
  }, [list]);

  // MT5 trades (from TradeSync) that no journal trade is linked to
  const linkedIds = new Set(trades.filter(t => t.mt5).map(t => String(t.mt5.positionId)));
  const mt5Only = (mt5 || []).filter(p => !linkedIds.has(String(p.position_id)))
    // an MT5 trade belongs to the account whose login it came from
    .filter(p => acct === 'all' || accountForLogin(settings.accounts, p.account)?.id === acct)
    // the same Result filter as journal trades (MT5 trades are always closed);
    // MT5 trades have no setup, so a chosen setup hides them
    .filter(p => setup === 'All setups')
    .filter(p => result === 'All'
      || (result === 'Wins' && Number(p.net) > 0)
      || (result === 'Losses' && Number(p.net) <= 0));
  const [showMt5, setShowMt5] = useState(false);
  const [openMt5, setOpenMt5] = useState(null);

  const closed = list.filter(t => t.status === 'closed');
  const pnl = closed.reduce((a, t) => a + (Number(t.pnl) || 0), 0);
  const wins = closed.filter(t => t.pnl > 0).length;

  return (
    <Screen eyebrow={`${list.length} trade${list.length === 1 ? '' : 's'}`} title="History">
      <AccountSelect settings={settings} value={acct} onChange={setAcct} withAll onManage={() => go('settings')} />
      <Picker options={RESULT_FILTER} value={result} onChange={setResult} />
      <select className="input" aria-label="Filter by setup" value={setup} onChange={e => setSetup(e.target.value)}>
        {setupOptions.map(s => <option key={s} value={s}>{s}</option>)}
      </select>

      {closed.length > 0 && (
        <div className="card row" style={{ fontSize: 13 }}>
          <span className="muted">{closed.length} closed · {Math.round((wins / closed.length) * 100)}% win</span>
          <span className={`num ${pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600 }}>{money(pnl, true)}</span>
        </div>
      )}

      {mt5Only.length > 0 && (
        <div className="card stack" style={{ gap: 6 }}>
          <button type="button" className="row" style={{ background: 'none', border: 0, padding: 0, color: 'inherit', fontSize: 13 }}
            aria-expanded={showMt5} onClick={() => setShowMt5(v => !v)}>
            <span><strong>{mt5Only.length} MT5 trade{mt5Only.length === 1 ? '' : 's'}</strong> not in your journal</span>
            <span className="muted">{showMt5 ? 'Hide' : 'Show'}</span>
          </button>
          {showMt5 && mt5Only.map(p => {
            const st = mt5Stats(p), isOpen = openMt5 === p.position_id;
            const fmtR = v => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)}R`);
            return (
              <div key={p.position_id} style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
                <button type="button" className="row" aria-expanded={isOpen} onClick={() => setOpenMt5(isOpen ? null : p.position_id)}
                  style={{ background: 'none', border: 0, padding: 0, color: 'inherit', width: '100%', textAlign: 'left', fontSize: 12 }}>
                  <span>{acct === 'all' && accountForLogin(settings.accounts, p.account) ? `${accountForLogin(settings.accounts, p.account).name} · ` : ''}{new Date(p.open_time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {p.symbol} · {p.side}</span>
                  <span className={`num ${p.net >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600 }}>{money(Number(p.net), true)}</span>
                </button>
                {isOpen && (
                  <div className="stack" style={{ gap: 3, fontSize: 12, marginTop: 6 }}>
                    <Line k="Lots" v={p.volume} />
                    <Line k="In / out" v={`${p.open_price} / ${p.close_price}`} />
                    <Line k="First stop / last stop" v={`${p.original_sl ?? '—'} / ${p.final_sl ?? '—'}`} />
                    <Line k="How it closed" v={exitTypeFromMt5(p.close_reason)} />
                    <Line k="Result in R" v={fmtR(st.r)} good={st.r > 0} bad={st.r < 0} />
                    {st.mfe != null ? <>
                      <Line k="Best it got (MFE)" v={fmtR(st.mfe)} good={st.mfe > 0} />
                      <Line k="Worst it got (MAE)" v={fmtR(st.mae)} bad={st.mae < 0} />
                    </> : (() => {
                      // no first stop: show the moves as price distance instead of R
                      const px = excursionPts(p.side, p.open_price, p.mfe_price, p.mae_price);
                      return px ? <>
                        <Line k="Best it got (MFE)" v={fmtPts(px.mfe)} good={px.mfe > 0} />
                        <Line k="Worst it got (MAE)" v={fmtPts(px.mae)} bad={px.mae < 0} />
                      </> : null;
                    })()}
                    {st.r == null && <div className="muted" style={{ fontSize: 11 }}>No R: there's no first stop for this trade (it closed before TradeSync recorded stops), so the moves show in price points.</div>}
                  </div>
                )}
              </div>
            );
          })}
          {showMt5 && <div className="muted" style={{ fontSize: 11 }}>These came from MT5 with no matching journal entry (no plan, checklist or feelings).</div>}
        </div>
      )}

      {list.length === 0 && <div className="card empty">No trades match these filters.</div>}

      {groups.map(g => (
        <div key={g.date} className="stack" style={{ gap: 8 }}>
          <span className="section-title">{fmtDate(g.date)}</span>
          {g.items.map(t => (
            <div key={t.id}>
              <button type="button" className="card trade" style={{ width: '100%', textAlign: 'left' }}
                aria-expanded={openId === t.id} onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>
                    {acct === 'all' && nameOf(t) ? `${nameOf(t)} · ` : ''}{fmtTime(t.time)} · {t.setup} · {t.side}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                    {t.index}{t.exitType ? ` · ${t.exitType}` : ''}{t.status === 'closed' ? ` · ${t.mistake === 'None (clean trade)' ? 'clean' : t.mistake}` : ''}
                  </div>
                </div>
                <span className={`num ${t.pnl > 0 ? 'profit' : t.pnl < 0 ? 'loss' : 'muted'}`} style={{ fontWeight: 600 }}>
                  {t.status === 'open' ? 'Open' : money(t.pnl, true)}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {openId === t.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    style={{ overflow: 'hidden' }}>
                    <Review t={t} go={go} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      ))}
    </Screen>
  );
}

// The full review card for one trade
function Review({ t, go }) {
  const plannedR = t.plannedR != null ? `${t.plannedR}R` : '—';
  // Result in R, measured from the original stop
  const r = rMultiple(t);
  const resultR = r == null ? '—' : `${r > 0 ? '+' : ''}${r.toFixed(1)}R`;
  const flagged = Array.isArray(t.autoTags) && t.autoTags.includes('Revenge trade');
  const hour = chicagoHour(t.openedAt);
  const x = excursionR(t);
  const xp = !x && t.mt5 ? excursionPts(t.side, t.mt5.openPrice ?? t.entry, t.mt5.mfePrice, t.mt5.maePrice) : null;
  return (
    <div className="card stack" style={{ gap: 10, marginTop: 6, fontSize: 13 }}>
      <Section title="Plan">
        <Line k="Instrument" v={`${t.index} · ${t.size} lots`} />
        {hour != null && <Line k="Entry hour (Central)" v={hourLabel(hour)} />}
        <Line k="Entry / original stop / target" v={`${t.entry} / ${t.originalSl ?? t.sl} / ${t.tp === '' ? '—' : t.tp}`} />
        <Line k="Risk at stop" v={t.riskAtSl ? money(t.riskAtSl) : '—'} />
        <Line k="Planned reward" v={plannedR} />
      </Section>

      <Section title="Rules">
        <Line k="All rules followed" v={yes(t.allRules)} />
        {t.inWindow === false && <Line k="Window" v="Outside window" bad />}
        {t.riskOk === false && <Line k="Risk" v="Over the max" bad />}
        {t.cooldownOk === false && <Line k="Cooldown" v="Entered during cooldown" bad />}
        {flagged && <Line k="App's revenge flag" v={t.revengeCleared ? 'Flagged, you cleared it' : 'Flagged, kept'} bad={!t.revengeCleared} />}
      </Section>

      {Array.isArray(t.setupChecklist) && t.setupChecklist.length > 0 && (
        <Section title={`${t.setup} checklist`}>
          {t.setupChecklist.map(c => (
            <div key={c.item} className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
              <span className={c.ticked ? 'profit' : 'loss'} aria-label={c.ticked ? 'ticked' : 'not ticked'}>{c.ticked ? '✓' : '✗'}</span>
              <span>{c.item}</span>
            </div>
          ))}
        </Section>
      )}

      <Section title="Feelings">
        <Line k="Before" v={t.emotionBefore || '—'} />
        <Line k="After" v={t.emotionAfter || '—'} />
      </Section>

      {t.status === 'closed' ? (
        <Section title="Result">
          <Line k="How it closed" v={t.exitType || 'Not recorded'} />
          <Line k="Exit price" v={t.exit === '' || t.exit == null ? '—' : t.exit} />
          <Line k="P/L" v={money(t.pnl, true)} good={t.pnl > 0} bad={t.pnl < 0} />
          <Line k="Result in R" v={resultR} />
          {x && <Line k="Best it got (MFE)" v={`${x.mfe > 0 ? '+' : ''}${x.mfe.toFixed(1)}R`} good={x.mfe > 0} />}
          {x && <Line k="Worst it got (MAE)" v={`${x.mae.toFixed(1)}R`} bad={x.mae < 0} />}
          {xp && <Line k="Best it got (MFE)" v={fmtPts(xp.mfe)} good={xp.mfe > 0} />}
          {xp && <Line k="Worst it got (MAE)" v={fmtPts(xp.mae)} bad={xp.mae < 0} />}
          {t.mt5 && <Line k="Source" v={`MT5 #${t.mt5.positionId}`} />}
          <Line k="Mistakes counted" v={mistakeTags(t).join(', ') || 'None'} bad={mistakeTags(t).length > 0} />
        </Section>
      ) : (
        <button className="primary" onClick={() => go('close')}>Close this trade</button>
      )}

      <Screenshots trade={t} />

      {t.notes && (
        <Section title="Notes">
          <div style={{ lineHeight: 1.5 }}>{t.notes}</div>
        </Section>
      )}
    </div>
  );
}

const Section = ({ title, children }) => (
  <div className="stack" style={{ gap: 4 }}>
    <div className="muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 }}>{title}</div>
    {children}
  </div>
);
const Line = ({ k, v, good, bad }) => (
  <div className="row"><span className="muted">{k}</span><span className={`num ${good ? 'profit' : bad ? 'loss' : ''}`}>{v}</span></div>
);
const yes = b => (b === true ? 'Yes' : b === false ? 'No' : '—');
function fmtDate(d) {
  if (!d) return 'No date';
  const dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
