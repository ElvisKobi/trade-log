// Bottom tab bar. The accent line slides to the active tab.
import { motion } from 'framer-motion';
import { IconLog, IconClose, IconToday, IconChart, IconMind } from './icons.jsx';

const TABS = [
  { key: 'log', label: 'Log', Icon: IconLog },
  { key: 'close', label: 'Close', Icon: IconClose },
  { key: 'today', label: 'Today', Icon: IconToday },
  { key: 'summary', label: 'Summary', Icon: IconChart },
  { key: 'mindset', label: 'Mindset', Icon: IconMind },
];

export default function NavBar({ tab, go, openCount }) {
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav-inner">
        {TABS.map(({ key, label, Icon }) => (
          <button key={key} aria-label={openCount > 0 && key === 'close' ? `${label}, ${openCount} open` : label} className={tab === key ? 'on' : ''} onClick={() => go(key)} aria-current={tab === key ? 'page' : undefined}>
            {tab === key && <motion.span layoutId="nav-dot" className="nav-dot" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <span style={{ position: 'relative' }}>
              <Icon />
              {key === 'close' && openCount > 0 && (
                <span style={{ position: 'absolute', top: -3, right: -7, minWidth: 16, height: 16, borderRadius: 8, background: 'var(--accent2)',
                  color: 'var(--bg)', fontSize: 10, fontWeight: 700, display: 'grid', placeItems: 'center', padding: '0 4px' }}>{openCount}</span>
              )}
            </span>
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}
