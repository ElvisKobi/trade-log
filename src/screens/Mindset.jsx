// End of session: one check-in per day (sleep, mood, urges, lessons).
import { useState } from 'react';
import { Screen, Field, Picker, Check } from '../components/ui.jsx';
import { useStore } from '../data/store.jsx';
import { MOODS, STRESS } from '../data/defaults.js';
import { todayStr } from '../lib/rules.js';

export default function Mindset({ now, go, toast }) {
  const { sessions, saveSession } = useStore();
  const date = todayStr(now);
  const existing = sessions.find(s => s.date === date);
  const [f, setF] = useState(existing || {
    date, sleep: '', mood: '', stress: '', stoppedWhenTold: false, checkedAfter9: false, wantedDeposit: false,
    urge: '', trigger: '', didWell: '', tomorrow: '',
  });
  const set = k => e => setF(p => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const flip = k => () => setF(p => ({ ...p, [k]: !p[k] }));

  function save() {
    saveSession({ ...f, date });
    toast('Saved. Close MT5 and lock the app for tonight.');
    go('today');
  }

  return (
    <Screen eyebrow={existing ? 'Updating today’s check-in' : 'After you log out · 1 minute'} title="End of session">
      <Field label="Sleep last night (hours)">
        <input className="input num" inputMode="decimal" value={f.sleep} onChange={set('sleep')} placeholder="7" />
      </Field>
      <div><span className="label">Mood before trading</span><Picker options={MOODS} value={f.mood} onChange={set('mood')} /></div>
      <div><span className="label">Stress from the day</span><Picker options={STRESS} value={f.stress} onChange={set('stress')} /></div>

      <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
        <Check ok={f.stoppedWhenTold} label="Stopped when the app said STOP" onClick={flip('stoppedWhenTold')} />
        <Check ok={f.checkedAfter9} label="Checked MT5 after 9 PM" onClick={flip('checkedAfter9')} />
        <Check ok={f.wantedDeposit} label="Wanted to deposit more" onClick={flip('wantedDeposit')} />
      </div>

      <Field label="Strongest urge today"><textarea className="input" rows={2} value={f.urge} onChange={set('urge')} /></Field>
      <Field label="What triggered it"><textarea className="input" rows={2} value={f.trigger} onChange={set('trigger')} /></Field>
      <Field label="One thing I did well"><textarea className="input" rows={2} value={f.didWell} onChange={set('didWell')} /></Field>
      <Field label="Tomorrow I will…"><textarea className="input" rows={2} value={f.tomorrow} onChange={set('tomorrow')} /></Field>

      <button className="primary" onClick={save}>Save and lock for tonight</button>
    </Screen>
  );
}
