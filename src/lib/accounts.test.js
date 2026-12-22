// Tests for lib/accounts.js and the account-aware rules in lib/rules.js.
// Run with: npm test
import { describe, it, expect } from 'vitest';
import {
  startingAccounts, accountIdOf, tradesOf, accountSettings, setAccountLimit,
  personalStopNow, setPersonalStop, personalStopStatus, unlinkedLogins, positionsOf, FIRST_REAL, FIRST_DEMO,
} from './accounts.js';
import { entryChecks, matchMt5, revengeFlag } from './rules.js';

const base = { startBalance: 160, maxLossPerTrade: 10, dailyLossLimit: 30, dailyProfitTarget: 50, maxTradesPerDay: 5,
  windowStart: '00:00', lastEntry: '23:59', flatBy: '23:59', cooldownMin: 15, minR: 1.5, phaseTrades: 30 };

describe('moving old trades into accounts', () => {
  const trades = [{ id: 'a' }, { id: 'b', demo: true }];
  it('makes a real account, and a demo one only when there are demo trades', () => {
    const r = startingAccounts(base, trades);
    expect(r.accounts.map(a => [a.id, a.type])).toEqual([[FIRST_REAL, 'real'], [FIRST_DEMO, 'demo']]);
    expect(r.accounts[0].limits.dailyLossLimit).toBe(30);
    expect(startingAccounts(base, [{ id: 'a' }]).accounts).toHaveLength(1);
  });
  it('does nothing once accounts exist', () => {
    expect(startingAccounts({ ...base, accounts: [{ id: 'x' }] }, trades)).toBeNull();
  });
  it('old real trades go to the real account, old demo trades to the demo account', () => {
    expect(accountIdOf({})).toBe(FIRST_REAL);
    expect(accountIdOf({ demo: true })).toBe(FIRST_DEMO);
    expect(accountIdOf({ demo: true, accountId: 'x' })).toBe('x');
    expect(tradesOf(trades, FIRST_DEMO).map(t => t.id)).toEqual(['b']);
  });
});

describe('daily loss limit: stricter now, looser tomorrow', () => {
  const acct = { id: 'a', limits: { ...base }, pending: {} };
  it('a lower limit applies today', () => {
    const a = setAccountLimit(acct, 'dailyLossLimit', 20, '2026-12-21');
    expect(accountSettings({}, a, '2026-12-21').dailyLossLimit).toBe(20);
  });
  it('a higher limit waits until tomorrow', () => {
    const a = setAccountLimit(acct, 'dailyLossLimit', 60, '2026-12-21');
    expect(accountSettings({}, a, '2026-12-21').dailyLossLimit).toBe(30);
    expect(accountSettings({}, a, '2026-12-22').dailyLossLimit).toBe(60);
  });
  it('other limits change at once', () => {
    const a = setAccountLimit(acct, 'maxTradesPerDay', 8, '2026-12-21');
    expect(accountSettings({}, a, '2026-12-21').maxTradesPerDay).toBe(8);
  });
  it('the month boundary works', () => {
    const a = setAccountLimit(acct, 'dailyLossLimit', 60, '2026-12-31');
    expect(a.pending.dailyLossLimit.from).toBe('2027-01-01');
  });
});

describe('personal daily stop', () => {
  const on = { on: true, amount: 20, pending: null };
  it('turning it on applies now', () => {
    expect(personalStopNow(setPersonalStop(null, { on: true, amount: 20 }, '2026-12-21'), '2026-12-21')).toEqual({ on: true, amount: 20 });
  });
  it('turning it off waits until tomorrow', () => {
    const ps = setPersonalStop(on, { on: false }, '2026-12-21');
    expect(personalStopNow(ps, '2026-12-21').on).toBe(true);
    expect(personalStopNow(ps, '2026-12-22').on).toBe(false);
  });
  it('raising it waits, lowering it applies now', () => {
    expect(personalStopNow(setPersonalStop(on, { amount: 50 }, '2026-12-21'), '2026-12-21').amount).toBe(20);
    expect(personalStopNow(setPersonalStop(on, { amount: 10 }, '2026-12-21'), '2026-12-21').amount).toBe(10);
  });
  it('adds up real accounts only, and locks at the amount', () => {
    const settings = { personalStop: on, accounts: [{ id: 'r1', type: 'real' }, { id: 'r2', type: 'real' }, { id: 'd', type: 'demo' }] };
    const day = '2026-12-21';
    const trades = [
      { accountId: 'r1', status: 'closed', date: day, pnl: -12 },
      { accountId: 'r2', status: 'closed', date: day, pnl: -9 },
      { accountId: 'd', status: 'closed', date: day, pnl: -100 },
      { accountId: 'r1', status: 'closed', date: '2026-12-20', pnl: -50 },
    ];
    const st = personalStopStatus({ trades, settings, date: day });
    expect(st.pnl).toBe(-21);
    expect(st.hit).toBe(true);
  });
});

describe('entry checks with accounts', () => {
  const form = { index: 'Spredix 400 Index', setup: 'Bounce', emotionBefore: 'Calm', side: 'Buy', entry: '100', sl: '90', tp: '120', riskAtSl: '5' };
  const now = new Date('2026-12-21T19:00:00');
  it('the personal stop locks Save', () => {
    const g = entryChecks({ now, form, settings: base, trades: [], personal: { on: true, amount: 20, pnl: -25, hit: true } });
    expect(g.canSave).toBe(false);
    expect(g.checks.find(c => c.key === 'personal').ok).toBe(false);
  });
  it('a backtest skips the window, day limits, cooldown and open-trade checks', () => {
    const busy = [{ status: 'open', date: '2026-12-21' }];
    const live = entryChecks({ now, form, settings: base, trades: busy });
    const bt = entryChecks({ now, form, settings: base, trades: busy, backtest: true, personal: { on: true, amount: 20, pnl: -25, hit: true } });
    expect(live.canSave).toBe(false);
    expect(bt.canSave).toBe(true);
    expect(bt.checks.map(c => c.key)).not.toContain('single');
  });
  it('revenge flag looks only at the trades it is given', () => {
    const t = [{ status: 'closed', pnl: -5, closedAt: '2026-12-21T18:55:00' }];
    expect(revengeFlag(t, now, 15)).toBe(true);
    expect(revengeFlag([], now, 15)).toBe(false);
  });
});

