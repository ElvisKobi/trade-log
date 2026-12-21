// Starting settings. These match the Rules tab of your Journal Sheet.
// You can change them in the app (Settings screen); these are only used
// the very first time the app opens.

// Starting instrument list. You edit the real list in Settings →
// Instruments; this is only used the first time the app opens.
// size = the default size filled in on the Log screen for that instrument.
export const DEFAULT_INSTRUMENTS = [
  { name: 'Volatility 10 (1s)', size: 0.5 },
  { name: 'Volatility 10', size: 0.5 },
];

// Each setup's own checklist, shown on the Log screen when you pick it.
// Reminders only: they never lock Save, but the trade records which were
// ticked. This is only the starting version; you edit the real lists in
// Settings -> Setup checklists.
export const DEFAULT_SETUP_CHECKS = {
  'Bounce': ['The liquidity is at the line', 'Price touched or slightly swept the line', 'Body closed back on my side of the line', 'Wick at least as long as the body'],
  'Breakout (close)': ['Full body closed past the line', 'Stop within budget from the close'],
  'Breakout (retest)': ['Limit placed in front of the line', "I'll cancel if not filled in 6 candles"],
  'Fakeout reversal': ['The liquidity was beyond the line', 'A candle closed through the line, then closed back', 'Waited for the pullback', 'Not straight after a stop-out'],
  'Liquidity sweep': ['A clear swing high/low before the line got swept', 'Price turned without reaching the line', 'Candle closed back inside', 'Stop past the sweep wick'],
  'Break of structure': ['Body closed past the last swing', 'Entering on the pullback to the broken level'],
};

export const DEFAULT_SETTINGS = {
  startBalance: 50,
  monthlyTopUp: 50,
  maxLossPerTrade: 2.5,
  dailyLossLimit: 5,
  dailyProfitTarget: 10,
  maxTradesPerDay: 3,
  windowStart: '18:00',  // first entry allowed
  lastEntry: '20:30',    // no new trades after this
  flatBy: '21:00',       // every trade closed by this
  cooldownMin: 15,
  targetR: 2,      // take-profit = this many times the risk (2R)
  minR: 1.5,       // smallest reward:risk the gate accepts
  phaseTrades: 30,
  theme: 'midnightAmber',
  instruments: DEFAULT_INSTRUMENTS,
  setupChecks: DEFAULT_SETUP_CHECKS,
};



export const SETUPS = ['Bounce', 'Breakout (close)', 'Breakout (retest)', 'Fakeout reversal', 'Liquidity sweep', 'Break of structure'];
export const ACCOUNTS = ['Real', 'Demo'];


export const SIDES = ['Buy', 'Sell'];

export const EMOTIONS_BEFORE = [
  'Calm', 'Confident', 'Bored', 'Impatient', 'FOMO', 'Chasing a big day', 'Revenge / frustrated',
];
// How a trade ended. MT5 can close it for you (stop or target), or you close it.
export const EXIT_TYPES = ['Hit take profit', 'Hit stop loss', 'Closed it myself'];

export const EMOTIONS_AFTER = [
  'Calm', 'Relieved', 'Satisfied', 'Want more', 'Want to win it back', 'Frustrated / angry', 'Anxious',
];
export const MISTAKES = [
  'None (clean trade)', 'Revenge trade', 'FOMO entry', 'Chased after a win', 'Sized up',
  'No stop loss', 'Moved or removed stop', 'Moved take profit', 'Entered before candle close', 'Closed early (fear)', 'Outside window', 'Risk over limit', 'Held past 9 PM',
];
export const MOODS = ['Great', 'Good', 'Okay', 'Low', 'Bad'];
export const STRESS = ['Low', 'Medium', 'High'];

export const RULES = [
  'Trade only inside the window. The app and MT5 stay closed outside it.',
  'Trendline from the 4H chart (2-3 touches). Decide only on a CLOSED M5 candle. The close picks the setup, not me.',
  'Bounce: wick touches the line, body closes back, wick at least as long as the body. Stop 1-2 pts past the wick low.',
  'Breakout (close): a full body closes through. Enter at the close only if the stop (1-2 pts past the line) is 5 pts or less.',
  'Breakout (retest): stop too far? Limit 0.5-1 pt in front of the line, stop 1-2 pts past it. Cancel after 6 candles or a close back through.',
  'Fakeout reversal (demo only until 30 trades): closes through, then closes back. Wait for the pullback to the line, stop 5 pts max, target just before the other line. Never straight after a stop-out.',
  'Liquidity sweep (demo only until 30 trades): price wicks past a clear swing high/low, then a candle closes back inside. Stop just past the sweep wick, target the opposite swing.',
  'Break of structure (demo only until 30 trades): a candle body closes past the last swing high (buy) or low (sell). Enter on the pullback to the broken level, stop just past the pullback swing, target the next swing.',
  'No trade: closes on the line, doji, triangle tip, unsure which setup, target under 1.5R, or I want my loss back.',
  'One entry per idea. No second position within 5 minutes.',
  'Every order has a stop loss. The loss at the stop stays under the max per trade; if the spread forces more, it is logged as a broken rule.',
  'Wait the cooldown after every closed trade, win or loss.',
  'Hit the target or the loss limit: log out, lock the app, do something physical.',
  'Stick to one or two instruments. No switching mid-session.',
  'A closed winner is finished. Money is never "left in the market".',
  'Phase 1: the next 30 trades follow every rule. The win is following the rules.',
  'Capital grows from my paycheck, not from sizing up.',
  'Flat by 9 PM. Nothing open while I sleep.',
  'Take profit is set when I enter, just before the next swing or line, 1.5R or more. MT5 closes the trade, not my fear.',
];
