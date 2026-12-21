// Settings: theme, limits, times, your rules, export and backup.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Screen, Field, NumberInput, SuggestInput } from '../components/ui.jsx';
import { useStore } from '../data/store.jsx';
import { RULES } from '../data/defaults.js';
import SetupChecksEditor from '../components/SetupChecksEditor.jsx';
import { THEMES } from '../theme/themes.js';
import { tradesCsv, pastValues } from '../lib/rules.js';
import { supabase } from '../data/supabase.js';

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Settings({ go, toast }) {
  const store = useStore();
  const { settings, updateSettings, trades, sessions } = store;
  const txt = k => e => updateSettings({ [k]: e.target.value });

  // ---- Instruments: your own list; old trades keep their names ----
  const instruments = settings.instruments || [];
  const [newName, setNewName] = useState('');
  const [newSize, setNewSize] = useState('');
  const setInstruments = list => updateSettings({ instruments: list });
  function addInstrument() {
    const name = newName.trim();
    if (!name) return;
    if (instruments.some(i => i.name.toLowerCase() === name.toLowerCase())) { toast('That instrument is already on your list.'); return; }
    setInstruments([...instruments, { name, size: newSize === '' ? '' : Number(newSize) }]);
    setNewName(''); setNewSize('');
  }
  const editInstrument = (idx, patch) => setInstruments(instruments.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
  const removeInstrument = idx => {
    if (instruments.length === 1) { toast('Keep at least one instrument.'); return; }
    setInstruments(instruments.filter((_, i) => i !== idx));
  };

  function importBackup(e) {
    const file = e.target.files?.[0]; if (!file) return;
    file.text().then(t => {
      try {
        const d = JSON.parse(t);
        if (!Array.isArray(d.trades)) throw new Error();
        if (confirm(`Replace what's on this phone with the backup (${d.trades.length} trades)?`)) {
          store.importAll(d); toast('Backup restored.');
        }
      } catch { toast('That file is not a Trade Log backup.'); }
    });
  }

  return (
    <Screen eyebrow="Trade Log" title="Settings"
      right={<button className="icon-btn" aria-label="Back" onClick={() => go('today')} style={{ fontSize: 20 }}>×</button>}>


      <span className="section-title">Theme</span>
      <div className="grid2">
        {Object.entries(THEMES).map(([k, t]) => {
          const on = (settings.theme || 'midnightAmber') === k;
          return (
            <motion.button key={k} whileTap={{ scale: 0.96 }} onClick={() => updateSettings({ theme: k })} aria-pressed={on}
              style={{ background: t.bg, color: t.text, border: `2px solid ${on ? t.accent : t.border}`, borderRadius: t.r,
                padding: 12, display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left', fontFamily: t.font }}>
              <span style={{ display: 'flex', gap: 6 }}>
                {[t.accent, t.accent2 !== t.accent ? t.accent2 : t.warn, t.profit, t.loss].map((c, i) =>
                  <span key={i} style={{ width: 18, height: 18, borderRadius: 6, background: c }} />)}
              </span>
              <span style={{ fontWeight: 700, fontSize: 14 }}>{t.label}</span>
              <span style={{ fontSize: 11, color: on ? t.accent : t.muted }}>{on ? 'In use' : 'Tap to use'}</span>
            </motion.button>
          );
        })}
      </div>

      <span className="section-title">Instruments</span>
      <div className="card stack" style={{ gap: 10 }}>
        <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
          The markets you trade. Default size fills in on the Log screen. Removing one keeps your past trades on it.
        </div>
        {instruments.map((ins, idx) => (
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 84px 40px', gap: 8, alignItems: 'center' }}>
            <input className="input" aria-label="Instrument name" value={ins.name}
              onChange={e => editInstrument(idx, { name: e.target.value })} />
            <input className="input num" aria-label="Default size" inputMode="decimal" placeholder="Size" value={ins.size}
              onChange={e => editInstrument(idx, { size: e.target.value === '' ? '' : Number(e.target.value) })} />
            <button className="icon-btn" aria-label={`Remove ${ins.name}`} onClick={() => removeInstrument(idx)} style={{ fontSize: 18 }}>×</button>
          </div>
        ))}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 84px 40px', gap: 8, alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
          <SuggestInput aria-label="New instrument name" placeholder="Add: e.g. Micro Crude (MCL)" value={newName}
            options={pastValues(trades, 'index', { exclude: instruments.map(i => i.name) })}
            onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addInstrument(); }} />
          <input className="input num" aria-label="New instrument default size" inputMode="decimal" placeholder="Size" value={newSize}
            onChange={e => setNewSize(e.target.value)} />
          <button className="icon-btn" aria-label="Add instrument" onClick={addInstrument} style={{ fontSize: 20, color: 'var(--accent)' }}>+</button>
        </div>
      </div>

      <span className="section-title">Money</span>
      <div className="grid2">
        <Field label="Starting balance ($)"><NumberInput value={settings.startBalance} onCommit={v => updateSettings({ startBalance: v })} /></Field>
        <Field label="Monthly top-up ($)"><NumberInput value={settings.monthlyTopUp} onCommit={v => updateSettings({ monthlyTopUp: v })} /></Field>
        <Field label="Max loss per trade ($)"><NumberInput value={settings.maxLossPerTrade} onCommit={v => updateSettings({ maxLossPerTrade: v })} /></Field>
        <Field label="Daily loss limit ($)"><NumberInput value={settings.dailyLossLimit} onCommit={v => updateSettings({ dailyLossLimit: v })} /></Field>
        <Field label="Daily profit target ($)"><NumberInput value={settings.dailyProfitTarget} onCommit={v => updateSettings({ dailyProfitTarget: v })} /></Field>
        <Field label="Take-profit target (R)"><NumberInput value={settings.targetR ?? 2} onCommit={v => updateSettings({ targetR: v })} /></Field>
        <Field label="Minimum R to enter"><NumberInput value={settings.minR ?? 1.5} onCommit={v => updateSettings({ minR: v })} /></Field>
        <Field label="Max trades per day"><NumberInput value={settings.maxTradesPerDay} onCommit={v => updateSettings({ maxTradesPerDay: v })} /></Field>
      </div>

      <span className="section-title">Time</span>
      <div className="grid3">
        <Field label="Window opens"><input className="input num" type="time" value={settings.windowStart} onChange={txt('windowStart')} /></Field>
        <Field label="Last entry"><input className="input num" type="time" value={settings.lastEntry} onChange={txt('lastEntry')} /></Field>
        <Field label="Flat by"><input className="input num" type="time" value={settings.flatBy} onChange={txt('flatBy')} /></Field>
      </div>
      <div className="grid2">
        <Field label="Cooldown (minutes)"><NumberInput value={settings.cooldownMin} onCommit={v => updateSettings({ cooldownMin: v })} /></Field>
        <Field label="Phase length (trades)"><NumberInput value={settings.phaseTrades} onCommit={v => updateSettings({ phaseTrades: v })} /></Field>
      </div>

      <span className="section-title">Setup checklists</span>
      <SetupChecksEditor checks={settings.setupChecks} onChange={v => updateSettings({ setupChecks: v })} />

      <span className="section-title">My rules</span>
      <ol className="card" style={{ margin: 0, paddingLeft: 34, lineHeight: 1.5, fontSize: 14 }}>
        {RULES.map(r => <li key={r} style={{ padding: '4px 0' }}>{r}</li>)}
      </ol>

      <span className="section-title">Data</span>
      <div className="card muted" style={{ fontSize: 13, lineHeight: 1.5 }}>
        {supabase ? 'Cloud backup is on (Supabase). Your journal is saved on this phone and in the cloud.'
          : 'Saved on this phone only. Export a backup now and then, or add Supabase keys to back up to the cloud.'}
      </div>
      {supabase && !store.cloud.ok && (
        <div className="card" style={{ fontSize: 13, lineHeight: 1.5, borderColor: 'var(--warn)' }}>
          <strong style={{ color: 'var(--warn)' }}>Cloud {store.cloud.what === 'load' ? 'load' : 'saves'} failing</strong> since {new Date(store.cloud.failedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
          {' '}Your journal is still saved on this phone. Check that the Supabase project isn't paused, then reopen the app: it uploads whatever is newer here.
        </div>
      )}
      <button className="ghost" onClick={() => download(`trade-log-${new Date().toISOString().slice(0, 10)}.csv`, tradesCsv(trades, settings), 'text/csv')}>
        Export trades (CSV for the Journal Sheet)
      </button>
      <button className="ghost" onClick={() => download(`trade-log-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ trades, sessions, settings }, null, 2), 'application/json')}>
        Download full backup
      </button>
      <label className="ghost" style={{ textAlign: 'center', display: 'block' }}>
        Restore from backup
        <input type="file" accept="application/json" onChange={importBackup} style={{ display: 'none' }} />
      </label>
    </Screen>
  );
}
