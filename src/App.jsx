// The app shell: which screen is showing, the theme, the tab bar and toasts.
import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useStore } from './data/store.jsx';
import { applyTheme } from './theme/themes.js';
import { useNow } from './lib/useNow.js';
import NavBar from './components/NavBar.jsx';
import { Toast } from './components/ui.jsx';
import LogEntry from './screens/LogEntry.jsx';
import CloseTrade from './screens/CloseTrade.jsx';
import Today from './screens/Today.jsx';
import Summary from './screens/Summary.jsx';
import Mindset from './screens/Mindset.jsx';
import Settings from './screens/Settings.jsx';
import History from './screens/History.jsx';

const SCREENS = { log: LogEntry, close: CloseTrade, today: Today, summary: Summary, mindset: Mindset, settings: Settings, history: History };

export default function App() {
  const { trades, settings } = useStore();
  const now = useNow();
  const [tab, setTab] = useState(() => (trades.some(t => t.status === 'open') ? 'close' : 'today'));
  const [msg, setMsg] = useState(null);

  useEffect(() => { applyTheme(settings.theme); }, [settings.theme]);
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(id); }, [msg]);

  const go = t => { setTab(t); window.scrollTo({ top: 0 }); };
  const Current = SCREENS[tab];

  return (
    <div className="app">
      {/* key={tab} remounts the screen, which plays its enter animation */}
      <Current key={tab} now={now} go={go} toast={setMsg} />
      <NavBar tab={tab} go={go} openCount={trades.filter(t => t.status === 'open').length} />
      <AnimatePresence>{msg && <Toast key={msg} text={msg} />}</AnimatePresence>
    </div>
  );
}
