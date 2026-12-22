// Accounts: each one is its own journal with its own limits.
// Plain functions, no React, so they are easy to test (accounts.test.js).
//
// Where things live in settings:
//   settings.accounts        [{ id, name, broker, login, type, archived, limits, pending }]
//   settings.activeAccountId the account Log Entry and Today start on
//   settings.personalStop    { on, amount, pending } one daily stop across all real accounts
//
// Rule for safety limits (daily loss limit, personal stop): making them
// stricter applies at once, making them looser applies tomorrow. So you
// can't loosen a limit on a bad day and keep trading.

export const ACCOUNT_TYPES = ['real', 'demo', 'backtest'];
export const TYPE_LABEL = { real: 'Real', demo: 'Demo', backtest: 'Backtest' };

// Settings that belong to each account. Everything else (setups,
// instruments, minimum R, theme) is shared by all accounts.
export const LIMIT_KEYS = ['startBalance', 'maxLossPerTrade', 'dailyLossLimit', 'dailyProfitTarget',
  'maxTradesPerDay', 'windowStart', 'lastEntry', 'flatBy', 'cooldownMin', 'countMt5', 'riskPct'];

// Does this account count MT5 trades you didn't log toward its limits?
// On unless turned off (accounts made before the switch have no value).
export const countsMt5 = (account, today) => accountSettings({}, account, today).countMt5 !== false;

// Trades saved before accounts existed have no accountId. They belong to
// one of these two starting accounts, by their old Real/Demo switch.
export const FIRST_REAL = 'acct-real';
export const FIRST_DEMO = 'acct-demo';

const pad = n => String(n).padStart(2, '0');
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nextDay = date => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + 1); return dayKey(d); };

const limitsFrom = settings => Object.fromEntries(LIMIT_KEYS.map(k => [k, settings[k]]));

// First start on this version: build the starting accounts from the old
// settings. Returns null when accounts already exist (nothing to do).
// Fixed ids, so the phone and another device make the same accounts.
export function startingAccounts(settings, trades) {
  if (Array.isArray(settings.accounts) && settings.accounts.length) return null;
  const limits = limitsFrom(settings);
  const accounts = [{ id: FIRST_REAL, name: trades.length ? 'Real account' : 'My account', broker: '', login: '', type: 'real', archived: false, limits, pending: {} }];
  if (trades.some(t => t.demo)) accounts.push({ id: FIRST_DEMO, name: 'Demo account', broker: '', login: '', type: 'demo', archived: false, limits, pending: {} });
  return { accounts, activeAccountId: FIRST_REAL };
}

export const accountIdOf = t => t.accountId || (t.demo ? FIRST_DEMO : FIRST_REAL);
export const tradesOf = (trades, accountId) => trades.filter(t => accountIdOf(t) === accountId);
export const findAccount = (settings, id) => (settings.accounts || []).find(a => a.id === id) || null;
export const openAccounts = settings => (settings.accounts || []).filter(a => !a.archived);
export const activeAccount = settings =>
  findAccount(settings, settings.activeAccountId) || openAccounts(settings)[0] || (settings.accounts || [])[0] || null;

// The settings the rule engine should use for one account: the shared
// settings with this account's limits on top, and any looser limit whose
// day has come.
export function accountSettings(settings, account, today) {
  if (!account) return settings;
  const out = { ...settings, ...(account.limits || {}) };
  for (const [k, p] of Object.entries(account.pending || {})) if (p && p.from <= today) out[k] = p.value;
  return out;
}

// Change one limit of an account. Returns the updated account.
// Looser changes wait until tomorrow: a higher daily loss limit, or turning
// off "count MT5 trades". Anything else applies now.
export function setAccountLimit(account, key, value, today) {
  const now = accountSettings({}, account, today)[key];
  const pending = { ...(account.pending || {}) };
  const limits = { ...(account.limits || {}) };
  // a pending change whose day has come becomes the real value first
  for (const [k, p] of Object.entries(pending)) if (p.from <= today) { limits[k] = p.value; delete pending[k]; }
  const looser = (key === 'dailyLossLimit' && Number(value) > Number(now))
    || (key === 'countMt5' && value === false && now !== false);
  if (looser) {
    pending[key] = { value, from: nextDay(today) };
  } else {
    limits[key] = value;
    delete pending[key];
  }
  return { ...account, limits, pending };
}

// ---------- personal daily stop ----------
export const DEFAULT_PERSONAL_STOP = { on: false, amount: 20, pending: null };

export function personalStopNow(ps, today) {
  const p = ps || DEFAULT_PERSONAL_STOP;
  if (p.pending && p.pending.from <= today) return { on: p.pending.on, amount: p.pending.amount };
  return { on: !!p.on, amount: Number(p.amount) || 0 };
}

// Turning it on or lowering the amount applies now; turning it off or
// raising the amount applies tomorrow.
export function setPersonalStop(ps, patch, today) {
  const cur = personalStopNow(ps, today);
  const next = { ...cur, ...patch };
  const looser = (cur.on && !next.on) || (cur.on && next.on && Number(next.amount) > cur.amount);
  if (looser) return { ...cur, pending: { ...next, from: nextDay(today) } };
  return { ...next, pending: null };
}

// Today's result across all real accounts, and whether the stop is hit.
export function personalStopStatus({ trades, settings, date }) {
  const { on, amount } = personalStopNow(settings.personalStop, date);
  const real = new Set((settings.accounts || []).filter(a => a.type === 'real').map(a => a.id));
  const pnl = trades.filter(t => t.status === 'closed' && t.date === date && real.has(accountIdOf(t)))
    .reduce((a, t) => a + (Number(t.pnl) || 0), 0);
  return { on, amount, pnl, hit: on && amount > 0 && pnl <= -amount };
}

// ---------- MT5 logins ----------
export const accountForLogin = (accounts, login) =>
  (accounts || []).find(a => a.login && String(a.login).trim() === String(login)) || null;

export const positionsOf = (positions, account) =>
  account && account.login ? (positions || []).filter(p => String(p.account) === String(account.login).trim()) : [];

// MT5 logins that TradeSync has sent but no account is linked to yet.
export function unlinkedLogins(positions, accounts) {
  const counts = new Map();
  for (const p of positions || []) {
    if (p.account == null || accountForLogin(accounts, p.account)) continue;
    const k = String(p.account);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts].map(([login, count]) => ({ login, count }));
}
