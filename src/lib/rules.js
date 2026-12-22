import { accountIdOf, accountForLogin, dayKey, countsMt5, positionsOf, tradesOf } from './accounts.js';

// The rule engine: every check and every number the screens show comes
// from here, so if a rule or a total looks wrong, this is the file to open.

// ---------- time helpers ----------
const pad = n => String(n).padStart(2, '0');
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const timeStr = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const toMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const fmtTime = hhmm => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
};
export const money = (n, sign = false) => {
  const v = Number(n) || 0;
  const s = `$${Math.abs(v).toFixed(2)}`;
  if (v < 0) return `-${s}`;
  return sign && v > 0 ? `+${s}` : s;
};

// ---------- reward : risk ----------
// R = how many times the risk the take-profit pays. Risk distance is
// |entry - stop|; a buy's stop is below entry, a sell's above.
export function rewardRisk({ entry, sl, tp, side }) {
  const e = Number(entry), s = Number(sl), t = Number(tp);
  if (entry === '' || sl === '' || isNaN(e) || isNaN(s) || e === s) return { dist: null, r: null, target: () => null, sideOk: true };
  const dist = Math.abs(e - s);
  const dir = side === 'Sell' ? -1 : 1;
  const sideOk = side === 'Sell' ? s > e : s < e;
  const r = tp === '' || isNaN(t) ? null : ((t - e) * dir) / dist;
  return { dist, r, sideOk, target: mult => +(e + dir * dist * mult).toFixed(5) };
}

// ---------- the entry gate ----------
// Returns each check and whether Save may unlock.
// `trades` = this account's trades only. `backtest` skips the checks that
// only make sense live (window, day limits, cooldown, one open trade).
// `personal` = personalStopStatus(): when hit, real accounts are locked.
export function entryChecks({ now, form, settings, trades, backtest = false, personal = null }) {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const inWindow = nowMin >= toMin(settings.windowStart) && nowMin <= toMin(settings.lastEntry);
  const slSet = form.sl !== '' && !isNaN(Number(form.sl));
  const risk = Number(form.riskAtSl);
  const riskSet = form.riskAtSl !== '' && risk > 0;
  const riskOk = riskSet && risk <= settings.maxLossPerTrade;
  const cd = cooldownLeft({ now, settings, trades });
  const cooldownOk = cd <= 0;
  const day = dayStats({ trades, settings, date: todayStr(now) });
  const dayOk = !day.stop;
  const hasOpen = trades.some(t => t.status === 'open');
  const rr = rewardRisk(form);
  const minR = settings.minR ?? 1.5;
  const tpOk = rr.r != null && rr.r >= minR;

  const checks = [
    // "soft": outside the window doesn't lock Save; the trade is saved
    // flagged "outside window" and counts as a broken rule.
    { key: 'window', label: inWindow ? `Inside ${fmtTime(settings.windowStart)}–${fmtTime(settings.lastEntry)}` : `Outside ${fmtTime(settings.windowStart)}–${fmtTime(settings.lastEntry)}: logged as a broken rule`, ok: inWindow, auto: true, soft: true },
    { key: 'day', label: dayOk ? 'Day limits not hit' : day.stopReason, ok: dayOk, auto: true },
    { key: 'cooldown', label: cooldownOk ? `${settings.cooldownMin}-min cooldown done` : `Cooldown: ${fmtCountdown(cd)} left`, ok: cooldownOk, auto: true },
    { key: 'single', label: hasOpen ? 'A trade is already open' : 'No other trade open', ok: !hasOpen, auto: true },
    { key: 'sl', label: 'Stop loss set', ok: slSet, auto: true },
    // Risk must be filled in (hard). Over the max is "soft": a wide-spread
    // broker can force a bigger stop, so Save stays open but the trade is
    // logged as a broken rule ("Risk over limit"), like outside-window trades.
    { key: 'riskSet', label: 'Risk at stop filled in', ok: riskSet, auto: true },
    { key: 'risk', label: !riskSet || riskOk ? `Risk at stop ≤ ${money(settings.maxLossPerTrade)}` : `Risk ${money(risk)} is over ${money(settings.maxLossPerTrade)}: logged as a broken rule`, ok: riskOk, auto: true, soft: riskSet },
    { key: 'tp', label: rr.r == null ? `Take profit set (at least ${minR}R)` : !rr.sideOk ? 'Stop is on the wrong side for this direction' : tpOk ? `Take profit set: ${rr.r.toFixed(1)}R` : `Take profit only ${rr.r.toFixed(1)}R (need ${minR}R)`, ok: tpOk && rr.sideOk, auto: true },
    // (The old manual 'Candle closed at the line' check was removed: each
    // setup's own checklist now covers what the candle must do.)
    { key: 'setup', label: 'Instrument, setup and emotion picked', ok: !!form.index && !!form.setup && !!form.emotionBefore, auto: true },
  ];
  if (personal && personal.on && !backtest) {
    const left = personal.amount + personal.pnl;
    checks.splice(1, 0, { key: 'personal', label: personal.hit ? `Personal daily stop hit (${money(personal.pnl)} today on real accounts). Locked until tomorrow.` : `Personal stop: ${money(left)} left today`, ok: !personal.hit, auto: true });
  }
  if (backtest) {
    const live = new Set(['window', 'day', 'cooldown', 'single']);
    for (let i = checks.length - 1; i >= 0; i--) if (live.has(checks[i].key)) checks.splice(i, 1);
  }
  const canSave = checks.every(c => c.ok || c.soft);
  return { checks, allOk: checks.every(c => c.ok), canSave, inWindow: backtest || inWindow, slSet, riskOk, cooldownOk: backtest || cooldownOk, rr };
}

