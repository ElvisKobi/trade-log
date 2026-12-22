// Summary → MT5 view: charts built only from trades TradeSync imported from
// MT5, so they work even when you don't log trades in the app.
// The numbers come from lib/rules.js → mt5Summary() and mt5Charts().
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar, Cell,
  ReferenceLine, CartesianGrid, ScatterChart, Scatter, ZAxis,
} from 'recharts';
import Info from './Info.jsx';
import { money, mt5Summary, mt5Charts } from '../lib/rules.js';

const pct = v => (v == null ? '–' : `${Math.round(v * 100)}%`);
const tip = {
  contentStyle: { background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12, color: 'var(--text)' },
  labelStyle: { color: 'var(--muted)' }, itemStyle: { color: 'var(--text)' }, cursor: { fill: 'var(--accentSoft)' },
};
const axis = { tick: { fill: 'var(--muted)', fontSize: 11 }, axisLine: false, tickLine: false };
const color = v => (v >= 0 ? 'var(--profit)' : 'var(--loss)');

function Card({ title, info, sub, h, children }) {
  return (
    <div className="card">
      <div style={{ fontWeight: 600, fontSize: 14 }}>{title}<Info label={`What is ${title}?`}>{info}</Info></div>
      {sub && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{sub}</div>}
      {h ? <div style={{ height: h, marginTop: 10 }}>{children}</div> : <div style={{ marginTop: 8 }}>{children}</div>}
    </div>
  );
}

function Stat({ k, v, cls = '', note, info }) {
  return (
    <div className="card stat">
      <span className="k">{k}<Info label={`What is ${k}?`}>{info}</Info></span>
      <span className={`v num ${cls}`}>{v}</span>
      {note && <span className="k">{note}</span>}
    </div>
  );
}

