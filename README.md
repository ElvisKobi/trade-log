# Trade Log

A phone app for logging trades with a rule gate, a mindset check-in and a summary with charts.
React + Vite, installable on your phone (PWA). Data is saved on the phone, with optional Supabase cloud backup.

## Run it on your computer

```bash
npm install
npm run dev        # open the link it prints; on your phone use the "Network" link (same Wi-Fi)
```

## Put it on your phone (Vercel)

1. Push this folder to a new GitHub repo (for example `ElvisKobi/trade-log`).
2. On vercel.com: **Add New → Project → Import** that repo. Vercel detects Vite. Click **Deploy**.
3. Open the Vercel URL on your phone:
   - **iPhone (Safari):** Share → **Add to Home Screen**
   - **Android (Chrome):** ⋮ menu → **Install app**
4. Open it from the home-screen icon. It runs full screen and works offline.

## Optional: cloud backup (Supabase)

Without this, everything is saved on the phone only. Use **Settings → Download full backup** now and then.

1. Create a Supabase project → SQL Editor → run `supabase/schema.sql`.
2. In Vercel → Project → Settings → **Environment Variables**, add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase → Project Settings → API).
3. Redeploy. Settings → Data will say "Cloud backup is on".

## What each file does

When something breaks, find the screen or behavior here and open that file.

| File | Role |
|---|---|
| `index.html` | The page shell: phone meta tags, home-screen icon, fonts. |
| `vite.config.js` | Build setup. The PWA plugin here sets the app name, icon and offline mode, which is what makes it installable. |
| `src/main.jsx` | Starts the app: loads styles, applies your saved theme before the first paint, wraps everything in the data store. |
| `src/App.jsx` | The shell: which screen is showing, the screen-change animation, the tab bar, the pop-up messages (toasts). |
| `src/styles.css` | The whole look: spacing, cards, buttons, inputs, tab bar. Colors are variables filled in by the theme. |
| `src/theme/themes.js` | The two themes, Midnight Amber and Ocean Coral: colors, fonts and corner sizes. Change a value here and it changes across the app. |
| `src/data/defaults.js` | Starting settings (limits, window, cooldown, starting instrument list), and the fixed lists: setups, emotions, mistakes, your rules. |
| `src/data/store.jsx` | Where data lives. Saves trades, sessions and settings to the phone, and syncs to Supabase if it's set up. Every screen reads and saves through `useStore()`. |
| `src/data/supabase.js` | The Supabase connection. Does nothing if the keys aren't set. |
| `src/lib/rules.js` | **The rule engine.** The reward:risk (R) maths for the 2R take-profit, the entry gate checks, the cooldown, today's STOP logic, all Summary numbers and charts data, and the CSV export. If a check or total is wrong, it's here. |
| `src/lib/useNow.js` | A live clock that ticks every second, so the window, countdown and 9 PM warnings update by themselves. |
| `src/components/ui.jsx` | Shared pieces: screen header, pickers with the sliding highlight, rule checkboxes, counting-up numbers, progress bars, toasts. |
| `src/components/icons.jsx` | The line icons. |
| `src/components/NavBar.jsx` | The bottom tab bar, with the open-trade badge on Close. |
| `src/screens/LogEntry.jsx` | **Log:** step 1, before entry. Save stays locked until every check passes. |
| `src/screens/CloseTrade.jsx` | **Close:** step 2. Pick the open trade, add result, emotion after, mistake, notes. Warns after 9 PM. |
| `src/screens/Today.jsx` | **Today:** STOP / OK / cooldown banner, P/L vs target and loss limit, phase progress, today's trades. |
| `src/screens/Summary.jsx` | **Summary:** balance chart, setup and rules donuts, results by instrument, P/L by emotion, daily P/L, mistakes. |
| `src/screens/Mindset.jsx` | **Mindset:** the end-of-session check-in, one per day. |
| `src/screens/Settings.jsx` | Theme switcher, your instrument list (add, rename, remove, default size), limits and times, your rules, CSV export, backup and restore. |
| `public/` | App icons for the home screen. |
| `supabase/schema.sql` | Tables for the optional cloud backup. |
| `.env.example` | Where the Supabase keys go. |

## How the entry gate works

Save on the Log screen unlocks only when all of these pass (being outside your window only warns, and logs the trade as a broken rule) (`entryChecks` in `src/lib/rules.js`):
day limits not hit, cooldown over, no other trade open, stop loss set,
risk at stop ≤ your max, take profit set at ≥ your minimum R (1.5R by default), candle close confirmed (you tap this one), setup and emotion picked.
