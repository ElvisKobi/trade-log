// Summary: all-time numbers and charts. Everything is computed in lib/rules.js → summary().
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, PieChart, Pie, Cell,
  BarChart, Bar as RBar, ReferenceLine, CartesianGrid,
} from 'recharts';
import { useState } from 'react';
import { Screen, CountUp, Picker } from '../components/ui.jsx';
import { IconGear } from '../components/icons.jsx';
import AccountSelect from '../components/AccountSelect.jsx';
import { activeAccount, findAccount, openAccounts, accountSettings, tradesOf, positionsOf, TYPE_LABEL } from '../lib/accounts.js';
import { useStore } from '../data/store.jsx';
import { summary, money, mt5Summary, todayStr } from '../lib/rules.js';
import { getTheme } from '../theme/themes.js';
import Mt5View from '../components/Mt5View.jsx';

const pct = v => (v == null ? '–' : `${Math.round(v * 100)}%`);

function ChartCard({ title, sub, children, h = 200, legend }) {
  return (
    <div className="card">
      <div style={{ fontWeight: 600, fontSize: 14 }}>{title}</div>
      {sub && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{sub}</div>}
      <div style={{ height: h, marginTop: 10 }}>{children}</div>
      {legend && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
          {legend.map(l => (
            <div key={l.name} className="row" style={{ fontSize: 12 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span className="dot" style={{ width: 8, height: 8, background: l.color }} />{l.name}</span>
              <span className="num muted">{l.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const tip = {
  contentStyle: { background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12, color: 'var(--text)' },
  labelStyle: { color: 'var(--muted)' }, itemStyle: { color: 'var(--text)' }, cursor: { fill: 'var(--accentSoft)' },
};

export default function Summary({ go }) {
  const { trades: allTrades, settings: shared, mt5 } = useStore();
  // One account at a time (starts on the account you trade), or All accounts.
  const [acct, setAcct] = useState(() => activeAccount(shared)?.id || 'all');
  const account = acct === 'all' ? null : findAccount(shared, acct);
  const included = acct === 'all' ? openAccounts(shared) : account ? [account] : [];
  // balance starts from the account's own start, or all accounts' together
  const settings = account ? accountSettings(shared, account, todayStr())
    : { ...shared, startBalance: included.reduce((a, x) => a + (Number(x.limits?.startBalance) || 0), 0) };
  const trades = acct === 'all' ? allTrades : tradesOf(allTrades, acct);
  const s = summary({ trades, settings });
  const filter = <AccountSelect settings={shared} value={acct} onChange={setAcct} withAll onManage={() => go('settings')} />;
  // All accounts: each account side by side
  const compare = acct === 'all' ? (shared.accounts || []).map(a => {
    const sum = summary({ trades: tradesOf(allTrades, a.id), settings: accountSettings(shared, a, todayStr()) });
    return { a, sum };
  }).filter(x => x.sum.count) : [];
  const pal = getTheme(settings.theme).chart;

  const gear = <button className="icon-btn" aria-label="Settings" onClick={() => go('settings')}><IconGear size={20} /></button>;

  // MT5 (what TradeSync imported) or Journal (what you logged). Starts on
  // MT5, since that's where most trades are.
  const [view, setView] = useState('MT5');
  const viewSwitch = <Picker options={['MT5', 'Journal']} value={view} onChange={setView} />;
  if (view === 'MT5') {
    const ps = acct === 'all' ? (mt5 || []) : positionsOf(mt5, account);
    return (
      <Screen eyebrow={`${account ? account.name : 'All accounts'} · ${ps.length} MT5 trade${ps.length === 1 ? '' : 's'}`} title="Summary" right={gear}>
        {filter}
        {viewSwitch}
        <Mt5View positions={ps} linked={acct === 'all' || !!account?.login} />
      </Screen>
    );
  }

  if (!s.count) {
    return (
      <Screen eyebrow="All time" title="Summary" right={gear}>
        {filter}
        {viewSwitch}
        <div className="card empty">Charts appear after your first closed trade.<br />Log an entry, close it, and come back.</div>
      </Screen>
    );
  }

  return (
    <Screen eyebrow={`${account ? account.name : 'All accounts'} · ${s.count} closed trade${s.count === 1 ? "" : "s"}`} title="Summary" right={gear}>
      {filter}
      {viewSwitch}
      {compare.length > 1 && (
        <div className="card stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Accounts side by side</div>
          <div className="row muted" style={{ fontSize: 12 }}><span>Account</span><span>Trades · win · avg R · P/L</span></div>
          {compare.map(({ a, sum }) => (
            <div key={a.id} className="row" style={{ fontSize: 13 }}>
              <span>{a.name}{a.type !== 'real' ? ` (${TYPE_LABEL[a.type]})` : ''}</span>
              <span className="num">{sum.count} · {pct(sum.winRate)} · {sum.avgR != null ? `${sum.avgR > 0 ? '+' : ''}${sum.avgR}R` : '–'} · <span className={sum.net >= 0 ? 'profit' : 'loss'}>{money(sum.net, true)}</span></span>
            </div>
          ))}
        </div>
      )}
      <button className="ghost" onClick={() => go('history')}>Review each trade in History →</button>
      <div className="grid2">
        <div className="card stat">
          <span className="k">Balance</span>
          <CountUp value={s.balance} format={v => money(v)} className="v num" />
          <span className="k">start {money(settings.startBalance)}</span>
        </div>
        <div className="card stat">
          <span className="k">Net P/L</span>
          <CountUp value={s.net} format={v => money(v, true)} className={`v num ${s.net >= 0 ? 'profit' : 'loss'}`} />
          <span className="k">{s.open} open now</span>
        </div>
        <div className="card stat">
          <span className="k">Win rate</span>
          <CountUp value={(s.winRate || 0) * 100} format={v => `${Math.round(v)}%`} className="v num" />
          <span className="k">before rules: 25%</span>
        </div>
        <div className="card stat">
          <span className="k">Rules followed</span>
          <CountUp value={(s.ruleRate || 0) * 100} format={v => `${Math.round(v)}%`} className="v num" />
          <span className="k">{s.phase} / {settings.phaseTrades} phase trades</span>
        </div>
      </div>

      <ChartCard title="Balance" sub="After each closed trade">
        <ResponsiveContainer>
          <AreaChart data={s.equity} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={pal[0]} stopOpacity={0.35} />
                <stop offset="100%" stopColor={pal[0]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={v => `$${v}`} domain={['auto', 'auto']} />
            <Tooltip {...tip} formatter={v => money(v)} />
            <ReferenceLine y={settings.startBalance} stroke="var(--muted)" strokeDasharray="4 4" />
            <Area type="monotone" dataKey="balance" stroke={pal[0]} strokeWidth={2.2} fill="url(#eq)" animationDuration={900} />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="grid2">
        <ChartCard title="Setups" sub="Trades by setup" h={130} legend={s.bySetup.map((d, i) => ({ name: d.name, value: d.trades, color: pal[i] }))}>
          <ResponsiveContainer>
            <PieChart>
              <Pie data={s.bySetup} dataKey="trades" nameKey="name" innerRadius="58%" outerRadius="90%" paddingAngle={3} stroke="none" animationDuration={800}>
                {s.bySetup.map((d, i) => <Cell key={d.name} fill={pal[i]} />)}
              </Pie>
              <Tooltip {...tip} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Rules" sub="Followed vs broken" h={130} legend={[{ name: 'Followed', value: s.followedVsBroken[0].value, color: pal[0] }, { name: 'Broke a rule', value: s.followedVsBroken[1].value, color: 'var(--loss)' }]}>
          <ResponsiveContainer>
            <PieChart>
              <Pie data={s.followedVsBroken} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="90%" startAngle={90} endAngle={-270} stroke="none" animationDuration={800}>
                <Cell fill={pal[0]} /><Cell fill="var(--loss)" />
              </Pie>
              <Tooltip {...tip} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {s.byChecklist.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Setup checklist</div>
          <div className="muted" style={{ fontSize: 12 }}>Do trades with every item ticked do better?</div>
          {s.byChecklist.map(g => (
            <div key={g.name} className="row" style={{ fontSize: 13 }}>
              <span>{g.name}</span>
              <span className="muted num">{g.trades} trade{g.trades === 1 ? '' : 's'} · {pct(g.winRate)} win</span>
              <span className={`num ${g.pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600 }}>{money(g.pnl, true)}</span>
            </div>
          ))}
        </div>
      )}

      {s.rCount > 0 && (
        <ChartCard title="R multiples" sub={`Average ${s.avgR > 0 ? '+' : ''}${s.avgR}R per trade · total ${s.totalR > 0 ? '+' : ''}${s.totalR}R over ${s.rCount} trades. 1R = what you risked at the original stop.`} h={150}>
          <ResponsiveContainer>
            <BarChart data={s.rDist} margin={{ top: 6, right: 6, left: -26, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <Tooltip {...tip} formatter={v => [`${v} trades`, 'Trades']} />
              <RBar dataKey="trades" radius={4} maxBarSize={34} animationDuration={800}>
                {s.rDist.map(d => <Cell key={d.name} fill={d.positive ? 'var(--profit)' : 'var(--loss)'} />)}
              </RBar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      {(() => {
        // Every trade TradeSync imported from MT5, journaled or not, for the account picked above
        const ps = acct === 'all' ? (mt5 || []) : positionsOf(mt5, account);
        const m = mt5Summary(ps);
        if (!m) return null;
        return (
          <div className="card stack" style={{ gap: 8 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>All MT5 trades (imported)</div>
            <div className="muted" style={{ fontSize: 12 }}>Everything MT5 recorded, including trades not in your journal.</div>
            <div className="row" style={{ fontSize: 13 }}><span>{m.count} trades · {pct(m.wins / m.count)} win{m.avgR != null ? ` · ${m.avgR > 0 ? '+' : ''}${m.avgR}R avg (${m.rCount})` : ''}</span><span className={`num ${m.net >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600 }}>{money(m.net, true)}</span></div>
            {m.byReason.map(g => (
              <div key={g.name} className="row" style={{ fontSize: 12 }}><span className="muted">{g.name}</span><span className="num">{g.trades} · {money(g.net, true)}</span></div>
            ))}
            <div className="muted" style={{ fontSize: 12, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
              {m.bySymbol.length} instrument{m.bySymbol.length === 1 ? '' : 's'} traded · {m.noTarget} of {m.count} had no take profit · {m.noStopAtEntry} with no recorded first stop
            </div>
          </div>
        );
      })()}

      {s.excursion && (
        <div className="card stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>How far trades moved (MFE / MAE)</div>
          <div className="muted" style={{ fontSize: 12 }}>From MT5, {s.excursion.count} trade{s.excursion.count === 1 ? '' : 's'}. MFE = best price for you while open, MAE = worst against you, in R.</div>
          {s.excursion.winners > 0 && <>
            <div className="row" style={{ fontSize: 13 }}><span>Winners ran at best</span><span className="num profit">{s.excursion.winMfe > 0 ? '+' : ''}{s.excursion.winMfe}R</span></div>
            <div className="row" style={{ fontSize: 13 }}><span>…and were closed at</span><span className="num">{s.excursion.winResult > 0 ? '+' : ''}{s.excursion.winResult}R</span></div>
            <div className="row" style={{ fontSize: 13 }}><span>Winners dipped to (closest to stop)</span><span className="num loss">{s.excursion.winMae}R</span></div>
            <div className="muted" style={{ fontSize: 12 }}>
              {s.excursion.ranPastTarget} of {s.excursion.winners} winners ran at least 1R past where you closed: money left on the table.
              {s.excursion.winMae > -0.5 ? ' Winners rarely came near the stop: it may be wider than it needs to be.' : ''}
            </div>
          </>}
          {s.excursion.loserMfe != null && (
            <div className="row" style={{ fontSize: 13 }}><span>Losers went your way first, by</span><span className="num">{s.excursion.loserMfe > 0 ? '+' : ''}{s.excursion.loserMfe}R</span></div>
          )}
        </div>
      )}

      {s.byHour.length > 0 && (
        <ChartCard title="Time of day (Central)" sub="P/L by the hour you entered. Tap a bar for trades and win rate." h={160}>
          <ResponsiveContainer>
            <BarChart data={s.byHour} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={v => `$${v}`} />
              <Tooltip {...tip} formatter={(v, _n, p) => [`${money(v, true)} · ${p.payload.trades} trades · ${pct(p.payload.winRate)} win${p.payload.avgR != null ? ` · ${p.payload.avgR}R avg` : ''}`, p.payload.name]} />
              <ReferenceLine y={0} stroke="var(--muted)" />
              <RBar dataKey="pnl" radius={4} maxBarSize={28} animationDuration={800}>
                {s.byHour.map(d => <Cell key={d.name} fill={d.pnl >= 0 ? 'var(--profit)' : 'var(--loss)'} />)}
              </RBar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      {s.byExit.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>How trades ended</div>
          <div className="muted" style={{ fontSize: 12 }}>Many "Closed it myself" winners = cutting winners early.</div>
          {s.byExit.map(g => (
            <div key={g.name} className="row" style={{ fontSize: 13 }}>
              <span>{g.name === '—' ? 'Not recorded' : g.name}</span>
              <span className="muted num">{g.trades} trade{g.trades === 1 ? '' : 's'} · {pct(g.winRate)} win</span>
              <span className={`num ${g.pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600 }}>{money(g.pnl, true)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="card stack" style={{ gap: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>By setup</div>
        {s.bySetup.map((g, i) => (
          <div key={g.name} className="row" style={{ fontSize: 13 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span className="dot" style={{ width: 10, height: 10, background: pal[i] }} />{g.name}</span>
            <span className="muted num">{g.trades} trade{g.trades === 1 ? '' : 's'} · {pct(g.winRate)} win{g.avgR != null ? ` · ${g.avgR > 0 ? '+' : ''}${g.avgR}R avg` : ''}</span>
            <span className={`num ${g.pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600 }}>{money(g.pnl, true)}</span>
          </div>
        ))}
      </div>

      {s.byWindow.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Inside vs outside your window</div>
          {s.byWindow.map(g => (
            <div key={g.name} className="row" style={{ fontSize: 13 }}>
              <span>{g.name}</span>
              <span className="muted num" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>{g.trades} · {pct(g.winRate)}</span>
              <span className={`num ${g.pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600, minWidth: 70, textAlign: 'right' }}>{money(g.pnl, true)}</span>
            </div>
          ))}
        </div>
      )}

      {s.byInstrument.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>By instrument</div>
          {s.byInstrument.sort((a, b) => b.trades - a.trades).map(g => (
            <div key={g.name} className="row" style={{ fontSize: 13 }}>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</span>
              <span className="muted num" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>{g.trades} · {pct(g.winRate)}</span>
              <span className={`num ${g.pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600, minWidth: 70, textAlign: 'right' }}>{money(g.pnl, true)}</span>
            </div>
          ))}
        </div>
      )}

      <ChartCard title="P/L by emotion before entry" sub="Which feelings cost you money" h={Math.max(140, s.byEmotion.length * 34)}>
        <ResponsiveContainer>
          <BarChart data={s.byEmotion} layout="vertical" margin={{ top: 0, right: 10, left: 10, bottom: 0 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="name" width={110} tickLine={false} axisLine={false} />
            <Tooltip {...tip} formatter={v => money(v, true)} />
            <ReferenceLine x={0} stroke="var(--border)" />
            <RBar dataKey="pnl" radius={4} maxBarSize={22} animationDuration={800}>
              {s.byEmotion.map(d => <Cell key={d.name} fill={d.pnl >= 0 ? 'var(--profit)' : 'var(--loss)'} />)}
            </RBar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Daily P/L" sub="Each trading day">
        <ResponsiveContainer>
          <BarChart data={s.daily} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} />
            <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={v => `$${v}`} />
            <Tooltip {...tip} formatter={v => money(v, true)} />
            <ReferenceLine y={0} stroke="var(--muted)" />
            <RBar dataKey="pnl" radius={4} maxBarSize={28} animationDuration={800}>
              {s.daily.map(d => <Cell key={d.name} fill={d.pnl >= 0 ? 'var(--profit)' : 'var(--loss)'} />)}
            </RBar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="card stack" style={{ gap: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>What each mistake cost</div>
        <div className="muted" style={{ fontSize: 12 }}>P/L and R of every trade carrying that mistake. Includes the app's revenge flag unless you cleared it.</div>
        {s.mistakeCost.length === 0 && <div className="muted" style={{ fontSize: 13 }}>No mistakes logged yet.</div>}
        {s.mistakeCost.map(g => (
          <div key={g.name} className="row" style={{ fontSize: 13 }}>
            <span>{g.name}</span>
            <span className="muted num" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>{g.trades}× · {g.rSum > 0 ? '+' : ''}{g.rSum}R</span>
            <span className={`num ${g.pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontWeight: 600, minWidth: 70, textAlign: 'right' }}>{money(g.pnl, true)}</span>
          </div>
        ))}
        {s.revenge.flagged > 0 && (
          <div className="muted" style={{ fontSize: 12, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            Revenge check: the app flagged <strong>{s.revenge.flagged}</strong>, you cleared <strong>{s.revenge.cleared}</strong>. The flagged ones you kept made <span className={s.revenge.keptPnl >= 0 ? 'profit' : 'loss'}>{money(s.revenge.keptPnl, true)}</span>.
          </div>
        )}
      </div>
    </Screen>
  );
}