export default function Mt5View({ positions, linked }) {
  const m = mt5Summary(positions);
  const c = mt5Charts(positions);
  if (!m || !c) {
    return (
      <div className="card empty">
        {linked ? 'No MT5 trades for this account yet.' : 'Link this account to its MT5 login in Settings → Accounts to see its MT5 trades here.'}
      </div>
    );
  }
  const maxX = Math.max(1, ...c.excursion.map(x => x.mfe));

  return (
    <>
      <div className="grid2">
        <Stat k="Net P/L" v={money(m.net, true)} cls={m.net >= 0 ? 'profit' : 'loss'} note={`${m.count} trades`}
          info="Everything you made or lost on these MT5 trades, as MT5 recorded it." />
        <Stat k="Win rate" v={pct(m.wins / m.count)} note={`${m.wins} of ${m.count} in profit`}
          info="Share of trades that closed in profit. With a 2R target you need about 33% to break even; with 1R, about 50%." />
        <Stat k="Average R" v={m.avgR != null ? `${m.avgR > 0 ? '+' : ''}${m.avgR}R` : '–'} note={`${m.rCount} trades with a first stop`}
          info="Average result measured in what you risked. +0.5R = on average you made half your risk per trade. Only trades where TradeSync saw the first stop count." />
        <Stat k="Left on the table" v={c.leftOnTable != null ? `${c.leftOnTable}R` : '–'} note="per winning trade"
          info="On winning trades: how far price went for you at its best (MFE) minus where you closed. Big number = your targets are too close, or you close early." />
      </div>

      <Card title="Running P/L" h={190} sub="Added up trade by trade, oldest first"
        info="Your total profit or loss after each MT5 trade. A rising line = growing account; a falling stretch = a losing streak worth reviewing.">
        <ResponsiveContainer>
          <AreaChart data={c.equity} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="name" {...axis} interval="preserveStartEnd" minTickGap={30} />
            <YAxis {...axis} width={48} tickFormatter={v => `$${v}`} />
            <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="3 3" />
            <Tooltip {...tip} formatter={v => [money(v, true), 'P/L so far']} />
            <Area type="monotone" dataKey="pnl" stroke="var(--accent)" fill="var(--accentSoft)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      <Card title="P/L by hour (Central)" h={170}
        sub={c.bestHour ? `Best: ${c.bestHour.name} (${money(c.bestHour.pnl, true)}) · Worst: ${c.worstHour.name} (${money(c.worstHour.pnl, true)}), hours with 3+ trades` : 'By the hour you entered'}
        info="Profit or loss grouped by the hour you entered, in Central time. Tap a bar for trades and win rate. An hour with only 1 or 2 trades can be luck: look for hours with 5 or more.">
        <ResponsiveContainer>
          <BarChart data={c.byHour} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="name" {...axis} interval={0} angle={-45} textAnchor="end" height={44} />
            <YAxis {...axis} width={48} tickFormatter={v => `$${v}`} />
            <ReferenceLine y={0} stroke="var(--muted)" />
            <Tooltip {...tip} formatter={(v, n, p) => [`${money(v, true)} · ${p.payload.trades} trades · ${pct(p.payload.winRate)} win`, 'P/L']} />
            <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>{c.byHour.map(d => <Cell key={d.name} fill={color(d.pnl)} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title="P/L by instrument" h={Math.max(140, c.bySymbol.length * 30)} sub="Best at the top"
        info="Which indices make or lose you money. An instrument that keeps losing is a candidate to stop trading.">
        <ResponsiveContainer>
          <BarChart data={c.bySymbol} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
            <XAxis type="number" {...axis} tickFormatter={v => `$${v}`} />
            <YAxis type="category" dataKey="name" {...axis} width={120} tickFormatter={v => v.replace(' Index', '')} />
            <ReferenceLine x={0} stroke="var(--muted)" />
            <Tooltip {...tip} formatter={(v, n, p) => [`${money(v, true)} · ${p.payload.trades} trades · ${pct(p.payload.winRate)} win`, 'P/L']} />
            <Bar dataKey="pnl" radius={4}>{c.bySymbol.map(d => <Cell key={d.name} fill={color(d.pnl)} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title="How trades closed"
        info="Hit stop loss = MT5 closed it at your stop. Hit take profit = closed at your target. Closed it myself = you closed it by hand. Lots of manual closes with small results can mean cutting winners early.">
        <div className="stack" style={{ gap: 6 }}>
          {c.byReason.map(g => (
            <div key={g.name} className="row" style={{ fontSize: 13 }}>
              <span>{g.name}</span>
              <span className="num">{g.trades} · {pct(g.winRate)} win · <span className={g.pnl >= 0 ? 'profit' : 'loss'}>{money(g.pnl, true)}</span></span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="MAE: how far trades went against you"
        info="MAE = the furthest price went against you while the trade was open, in R (negative). It checks your stop. If winners rarely dip past −0.5R, the stop may be wider than needed. If many losers first went +1R your way and then hit the stop, a break-even or partial-profit rule would have saved them.">
        {c.mae ? (
          <div className="stack" style={{ gap: 6, fontSize: 13 }}>
            <div className="row"><span>Winners: average dip before working</span><span className="num">{c.mae.avgWinnerMae != null ? `${c.mae.avgWinnerMae}R` : '–'}</span></div>
            <div className="row"><span>Winners that dipped past −0.5R</span><span className="num">{c.mae.winnersPastHalf} of {c.mae.winners}</span></div>
            <div className="row"><span>Losers that were +1R up first</span><span className="num">{c.mae.losersWentYourWay} of {c.mae.losers}</span></div>
            <div className="muted" style={{ fontSize: 12 }}>From {c.excursion.length} trades with a recorded first stop.</div>
          </div>
        ) : <div className="muted" style={{ fontSize: 13 }}>Needs trades where TradeSync recorded the first stop.</div>}
      </Card>

      <Card title="MFE vs result" h={c.excursion.length ? 220 : null}
        sub={c.excursion.length ? `${c.excursion.length} trades with a first stop` : null}
        info="Each dot is one trade. Across = MFE, the furthest price went for you while the trade was open (in R). Up = where you actually closed (in R). Dots on the dashed line closed at their best. Dots far below it gave back most of what the market offered.">
        {c.excursion.length ? (
          <ResponsiveContainer>
            <ScatterChart margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" />
              <XAxis type="number" dataKey="mfe" name="MFE" unit="R" {...axis} domain={[0, Math.ceil(maxX)]} />
              <YAxis type="number" dataKey="r" name="Result" unit="R" {...axis} width={44} />
              <ZAxis range={[40, 40]} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: Math.ceil(maxX), y: Math.ceil(maxX) }]} stroke="var(--muted)" strokeDasharray="4 4" />
              <ReferenceLine y={0} stroke="var(--muted)" />
              <Tooltip {...tip} cursor={{ strokeDasharray: '3 3' }} />
              <Scatter data={c.excursion} fill="var(--accent)" />
            </ScatterChart>
          </ResponsiveContainer>
        ) : <div className="muted" style={{ fontSize: 13 }}>Needs trades where TradeSync recorded the first stop.</div>}
      </Card>
    </>
  );
}
