// Tests for the MT5 view numbers in lib/rules.js (mt5Charts). Run with: npm test
import { describe, it, expect } from 'vitest';
import { mt5Charts } from './rules.js';

const p = (id, net, open, extra = {}) => ({ position_id: id, symbol: 'Spredix 400 Index', side: 'Buy', open_time: open, close_time: open, net, close_reason: 'sl', ...extra });

describe('mt5Charts', () => {
  it('is null with no trades', () => { expect(mt5Charts([])).toBeNull(); });
  it('adds up running P/L oldest first', () => {
    const c = mt5Charts([p(2, -5, '2026-12-21T16:00:00Z'), p(1, 10, '2026-12-21T15:00:00Z')]);
    expect(c.equity.map(e => e.pnl)).toEqual([0, 10, 5]);
  });
  it('groups by Central hour and finds best and worst (3+ trades)', () => {
    const nine = '2026-12-21T15:10:00Z'; // 9 AM Central
    const noon = '2026-12-21T18:10:00Z'; // 12 PM Central
    const c = mt5Charts([p(1, 5, nine), p(2, 5, nine), p(3, -1, nine), p(4, -9, noon), p(5, -9, noon), p(6, -9, noon)]);
    expect(c.byHour.map(h => [h.name, h.trades, h.pnl])).toEqual([['9 AM', 3, 9], ['12 PM', 3, -27]]);
    expect(c.bestHour.name).toBe('9 AM');
    expect(c.worstHour.name).toBe('12 PM');
  });
  it('measures what winners left on the table', () => {
    // entry 100, stop 95 (1R = 5), closed 110 (+2R), best 115 (+3R) -> left 1R
    const c = mt5Charts([p(1, 20, '2026-12-21T15:00:00Z', { open_price: 100, original_sl: 95, close_price: 110, mfe_price: 115, mae_price: 99 })]);
    expect(c.excursion).toEqual([{ mfe: 3, r: 2, mae: -0.2, symbol: 'Spredix 400 Index' }]);
    expect(c.leftOnTable).toBe(1);
  });
});

describe('MAE and risk budget', () => {
  it('counts winners that dipped and losers that were up first', async () => {
    const { mt5Charts } = await import('./rules.js');
    const base = { open_price: 100, original_sl: 95, symbol: 'X', side: 'Buy', close_reason: 'manual' };
    const c = mt5Charts([
      { ...base, position_id: 1, net: 10, open_time: '2026-12-21T15:00:00Z', close_time: '2026-12-21T15:30:00Z', close_price: 110, mfe_price: 112, mae_price: 96 }, // win, MAE -0.8R
      { ...base, position_id: 2, net: -5, open_time: '2026-12-21T16:00:00Z', close_time: '2026-12-21T16:30:00Z', close_price: 95, mfe_price: 106, mae_price: 95 },  // loss, was +1.2R up
    ]);
    expect(c.mae).toEqual({ winners: 1, avgWinnerMae: -0.8, winnersPastHalf: 1, losers: 1, losersWentYourWay: 1 });
  });
  it('balance uses MT5 results when the login is linked, and risk is a % of it', async () => {
    const { accountBalance, riskBudget } = await import('./rules.js');
    const account = { id: 'sp', login: '1', limits: { startBalance: 500 } };
    const positions = [{ account: 1, net: 100 }, { account: 1, net: -40 }, { account: 2, net: 999 }];
    expect(accountBalance({ account, trades: [], positions })).toBe(560);
    expect(riskBudget(560, 2)).toBe(11.2);
    const noLogin = { id: 'sp', login: '', limits: { startBalance: 500 } };
    expect(accountBalance({ account: noLogin, trades: [{ accountId: 'sp', status: 'closed', pnl: -20 }], positions })).toBe(480);
  });
});
