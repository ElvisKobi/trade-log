// Today: the STOP / OK banner, limits, phase progress and today's trades.
import { motion } from 'framer-motion';
import { Screen, Bar, CountUp } from '../components/ui.jsx';
import { IconGear } from '../components/icons.jsx';
import { useStore } from '../data/store.jsx';
import { dayStats, summary, todayStr, fmtTime, timeStr, money, toMin, cooldownLeft, fmtCountdown, withMt5Trades, accountBalance, riskBudget } from '../lib/rules.js';
import { useEffect } from 'react';
import AccountSelect from '../components/AccountSelect.jsx';
import { activeAccount, accountSettings, tradesOf, personalStopStatus } from '../lib/accounts.js';

export default function Today({ now, go }) {
  const { trades: logged, settings: shared, setActiveAccount, mt5, refreshMt5 } = useStore();
  // fetch the latest MT5 trades when Today opens
  useEffect(() => { refreshMt5(); }, [refreshMt5]);
  // logged trades + MT5 trades you didn't log, so limits count both
  const allTrades = withMt5Trades(logged, mt5, shared.accounts);
  // Today shows one account at a time (the switcher below): its own
  // limits, cooldown and phase count.
  const account = activeAccount(shared);
  const settings = accountSettings(shared, account, todayStr(now));
  const trades = account ? tradesOf(allTrades, account.id) : allTrades;
  const personal = personalStopStatus({ trades: allTrades, settings: shared, date: todayStr(now) });
  // max loss per trade at a fixed % of the balance
  const balance = accountBalance({ account, trades: logged, positions: mt5 });
  const budget = riskBudget(balance, settings.riskPct ?? 2);
  const day = dayStats({ trades, settings, date: todayStr(now) });
  const all = summary({ trades: trades.filter(t => !t.fromMt5), settings });
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const cd = cooldownLeft({ now, settings, trades });
  const open = allTrades.filter(t => t.status === 'open').length;

  let banner;
  if (personal.hit && account?.type === 'real') banner = { kind: 'stop', tag: 'PERSONAL STOP', title: `Down ${money(-personal.pnl)} today across your real accounts.`, body: 'Every real account is locked until tomorrow. Close MT5 and step away.' };
  else if (day.stop) banner = { kind: 'stop', tag: 'STOP', title: day.stopReason, body: 'You are done for today. Log your mindset, close MT5, and go do something away from the screen.' };
  else if (nowMin >= toMin(settings.flatBy) && open) banner = { kind: 'stop', tag: 'CLOSE NOW', title: `It's past ${fmtTime(settings.flatBy)} and a trade is open.`, body: 'Close it in MT5, log it, and log out.' };
  else if (nowMin < toMin(settings.windowStart)) banner = { kind: 'warn', tag: 'OUTSIDE WINDOW', title: `Window opens at ${fmtTime(settings.windowStart)}.`, body: 'Alerts now are watch-only. A trade taken now is logged as a broken rule.' };
  else if (nowMin > toMin(settings.lastEntry)) banner = { kind: 'warn', tag: 'CLOSED', title: 'No new trades tonight.', body: open ? `Manage what's open and be flat by ${fmtTime(settings.flatBy)}.` : 'Log your mindset and log out. A trade now is logged as outside window.' };
  else if (cd > 0) banner = { kind: 'warn', tag: 'COOLDOWN', title: `${fmtCountdown(cd)} until your next entry.`, body: 'Step away from the chart. Let the last trade be finished.' };
  else banner = { kind: 'ok', tag: 'OK TO TRADE', title: `Window open until ${fmtTime(settings.lastEntry)}.`, body: 'Wait for the candle close at the line. No setup, no trade.' };

  const lossUsed = Math.max(0, -day.pnl);
  const fmt = v => money(v, true);

  return (
    <Screen eyebrow={now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + fmtTime(timeStr(now))}
      title="Today" right={<button className="icon-btn" aria-label="Settings" onClick={() => go('settings')}><IconGear size={20} /></button>}>

      <AccountSelect settings={shared} value={account?.id || ''} onChange={setActiveAccount} onManage={() => go('settings')} />

      <motion.div key={banner.tag} className={`banner ${banner.kind}`} initial={{ opacity: 0, scale: 0.97 }}
        animate={banner.kind === 'stop' ? { opacity: 1, scale: [1, 1.015, 1] } : { opacity: 1, scale: 1 }}
        transition={banner.kind === 'stop' ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.25 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em',
          color: banner.kind === 'stop' ? 'var(--loss)' : banner.kind === 'warn' ? 'var(--warn)' : 'var(--accent)' }}>{banner.tag}</div>
        <div style={{ fontSize: 20, fontWeight: 600, margin: '6px 0 4px', letterSpacing: '-0.01em', fontFamily: 'var(--head)' }}>{banner.title}</div>
        <div className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>{banner.body}</div>
      </motion.div>

      <div className="grid3">
        <div className="card stat">
          <span className="k">P/L today</span>
          <CountUp value={day.pnl} format={fmt} className={`v num ${day.pnl > 0 ? 'profit' : day.pnl < 0 ? 'loss' : ''}`} />
          <span className="k">target {money(settings.dailyProfitTarget)}</span>
        </div>
        <div className="card stat">
          <span className="k">Trades</span>
          <span className="v num">{day.count}<span className="muted" style={{ fontSize: 14 }}> / {settings.maxTradesPerDay}</span></span>
          <span className="k">max per day</span>
        </div>
        <div className="card stat">
          <span className="k">Clean</span>
          <span className="v num">{day.clean}<span className="muted" style={{ fontSize: 14 }}> / {day.closed.length}</span></span>
          <span className="k">rules kept</span>
        </div>
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ fontSize: 13 }}><span className="muted">Daily loss limit</span><span className="num">{money(lossUsed)} / {money(settings.dailyLossLimit)}</span></div>
        <Bar pct={(lossUsed / settings.dailyLossLimit) * 100} color="var(--loss)" />
        {budget != null && (
          <div className="row" style={{ fontSize: 13, marginTop: 4 }}>
            <span className="muted">Risk per trade ({settings.riskPct ?? 2}% of {money(balance)})</span>
            <span className="num" style={{ fontWeight: 600 }}>{money(budget)}</span>
          </div>
        )}
        {budget != null && settings.maxLossPerTrade > budget && (
          <div style={{ fontSize: 12, color: 'var(--warn)' }}>Your max loss per trade ({money(settings.maxLossPerTrade)}) is above {settings.riskPct ?? 2}% of the balance. Lower it in Settings → Accounts.</div>
        )}
        {day.list.some(t => t.fromMt5) && (
          <div className="muted" style={{ fontSize: 12 }}>Includes {day.list.filter(t => t.fromMt5).length} MT5 trade{day.list.filter(t => t.fromMt5).length === 1 ? '' : 's'} you didn't log.</div>
        )}
        <div className="row" style={{ fontSize: 13, marginTop: 4 }}><span className="muted">Profit target</span><span className="num">{money(Math.max(0, day.pnl))} / {money(settings.dailyProfitTarget)}</span></div>
        <Bar pct={(Math.max(0, day.pnl) / settings.dailyProfitTarget) * 100} />
        {personal.on && (<>
          <div className="row" style={{ fontSize: 13, marginTop: 4 }}><span className="muted">Personal stop (all real accounts)</span><span className="num">{money(Math.max(0, -personal.pnl))} / {money(personal.amount)}</span></div>
          <Bar pct={(Math.max(0, -personal.pnl) / personal.amount) * 100} color="var(--loss)" />
        </>)}
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <div className="row">
          <span style={{ fontSize: 13, color: 'var(--accent2)', fontWeight: 600 }}>Phase 1 · trades logged</span>
          <span className="muted" style={{ fontSize: 12 }}>{all.followedCount} followed every rule</span>
        </div>
        <div className="num" style={{ fontSize: 28, fontWeight: 600 }}>{all.phase}<span className="muted" style={{ fontSize: 16 }}> / {settings.phaseTrades}</span></div>
        <Bar pct={(all.phase / settings.phaseTrades) * 100} color="var(--accent2)" />
      </div>

      <div className="row">
        <span className="section-title">Today's trades</span>
        <button className="icon-btn" style={{ width: 'auto', padding: '0 8px', fontSize: 13, color: 'var(--accent)' }} onClick={() => go('history')}>All trades →</button>
      </div>
      {day.list.length === 0 && <div className="card empty">No trades yet today.</div>}
      {day.list.map((t, i) => (
        <motion.div key={t.id} className="card trade" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{fmtTime(t.time)} · {t.fromMt5 ? t.index : t.setup} · {t.side}</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
              {t.fromMt5 ? 'From MT5 · not journaled' : <>{t.emotionBefore}{t.emotionAfter ? ` → ${t.emotionAfter}` : ''} · {t.status === 'open' ? 'open' : t.mistake === 'None (clean trade)' ? 'clean' : t.mistake}</>}
            </div>
          </div>
          <span className={`num ${t.pnl > 0 ? 'profit' : t.pnl < 0 ? 'loss' : 'muted'}`} style={{ fontWeight: 600 }}>
            {t.status === 'open' ? 'Open' : money(t.pnl, true)}
          </span>
        </motion.div>
      ))}

      <button className="primary" onClick={() => go('mindset')}>Log my mindset and finish</button>
    </Screen>
  );
}
