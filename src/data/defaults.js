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
};



export const SETUPS = ['Bounce', 'Breakout (close)', 'Breakout (retest)'];
export const SIDES = ['Buy', 'Sell'];

export const EMOTIONS_BEFORE = [
  'Calm', 'Confident', 'Bored', 'Impatient', 'FOMO', 'Chasing a big day', 'Revenge / frustrated',
];
export const EMOTIONS_AFTER = [
  'Calm', 'Relieved', 'Satisfied', 'Want more', 'Want to win it back', 'Frustrated / angry', 'Anxious',
];
export const MISTAKES = [
  'None (clean trade)', 'Revenge trade', 'FOMO entry', 'Chased after a win', 'Sized up',
  'No stop loss', 'Moved or removed stop', 'Entered before candle close', 'Closed early (fear)', 'Outside window', 'Held past 9 PM',
];
export const MOODS = ['Great', 'Good', 'Okay', 'Low', 'Bad'];
export const STRESS = ['Low', 'Medium', 'High'];

export const RULES = [
  'Trade only inside the window. The app and MT5 stay closed outside it.',
  'Trendline setup only. Wait for the candle to CLOSE at the line.',
  'Bounce = closes back with a rejection wick. Breakout = a full candle closes through: enter at the close if the stop is within budget, otherwise a limit order at the line for the retest, or skip. Unclear = no trade.',
  'One entry per idea. No second position within 5 minutes.',
  'Every order has a stop loss, and the loss at the stop is under the max per trade.',
  'Wait the cooldown after every closed trade, win or loss.',
  'Hit the target or the loss limit: log out, lock the app, do something physical.',
  'Stick to one or two instruments. No switching mid-session.',
  'A closed winner is finished. Money is never "left in the market".',
  'Phase 1: the next 30 trades follow every rule. The win is following the rules.',
  'Capital grows from my paycheck, not from sizing up.',
  'Flat by 9 PM. Nothing open while I sleep.',
  'Take profit is set when I enter (2R). MT5 closes the trade, not my fear.',
];