// Seconds of cooldown left since the last closed trade.
export function cooldownLeft({ now, settings, trades }) {
  const last = trades.filter(t => t.closedAt).map(t => t.closedAt).sort().pop();
  if (!last) return 0;
  const end = new Date(last).getTime() + settings.cooldownMin * 60000;
  return Math.max(0, Math.round((end - now.getTime()) / 1000));
}
export const fmtCountdown = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;

// ---------- one day ----------
export function dayStats({ trades, settings, date }) {
  const list = trades.filter(t => t.date === date);
  const closed = list.filter(t => t.status === 'closed');
  const pnl = closed.reduce((a, t) => a + (Number(t.pnl) || 0), 0);
  const clean = closed.filter(t => t.allRules && t.mistake === 'None (clean trade)').length;
  let stopReason = null;
  if (pnl <= -settings.dailyLossLimit) stopReason = 'Loss limit hit. Log out.';
  else if (pnl >= settings.dailyProfitTarget) stopReason = 'Profit target hit. Lock the app.';
  else if (list.length >= settings.maxTradesPerDay) stopReason = 'Max trades reached for today.';
  return { list, closed, pnl, count: list.length, clean, stop: !!stopReason, stopReason };
}

// ---------- everything (Summary screen) ----------
export function summary({ trades, settings }) {
  const closed = trades.filter(t => t.status === 'closed');
  const wins = closed.filter(t => t.pnl > 0);
  const net = closed.reduce((a, t) => a + t.pnl, 0);
  const followed = closed.filter(t => t.allRules && t.mistake === 'None (clean trade)');

  // balance over time
  let bal = settings.startBalance;
  const equity = [{ name: 'Start', balance: bal }];
  closed.forEach((t, i) => { bal += t.pnl; equity.push({ name: `#${i + 1}`, balance: +bal.toFixed(2) }); });

  const group = (key, order) => {
    const m = new Map((order || []).map(k => [k, { name: k, trades: 0, wins: 0, pnl: 0, rSum: 0, rN: 0 }]));
    for (const t of closed) {
      const k = t[key] || '—';
      if (!m.has(k)) m.set(k, { name: k, trades: 0, wins: 0, pnl: 0, rSum: 0, rN: 0 });
      const g = m.get(k); g.trades++; g.pnl += t.pnl; if (t.pnl > 0) g.wins++;
      const r = rMultiple(t); if (r != null) { g.rSum += r; g.rN++; }
    }
    return [...m.values()].filter(g => g.trades > 0).map(g => ({ ...g, pnl: +g.pnl.toFixed(2), winRate: g.wins / g.trades, avgR: g.rN ? +(g.rSum / g.rN).toFixed(2) : null }));
  };

  const daily = new Map();
  for (const t of closed) daily.set(t.date, (daily.get(t.date) || 0) + t.pnl);

  // R multiples: overall average and how they spread out
  const rs = closed.map(rMultiple).filter(r => r != null);
  const buckets = [
    { name: '≤ -1R', test: r => r <= -1 }, { name: '-1 to 0', test: r => r > -1 && r < 0 },
    { name: '0 to 1', test: r => r >= 0 && r < 1 }, { name: '1 to 2', test: r => r >= 1 && r < 2 },
    { name: '2 to 3', test: r => r >= 2 && r < 3 }, { name: '3R +', test: r => r >= 3 },
  ];
  const rDist = buckets.map(b => ({ name: b.name, trades: rs.filter(b.test).length, positive: !b.name.startsWith('≤') && !b.name.startsWith('-') }));

  // Time of day (Central): trades, win rate, P/L and average R per entry hour
  const hours = new Map();
  for (const t of closed) {
    const h = chicagoHour(t.openedAt); if (h == null) continue;
    if (!hours.has(h)) hours.set(h, { hour: h, name: hourLabel(h), trades: 0, wins: 0, pnl: 0, rSum: 0, rN: 0 });
    const g = hours.get(h); g.trades++; g.pnl += t.pnl; if (t.pnl > 0) g.wins++;
    const r = rMultiple(t); if (r != null) { g.rSum += r; g.rN++; }
  }
  const byHour = [...hours.values()].sort((a, b) => a.hour - b.hour)
    .map(g => ({ ...g, pnl: +g.pnl.toFixed(2), winRate: g.wins / g.trades, avgR: g.rN ? +(g.rSum / g.rN).toFixed(2) : null }));

  // Cost of each mistake: P/L and R summed per tag (a trade can carry two:
  // the one you picked and the app's revenge flag)
  const cost = new Map();
  for (const t of closed) for (const tag of mistakeTags(t)) {
    if (!cost.has(tag)) cost.set(tag, { name: tag, trades: 0, pnl: 0, rSum: 0 });
    const g = cost.get(tag); g.trades++; g.pnl += t.pnl; const r = rMultiple(t); if (r != null) g.rSum += r;
  }
  const mistakeCost = [...cost.values()].map(g => ({ ...g, pnl: +g.pnl.toFixed(2), rSum: +g.rSum.toFixed(1) })).sort((a, b) => a.pnl - b.pnl);
  const flagged = closed.filter(t => Array.isArray(t.autoTags) && t.autoTags.includes('Revenge trade'));
  const revenge = {
    flagged: flagged.length,
    cleared: flagged.filter(t => t.revengeCleared).length,
    keptPnl: +flagged.filter(t => !t.revengeCleared).reduce((a, t) => a + t.pnl, 0).toFixed(2),
  };

  return {
    count: closed.length,
    open: trades.filter(t => t.status === 'open').length,
    net,
    balance: settings.startBalance + net,
    winRate: closed.length ? wins.length / closed.length : null,
    ruleRate: closed.length ? followed.length / closed.length : null,
    followedCount: followed.length,
    phase: Math.min(closed.length, settings.phaseTrades),
    equity,
    bySetup: group('setup', ['Bounce', 'Breakout (close)', 'Breakout (retest)', 'Fakeout reversal', 'Liquidity sweep', 'Break of structure', 'Breakout']),
    byInstrument: group('index'),
    byEmotion: group('emotionBefore'),
    byMistake: group('mistake'),
    byExit: group('exitType', ['Hit take profit', 'Hit stop loss', 'Closed it myself']),
    // Setup checklist fully ticked vs items skipped (trades logged before
    // checklists existed are left out)
    byChecklist: (() => {
      const g = { done: { name: 'Checklist complete', trades: 0, wins: 0, pnl: 0 }, skip: { name: 'Items skipped', trades: 0, wins: 0, pnl: 0 } };
      for (const t of closed) { if (t.setupChecklistDone == null) continue; const k = t.setupChecklistDone ? g.done : g.skip; k.trades++; k.pnl += t.pnl; if (t.pnl > 0) k.wins++; }
      return Object.values(g).filter(x => x.trades).map(x => ({ ...x, pnl: +x.pnl.toFixed(2), winRate: x.wins / x.trades }));
    })(),
    byWindow: (() => {
      const g = { in: { name: 'Inside window', trades: 0, wins: 0, pnl: 0 }, out: { name: 'Outside window', trades: 0, wins: 0, pnl: 0 } };
      for (const t of closed) { const k = t.inWindow === false ? g.out : g.in; k.trades++; k.pnl += t.pnl; if (t.pnl > 0) k.wins++; }
      return [g.in, g.out].filter(x => x.trades > 0).map(x => ({ ...x, pnl: +x.pnl.toFixed(2), winRate: x.wins / x.trades }));
    })(),
    followedVsBroken: [
      { name: 'Followed', value: followed.length },
      { name: 'Broke a rule', value: closed.length - followed.length },
    ],
    daily: [...daily.entries()].sort().map(([d, p]) => ({ name: d.slice(5), pnl: +p.toFixed(2) })),
    avgR: rs.length ? +(rs.reduce((a, r) => a + r, 0) / rs.length).toFixed(2) : null,
    totalR: +rs.reduce((a, r) => a + r, 0).toFixed(1),
    rCount: rs.length,
    rDist,
    byHour,
    mistakeCost,
    revenge,
    excursion: (() => {
      // Only trades whose MFE/MAE came in from MT5
      const rows = closed.map(t => ({ t, x: excursionR(t), r: rMultiple(t) })).filter(o => o.x && o.r != null);
      if (!rows.length) return null;
      const avg = a => (a.length ? +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(2) : null);
      const winners = rows.filter(o => o.r > 0), losers = rows.filter(o => o.r <= 0);
      return {
        count: rows.length,
        winMfe: avg(winners.map(o => o.x.mfe)),           // how far winners ran at best
        winResult: avg(winners.map(o => o.r)),            // where winners were closed
        winMae: avg(winners.map(o => o.x.mae)),           // how close winners came to the stop
        loserMfe: avg(losers.map(o => o.x.mfe)),          // how far losers went your way first
        ranPastTarget: winners.filter(o => o.x.mfe >= o.r + 1).length,
        winners: winners.length,
      };
    })(),
  };
}