describe('MT5 positions and logins', () => {
  const positions = [
    { position_id: 1, account: 3767337, symbol: 'Spredix 400 Index', side: 'Buy', open_time: '2026-12-21T19:01:00' },
    { position_id: 2, account: 999, symbol: 'Spredix 400 Index', side: 'Buy', open_time: '2026-12-21T19:01:00' },
  ];
  it('lists logins no account is linked to', () => {
    expect(unlinkedLogins(positions, [{ login: '999' }])).toEqual([{ login: '3767337', count: 1 }]);
  });
  it('an account sees only its own login', () => {
    expect(positionsOf(positions, { login: '999' }).map(p => p.position_id)).toEqual([2]);
    expect(positionsOf(positions, { login: '' })).toEqual([]);
  });
  it('matching uses the account login', () => {
    const trade = { id: 't', index: 'Spredix 400 Index', side: 'Buy', openedAt: '2026-12-21T19:00:00' };
    expect(matchMt5(trade, positions, [], 10, { login: '999' }).position_id).toBe(2);
    expect(matchMt5(trade, positions, [], 10, { login: '3767337' }).position_id).toBe(1);
  });
});

describe('MT5 trades count toward limits', () => {
  const accounts = [{ id: 'sp', type: 'real', login: '3767337' }, { id: 'dr', type: 'real', login: '' }];
  const day = '2026-12-21';
  const pos = (id, net, open = '2026-12-21T19:00:00', close = '2026-12-21T19:20:00') =>
    ({ position_id: id, account: 3767337, symbol: 'Spredix 400 Index', side: 'Buy', open_time: open, close_time: close, net });
  it('adds MT5 positions you did not log, under the linked account', async () => {
    const { withMt5Trades } = await import('./rules.js');
    const all = withMt5Trades([], [pos(1, -12), pos(2, -9)], accounts);
    expect(all.map(t => [t.accountId, t.pnl, t.fromMt5])).toEqual([['sp', -12, true], ['sp', -9, true]]);
    expect(all[0].date).toBe(day);
  });
  it('never counts a position twice', async () => {
    const { withMt5Trades } = await import('./rules.js');
    const usedNumbers = { id: 'a', accountId: 'sp', status: 'closed', date: day, pnl: -12, mt5: { positionId: 1 } };
    const stillOpen = { id: 'b', accountId: 'sp', status: 'open', date: day, index: 'Spredix 400 Index', side: 'Buy', openedAt: '2026-12-21T19:02:00' };
    const all = withMt5Trades([usedNumbers, stillOpen], [pos(1, -12), pos(2, -9, '2026-12-21T19:01:00')], accounts);
    expect(all.filter(t => t.fromMt5)).toHaveLength(0);
  });
  it('skips logins with no linked account', async () => {
    const { withMt5Trades } = await import('./rules.js');
    expect(withMt5Trades([], [{ ...pos(3, -5), account: 111 }], accounts)).toHaveLength(0);
  });
  it('locks the personal stop on MT5 losses alone', async () => {
    const { withMt5Trades } = await import('./rules.js');
    const all = withMt5Trades([], [pos(1, -12), pos(2, -9)], accounts);
    const st = personalStopStatus({ trades: all, settings: { accounts, personalStop: { on: true, amount: 20 } }, date: day });
    expect(st.pnl).toBe(-21);
    expect(st.hit).toBe(true);
  });
  it('reads Supabase time format', async () => {
    const { isoTime } = await import('./rules.js');
    expect(new Date(isoTime('2026-12-21 21:23:13+00')).toISOString()).toBe('2026-12-21T21:23:13.000Z');
  });
});

describe('Count MT5 trades switch', () => {
  const base = { id: 'sp', type: 'real', login: '3767337', limits: {}, pending: {} };
  const p = { position_id: 1, account: 3767337, symbol: 'X', side: 'Buy', open_time: '2026-12-21T19:00:00', close_time: '2026-12-21T19:10:00', net: -10 };
  it('is on for accounts that never set it', async () => {
    const { countsMt5 } = await import('./accounts.js');
    expect(countsMt5(base, '2026-12-21')).toBe(true);
  });
  it('turning it off waits until tomorrow; turning it on is instant', async () => {
    const { countsMt5 } = await import('./accounts.js');
    const off = setAccountLimit(base, 'countMt5', false, '2026-12-21');
    expect(countsMt5(off, '2026-12-21')).toBe(true);
    expect(countsMt5(off, '2026-12-22')).toBe(false);
    const offNow = { ...base, limits: { countMt5: false } };
    expect(countsMt5(setAccountLimit(offNow, 'countMt5', true, '2026-12-21'), '2026-12-21')).toBe(true);
  });
  it('an account switched off adds no MT5 trades', async () => {
    const { withMt5Trades } = await import('./rules.js');
    const offNow = { ...base, limits: { countMt5: false } };
    expect(withMt5Trades([], [p], [offNow], '2026-12-21')).toHaveLength(0);
    expect(withMt5Trades([], [p], [base], '2026-12-21')).toHaveLength(1);
  });
});
