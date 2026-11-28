// The app's two themes. Every color, font and corner size in the app
// comes from these values (they become CSS variables on <html>), so to
// adjust a theme, change it here.
//
// accent  = main highlight (OK banner, Save button, charts)
// accent2 = second highlight (phase progress, open-trade badge)
// warn    = calm notices (cooldown, window closed), never confused with
//           the accent or the red STOP
// profit/loss differ in lightness as well as hue, for color-blind eyes.

export const THEMES = {
  midnightAmber: {
    label: 'Midnight Amber',
    bg: '#0B1020', surface: '#121A30', surface2: '#18223D', border: '#1E2A48',
    text: '#E8EDFF', muted: '#8E9AC0',
    accent: '#FFA94D', accentText: '#0B1020', accentSoft: 'rgba(255,169,77,0.12)',
    accent2: '#FFA94D',
    profit: '#34D399', loss: '#FB7185', lossSoft: 'rgba(251,113,133,0.12)',
    warn: '#8FB3FF', warnSoft: 'rgba(143,179,255,0.12)',
    font: "Manrope, system-ui, sans-serif", head: "Manrope, system-ui, sans-serif",
    numf: "'Space Grotesk', Manrope, sans-serif", r: '20px',
    chart: ['#FFA94D', '#8FB3FF', '#34D399', '#F472B6', '#C4B5FD', '#FCD34D', '#8E9AC0'],
  },
  oceanCoral: {
    label: 'Ocean Coral',
    bg: '#0D1117', surface: '#161B22', surface2: '#1C222B', border: '#262D38',
    text: '#E6EDF3', muted: '#8B949E',
    accent: '#3DD6F5', accentText: '#0D1117', accentSoft: 'rgba(61,214,245,0.10)',
    accent2: '#FF8A65',
    profit: '#3FB950', loss: '#F85149', lossSoft: 'rgba(248,81,73,0.10)',
    warn: '#D2A8FF', warnSoft: 'rgba(210,168,255,0.10)',
    font: "Inter, system-ui, sans-serif", head: "Inter, system-ui, sans-serif",
    numf: "'Roboto Mono', ui-monospace, monospace", r: '12px',
    chart: ['#3DD6F5', '#FF8A65', '#3FB950', '#D2A8FF', '#E3B341', '#79C0FF', '#8B949E'],
  },
};

export const DEFAULT_THEME = 'midnightAmber';
export const getTheme = name => THEMES[name] || THEMES[DEFAULT_THEME];

export function applyTheme(name) {
  const t = getTheme(name);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(t)) {
    if (typeof v === 'string') root.style.setProperty(`--${k}`, v);
  }
  root.style.colorScheme = 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg);
  return t;
}