// ---------- CSV export, same columns as the Journal Sheet ----------
export function tradesCsv(trades, settings) {
  const head = ['Date', 'Time', 'Index', 'Setup', 'Buy/Sell', 'P/L ($)', 'All rules followed?', 'Size', 'Entry',
    'Stop loss', 'Take profit', 'Exit', 'Risk at SL ($)', 'In window?', 'Cooldown done?', 'Candle close confirmed?',
    'SL set?', 'Risk within limit?', 'Emotion before entry', 'Emotion after exit', 'Mistake (if any)', 'Notes', 'Account', 'How closed', 'Setup checklist complete?'];
  const yn = b => (b ? 'Yes' : 'No');
  const esc = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = trades.map(t => [t.date, fmtTime(t.time), t.index, t.setup, t.side, t.status === 'closed' ? t.pnl : '',
    yn(t.allRules), t.size, t.entry, t.sl, t.tp, t.exit ?? '', t.riskAtSl, yn(t.inWindow), t.cooldownOk ? 'TRUE' : 'FALSE', t.candleClose ? 'TRUE' : 'FALSE',
    yn(t.slSet), yn(t.riskOk), t.emotionBefore, t.emotionAfter ?? '', t.mistake ?? '', t.notes ?? '', ((settings.accounts || []).find(a => a.id === accountIdOf(t))?.name || (t.demo ? 'Demo' : 'Real')), t.exitType ?? '', t.setupChecklistDone == null ? '' : yn(t.setupChecklistDone)]);
  return [head, ...rows].map(r => r.map(esc).join(',')).join('\n');
}


