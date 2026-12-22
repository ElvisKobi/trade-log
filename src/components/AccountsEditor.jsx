// Settings → Accounts and Personal daily stop.
// Each account has its own name, broker, MT5 login, type and limits.
// The rules for which changes wait until tomorrow live in lib/accounts.js.
import { useState } from 'react';
import { Field, Picker, NumberInput } from './ui.jsx';
import { newId } from '../data/store.jsx';
import { money, todayStr } from '../lib/rules.js';
import {
  ACCOUNT_TYPES, TYPE_LABEL, LIMIT_KEYS, accountSettings, setAccountLimit, activeAccount,
  openAccounts, unlinkedLogins, personalStopNow, setPersonalStop, DEFAULT_PERSONAL_STOP,
} from '../lib/accounts.js';

const TYPES = ACCOUNT_TYPES.map(t => TYPE_LABEL[t]);
const typeOf = label => ACCOUNT_TYPES.find(t => TYPE_LABEL[t] === label);

export function AccountsEditor({ settings, saveAccount, mt5, toast }) {
  const today = todayStr();
  const accounts = settings.accounts || [];
  const [openId, setOpenId] = useState(null);
  const [linkTo, setLinkTo] = useState({});

  function add() {
    const base = activeAccount(settings);
    const a = { id: newId(), name: `Account ${accounts.length + 1}`, broker: '', login: '', type: 'real', archived: false,
      limits: base ? accountSettings({}, base, today) : {}, pending: {} };
    // keep only the limit keys from the copied account
    a.limits = Object.fromEntries(LIMIT_KEYS.map(k => [k, a.limits[k]]));
    saveAccount(a);
    setOpenId(a.id);
  }
  function archive(a) {
    if (!a.archived && openAccounts(settings).length === 1) { toast('Keep at least one open account.'); return; }
    saveAccount({ ...a, archived: !a.archived });
  }
  const setLimit = (a, key, v) => {
    const next = setAccountLimit(a, key, v, today);
    saveAccount(next);
    if (next.pending?.[key]) toast(key === 'countMt5' ? 'MT5 trades stop counting tomorrow.' : 'A higher daily loss limit starts tomorrow.');
  };

  const logins = unlinkedLogins(mt5, accounts);

  return (
    <div className="stack" style={{ gap: 10 }}>
      {logins.map(({ login, count }) => (
        <div key={login} className="card stack" style={{ gap: 8, borderColor: 'var(--accent)' }}>
          <div style={{ fontSize: 13 }}><strong>MT5 login {login}</strong> sent {count} trade{count === 1 ? '' : 's'}. Which account is it?</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8 }}>
            <select className="input" aria-label={`Account for login ${login}`} value={linkTo[login] || ''} onChange={e => setLinkTo(p => ({ ...p, [login]: e.target.value }))}>
              <option value="">Pick an account</option>
              {openAccounts(settings).filter(a => !a.login).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <button className="ghost" style={{ width: 'auto', padding: '0 14px' }} disabled={!linkTo[login]}
              onClick={() => { const a = accounts.find(x => x.id === linkTo[login]); if (a) saveAccount({ ...a, login }); }}>Link</button>
          </div>
        </div>
      ))}

      {accounts.map(a => {
        const eff = accountSettings({}, a, today);
        const open = openId === a.id;
        return (
          <div key={a.id} className="card stack" style={{ gap: 10, opacity: a.archived ? 0.6 : 1 }}>
            <button className="row" style={{ background: 'none', border: 0, padding: 0, color: 'inherit', textAlign: 'left' }}
              aria-expanded={open} onClick={() => setOpenId(open ? null : a.id)}>
              <span><strong>{a.name}</strong> <span className="muted" style={{ fontSize: 12 }}>
                {TYPE_LABEL[a.type]}{a.broker ? ` · ${a.broker}` : ''}{a.login ? ` · MT5 ${a.login}` : ''}{a.archived ? ' · archived' : ''}</span></span>
              <span className="muted">{open ? '−' : '+'}</span>
            </button>
            {open && (<>
              <div className="grid2">
                <Field label="Name"><input className="input" value={a.name} onChange={e => saveAccount({ ...a, name: e.target.value })} /></Field>
                <Field label="Broker"><input className="input" value={a.broker} placeholder="e.g. Deriv" onChange={e => saveAccount({ ...a, broker: e.target.value })} /></Field>
              </div>
              <Field label="MT5 login (links imported trades)">
                <input className="input num" inputMode="numeric" value={a.login} placeholder="Optional" onChange={e => saveAccount({ ...a, login: e.target.value.trim() })} />
              </Field>
              <div>
                <span className="label">Count MT5 trades toward limits</span>
                <Picker options={['On', 'Off']} value={eff.countMt5 === false ? 'Off' : 'On'} onChange={v => setLimit(a, 'countMt5', v === 'On')} />
                <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                  {a.login ? 'MT5 trades you didn\'t log count toward this account\'s daily limit, trades per day, cooldown and the personal stop. Turning it on works now; turning it off starts tomorrow.' : 'Add the MT5 login above for this to work.'}
                </div>
                {a.pending?.countMt5 && a.pending.countMt5.from > today && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Turns off tomorrow.</div>}
              </div>
              <div>
                <span className="label">Type</span>
                <Picker options={TYPES} value={TYPE_LABEL[a.type]} onChange={v => saveAccount({ ...a, type: typeOf(v) })} />
                {a.type === 'backtest' && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Backtest: you enter the chart's date and time; window, day limits and cooldown are skipped.</div>}
              </div>
              <div className="grid2">
                <Field label="Starting balance ($)"><NumberInput value={eff.startBalance} onCommit={v => setLimit(a, 'startBalance', v)} /></Field>
                <Field label="Max loss per trade ($)"><NumberInput value={eff.maxLossPerTrade} onCommit={v => setLimit(a, 'maxLossPerTrade', v)} /></Field>
                <Field label="Risk per trade (% of balance)"><NumberInput value={eff.riskPct ?? 2} onCommit={v => setLimit(a, 'riskPct', v)} /></Field>
                <Field label="Daily loss limit ($)"><NumberInput value={eff.dailyLossLimit} onCommit={v => setLimit(a, 'dailyLossLimit', v)} /></Field>
                <Field label="Daily profit target ($)"><NumberInput value={eff.dailyProfitTarget} onCommit={v => setLimit(a, 'dailyProfitTarget', v)} /></Field>
                <Field label="Max trades per day"><NumberInput value={eff.maxTradesPerDay} onCommit={v => setLimit(a, 'maxTradesPerDay', v)} /></Field>
                <Field label="Cooldown (minutes)"><NumberInput value={eff.cooldownMin} onCommit={v => setLimit(a, 'cooldownMin', v)} /></Field>
              </div>
              {a.pending?.dailyLossLimit && a.pending.dailyLossLimit.from > today && (
                <div className="muted" style={{ fontSize: 12 }}>Daily loss limit changes to {money(a.pending.dailyLossLimit.value)} tomorrow.</div>
              )}
              <div className="grid3">
                <Field label="Window opens"><input className="input num" type="time" value={eff.windowStart} onChange={e => setLimit(a, 'windowStart', e.target.value)} /></Field>
                <Field label="Last entry"><input className="input num" type="time" value={eff.lastEntry} onChange={e => setLimit(a, 'lastEntry', e.target.value)} /></Field>
                <Field label="Flat by"><input className="input num" type="time" value={eff.flatBy} onChange={e => setLimit(a, 'flatBy', e.target.value)} /></Field>
              </div>
              <button className="ghost" onClick={() => archive(a)}>{a.archived ? 'Bring back this account' : 'Archive this account'}</button>
              <div className="muted" style={{ fontSize: 12 }}>Archiving hides it from the pickers. Its trades stay in History and Summary.</div>
            </>)}
          </div>
        );
      })}
      <button className="ghost" onClick={add}>+ Add an account</button>
    </div>
  );
}

export function PersonalStopEditor({ settings, updateSettings, toast }) {
  const today = todayStr();
  const ps = settings.personalStop || DEFAULT_PERSONAL_STOP;
  const now = personalStopNow(ps, today);
  const change = patch => {
    const next = setPersonalStop(ps, patch, today);
    updateSettings({ personalStop: next });
    if (next.pending) toast('Looser stop: it takes effect tomorrow.');
  };
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
        One daily loss limit across all your real accounts. When today's real losses reach it, Save locks on every real account until tomorrow.
        Turning it on or lowering it works now; turning it off or raising it starts tomorrow.
      </div>
      <Picker options={['Off', 'On']} value={now.on ? 'On' : 'Off'} onChange={v => change({ on: v === 'On' })} />
      {now.on && <Field label="Stop at a daily loss of ($)"><NumberInput value={now.amount} onCommit={v => change({ amount: v })} /></Field>}
      {ps.pending && ps.pending.from > today && (
        <div className="muted" style={{ fontSize: 12 }}>
          Tomorrow: {ps.pending.on ? `stop at ${money(ps.pending.amount)}` : 'off'}.
        </div>
      )}
    </div>
  );
}