// ---------- R multiple, time of day, mistakes (Dec 20 update) ----------

// R = how many "risks" a trade made or lost. 1R = entry to the ORIGINAL stop
// (the stop when you entered; moving it later never changes 1R, and a stop at
// break-even would make 1R zero). R = (entry to exit) / (entry to original stop).
// Falls back to P/L / risk when there's no exit price.
export function rMultiple(t) {
  if (!t || t.status !== 'closed') return null;
  const entry = Number(t.entry), exit = Number(t.exit), stop = Number(t.originalSl ?? t.sl);
  if (t.exit !== '' && t.exit != null && [entry, exit, stop].every(Number.isFinite) && entry !== stop) {
    const dir = t.side === 'Sell' ? -1 : 1;
    return +((dir * (exit - entry)) / Math.abs(entry - stop)).toFixed(2);
  }
  if (Number(t.riskAtSl) > 0 && Number.isFinite(Number(t.pnl))) return +(t.pnl / t.riskAtSl).toFixed(2);
  return null;
}

// Hour of day (0-23) in Central time. Times are saved in UTC (openedAt) and
// only converted for display, so daylight saving or a new broker's server
// clock never mixes up the stats.
const chicagoFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' });
export function chicagoHour(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;
  return Number(chicagoFmt.format(d)) % 24;
}
export const hourLabel = h => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`;

// Revenge trade: an entry within `minutes` of closing a losing trade.
// Pass one account's trades. The app sets this flag itself and never
// overwrites it.
export function revengeFlag(trades, now, minutes = 15) {
  const cutoff = now.getTime() - minutes * 60000;
  return trades.some(t => t.status === 'closed' && t.pnl < 0
    && t.closedAt && new Date(t.closedAt).getTime() >= cutoff && new Date(t.closedAt).getTime() <= now.getTime());
}

// All mistake tags that count for a trade: the one you picked, plus the
// app's revenge flag unless you cleared it.
export function mistakeTags(t) {
  const tags = [];
  if (t.mistake && t.mistake !== 'None (clean trade)') tags.push(t.mistake);
  const flagged = Array.isArray(t.autoTags) && t.autoTags.includes('Revenge trade');
  if (flagged && !t.revengeCleared && !tags.includes('Revenge trade')) tags.push('Revenge trade');
  return tags;
}

// ---------- MT5 matching and MFE / MAE ----------
// Instrument names match MT5 symbol names, ignoring capitals, spaces and
// punctuation ("Spredix 400 Index" = "SPREDIX400INDEX").
export const normSymbol = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The MT5 position that belongs to a journal trade: same instrument and
// direction, opened within `minutes` of when the trade was logged, and not
// already linked to another trade. Closest in time wins.
// With an account that has an MT5 login, only that login's positions count;
// otherwise the position's demo/real flag must match the trade.
export function matchMt5(trade, positions, trades = [], minutes = 10, account = null) {
  if (!trade || !positions?.length) return null;
  const used = new Set(trades.filter(t => t.mt5 && t.id !== trade.id).map(t => String(t.mt5.positionId)));
  const at = new Date(trade.openedAt).getTime();
  let best = null, bestGap = Infinity;
  for (const p of positions) {
    if (used.has(String(p.position_id))) continue;
    if (normSymbol(p.symbol) !== normSymbol(trade.index)) continue;
    if (p.side !== trade.side) continue;
    if (account && account.login) { if (String(p.account) !== String(account.login).trim()) continue; }
    else if (!!p.is_demo !== !!trade.demo) continue;
    const gap = Math.abs(new Date(p.open_time).getTime() - at);
    if (gap <= minutes * 60000 && gap < bestGap) { best = p; bestGap = gap; }
  }
  return best;
}

// How the MT5 close maps to the app's "How did it close?" choices
export const exitTypeFromMt5 = reason => (reason === 'tp' ? 'Hit take profit' : reason === 'sl' || reason === 'stopout' ? 'Hit stop loss' : 'Closed it myself');

// MFE / MAE in R, measured from the entry and the original stop.
// MFE = best move for you (positive), MAE = worst move against you (negative).
export function excursionR(t) {
  const m = t?.mt5; if (!m || m.mfePrice == null || m.maePrice == null) return null;
  const entry = Number(t.entry), stop = Number(t.originalSl ?? t.sl);
  if (![entry, stop].every(Number.isFinite) || entry === stop) return null;
  const dir = t.side === 'Sell' ? -1 : 1, risk = Math.abs(entry - stop);
  return { mfe: +((dir * (m.mfePrice - entry)) / risk).toFixed(2), mae: +((dir * (m.maePrice - entry)) / risk).toFixed(2) };
}

// R, MFE and MAE straight from an imported MT5 position (no journal entry
// needed). 1R = open price to the original (first) stop.
export function mt5Stats(p) {
  const entry = Number(p?.open_price), stop = Number(p?.original_sl), exit = Number(p?.close_price);
  if (![entry, stop].every(Number.isFinite) || !p.original_sl || entry === stop) return { r: null, mfe: null, mae: null };
  const dir = p.side === 'Sell' ? -1 : 1, risk = Math.abs(entry - stop);
  const at = v => (v == null || !Number.isFinite(Number(v)) ? null : +((dir * (Number(v) - entry)) / risk).toFixed(2));
  return { r: Number.isFinite(exit) ? at(exit) : null, mfe: at(p.mfe_price), mae: at(p.mae_price) };
}

// MFE / MAE as price distance from the entry (for trades with no stop to
// measure R against). Positive = in your favour, negative = against you.
export function excursionPts(side, entry, mfePrice, maePrice) {
  const e = Number(entry); if (!Number.isFinite(e)) return null;
  const dir = side === 'Sell' ? -1 : 1;
  const d = v => (v == null || !Number.isFinite(Number(v)) ? null : dir * (Number(v) - e));
  const mfe = d(mfePrice), mae = d(maePrice);
  return mfe == null && mae == null ? null : { mfe, mae };
}
export const fmtPts = v => (v == null ? '—' : `${v > 0 ? '+' : ''}${Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(2)} pts`);

// Totals for every imported MT5 trade, journaled or not
export function mt5Summary(positions) {
  const ps = positions || [];
  if (!ps.length) return null;
  const net = ps.reduce((a, p) => a + Number(p.net || 0), 0);
  const rs = ps.map(p => mt5Stats(p).r).filter(r => r != null);
  const by = key => {
    const m = new Map();
    for (const p of ps) { const k = p[key] || '—'; const g = m.get(k) || { name: k, trades: 0, net: 0 }; g.trades++; g.net += Number(p.net || 0); m.set(k, g); }
    return [...m.values()].map(g => ({ ...g, net: +g.net.toFixed(2) })).sort((a, b) => b.trades - a.trades);
  };
  return {
    count: ps.length, wins: ps.filter(p => Number(p.net) > 0).length, net: +net.toFixed(2),
    avgR: rs.length ? +(rs.reduce((a, r) => a + r, 0) / rs.length).toFixed(2) : null, rCount: rs.length,
    noStopAtEntry: ps.filter(p => !p.original_sl).length, noTarget: ps.filter(p => !p.tp).length,
    byReason: by('close_reason').map(g => ({ ...g, name: exitTypeFromMt5(g.name) })),
    bySymbol: by('symbol'),
  };
}

// ---------- suggestions ----------
// Unique values you've typed before for one field (e.g. 'index' or
// 'notes'), newest first. Used to suggest them as you type.
export function pastValues(trades, key, { exclude = [], limit = 30 } = {}) {
  const skip = new Set(exclude.map(v => String(v).trim().toLowerCase()));
  const seen = new Set(), out = [];
  for (const t of [...trades].sort((a, b) => (b.openedAt || '').localeCompare(a.openedAt || ''))) {
    const v = String(t[key] ?? '').trim();
    const k = v.toLowerCase();
    if (!v || seen.has(k) || skip.has(k)) continue;
    seen.add(k); out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

// Past values that contain what you've typed so far (case doesn't matter),
// best matches first: ones that start with it, then ones that contain it.
export function matching(options, typed, max = 3) {
  const q = typed.trim().toLowerCase();
  if (q.length < 2) return [];
  const hits = options.filter(o => o.toLowerCase() !== q && o.toLowerCase().includes(q));
  return [...hits.filter(o => o.toLowerCase().startsWith(q)), ...hits.filter(o => !o.toLowerCase().startsWith(q))].slice(0, max);
}

// ---------- MT5 trades that count toward limits ----------
// Supabase times can arrive as "2026-12-21 21:23:13+00"; make them ISO.
export const isoTime = t => (t ? String(t).replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00') : t);

// Your logged trades plus every MT5 position that isn't already one of them,
// shaped like a closed trade (fromMt5: true) under the account linked to its
// login. Today's limits, the cooldown, the revenge flag and the personal stop
// then count trades you never logged. A position is skipped when:
//   - a logged trade already took its numbers ("Use these numbers"), or
//   - it matches a logged trade that is still open (you'll close that one).
// Accounts with "Count MT5 trades" turned off are left out.
export function withMt5Trades(trades, positions, accounts, today = todayStr()) {
  const linked = new Set(trades.map(t => t.mt5?.positionId).filter(v => v != null).map(String));
  const extra = [];
  for (const p of positions || []) {
    const acct = accountForLogin(accounts, p.account);
    if (!acct || !countsMt5(acct, today) || linked.has(String(p.position_id)) || !p.close_time) continue;
    extra.push(p);
  }
  // positions that belong to a logged trade still marked open
  const openMatched = new Set();
  for (const t of trades.filter(x => x.status === 'open')) {
    const acct = (accounts || []).find(a => a.id === accountIdOf(t));
    const m = acct ? matchMt5(t, extra, trades, 10, acct) : null;
    if (m) openMatched.add(String(m.position_id));
  }
  const shaped = extra.filter(p => !openMatched.has(String(p.position_id))).map(p => {
    const closed = new Date(isoTime(p.close_time));
    const opened = new Date(isoTime(p.open_time));
    return {
      id: `mt5-${p.position_id}`, fromMt5: true, positionId: p.position_id,
      accountId: accountForLogin(accounts, p.account).id, status: 'closed',
      date: dayKey(opened), time: timeStr(opened), openedAt: opened.toISOString(), closedAt: closed.toISOString(),
      index: p.symbol, side: p.side, pnl: Number(p.net) || 0,
    };
  });
  return [...trades, ...shaped];
}

// ---------- MT5 view in Summary ----------
// Everything the MT5 charts need, from MT5 positions alone (no logging).
export function mt5Charts(positions) {
  const ps = [...(positions || [])].filter(p => p.close_time)
    .sort((a, b) => isoTime(a.close_time).localeCompare(isoTime(b.close_time)));
  if (!ps.length) return null;
  const net = p => Number(p.net) || 0;

  // running P/L, trade by trade, oldest first
  let run = 0;
  const equity = [{ name: 'Start', pnl: 0 }, ...ps.map((p, i) => { run += net(p); return { name: `#${i + 1}`, pnl: +run.toFixed(2) }; })];

  const groupBy = (keyOf, label = k => k) => {
    const m = new Map();
    for (const p of ps) {
      const k = keyOf(p);
      if (k == null) continue;
      const g = m.get(k) || { key: k, trades: 0, wins: 0, pnl: 0 };
      g.trades++; if (net(p) > 0) g.wins++; g.pnl += net(p);
      m.set(k, g);
    }
    return [...m.values()].map(g => ({ name: label(g.key), key: g.key, trades: g.trades, winRate: g.wins / g.trades, pnl: +g.pnl.toFixed(2) }));
  };
  const byHour = groupBy(p => chicagoHour(isoTime(p.open_time)), hourLabel).sort((a, b) => a.key - b.key);
  const bySymbol = groupBy(p => p.symbol || '—').sort((a, b) => b.pnl - a.pnl);
  const byReason = groupBy(p => exitTypeFromMt5(p.close_reason)).sort((a, b) => b.trades - a.trades);

  // MFE vs where the trade closed, both in R (trades with a first stop only)
  const excursion = ps.map(p => ({ p, s: mt5Stats(p) })).filter(x => x.s.mfe != null && x.s.r != null)
    .map(({ p, s }) => ({ mfe: s.mfe, r: s.r, mae: s.mae, symbol: p.symbol }));
  const winners = excursion.filter(x => x.r > 0);
  const leftOnTable = winners.length ? +(winners.reduce((a, x) => a + (x.mfe - x.r), 0) / winners.length).toFixed(2) : null;

  // MAE: how far trades went against you first (is the stop the right size?)
  const losers = excursion.filter(x => x.r <= 0);
  const mae = excursion.length ? {
    winners: winners.length,
    avgWinnerMae: winners.length ? +(winners.reduce((a, x) => a + x.mae, 0) / winners.length).toFixed(2) : null,
    winnersPastHalf: winners.filter(x => x.mae <= -0.5).length,
    losers: losers.length,
    losersWentYourWay: losers.filter(x => x.mfe >= 1).length,
  } : null;

  const busy = byHour.filter(h => h.trades >= 3);
  return {
    equity, byHour, bySymbol, byReason, excursion, leftOnTable, mae,
    bestHour: busy.length ? busy.reduce((a, b) => (b.pnl > a.pnl ? b : a)) : null,
    worstHour: busy.length ? busy.reduce((a, b) => (b.pnl < a.pnl ? b : a)) : null,
  };
}

// ---------- risk per trade from the balance ----------
// Balance = the account's starting balance + its results so far: MT5 trades
// when its login is linked (the real record), else the trades you logged.
export function accountBalance({ account, trades, positions }) {
  if (!account) return null;
  const start = Number(account.limits?.startBalance) || 0;
  const ps = positionsOf(positions, account);
  const net = ps.length ? ps.reduce((a, p) => a + (Number(p.net) || 0), 0)
    : tradesOf(trades, account.id).filter(t => t.status === 'closed' && !t.fromMt5).reduce((a, t) => a + (Number(t.pnl) || 0), 0);
  return +(start + net).toFixed(2);
}

// The most one trade should lose at `pct` % of the balance.
export const riskBudget = (balance, pct) => (balance > 0 && pct > 0 ? +((balance * pct) / 100).toFixed(2) : null);
