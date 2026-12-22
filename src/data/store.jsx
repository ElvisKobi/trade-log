// Where your data lives.
// 1. Always saved on the phone (localStorage), so the app works offline.
// 2. If Supabase keys are set (.env), every change is also copied to
//    Supabase, and on start the app pulls what Supabase has. That way a
//    new phone or a cleared browser doesn't lose your journal.

import { createContext, useContext, useEffect, useMemo, useReducer, useState, useCallback } from 'react';
import { DEFAULT_SETTINGS } from './defaults.js';
import { supabase, pullAll, pushRow, deleteRow, removeTradeScreenshots, pullMt5, onCloudStatus } from './supabase.js';
import { pickSettings, mergeByKey } from '../lib/sync.js';
import { startingAccounts } from '../lib/accounts.js';

const KEY = 'tradelog.v1';

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      trades: raw.trades || [],
      sessions: raw.sessions || [],
      settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
    };
  } catch {
    return { trades: [], sessions: [], settings: { ...DEFAULT_SETTINGS } };
  }
}

function reducer(state, action) {
  switch (action.type) {
    case 'replaceAll':
      return action.state;
    case 'upsertTrade': {
      const rest = state.trades.filter(t => t.id !== action.trade.id);
      return { ...state, trades: [...rest, action.trade].sort((a, b) => a.openedAt.localeCompare(b.openedAt)) };
    }
    case 'deleteTrade':
      return { ...state, trades: state.trades.filter(t => t.id !== action.id) };
    case 'upsertSession': {
      const rest = state.sessions.filter(s => s.date !== action.session.date);
      return { ...state, sessions: [...rest, action.session].sort((a, b) => a.date.localeCompare(b.date)) };
    }
    case 'settings':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    default:
      return state;
  }
}

const StoreCtx = createContext(null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  // Closed MT5 positions sent by the TradeSync robot. Read from Supabase on
  // start and whenever a screen asks (e.g. opening Close); kept in memory only.
  const [mt5, setMt5] = useState([]);
  const refreshMt5 = useCallback(() => pullMt5().then(setMt5), []);
  // MT5 trades count toward today's limits, so keep them fresh: on start,
  // then every minute while the app is open and visible.
  useEffect(() => {
    refreshMt5();
    const id = setInterval(() => { if (document.visibilityState === 'visible') refreshMt5(); }, 60000);
    return () => clearInterval(id);
  }, [refreshMt5]);

  // Save to the phone on every change.
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  // Is Supabase answering? Settings shows a warning when it isn't.
  const [cloud, setCloud] = useState({ ok: true });
  useEffect(() => onCloudStatus(setCloud), []);

  // On start, merge with Supabase: for every trade, session and the
  // settings, the newer copy wins (lib/sync.js), and anything the phone
  // has newer or that Supabase is missing gets uploaded.
  // True once the start-up merge with Supabase is done (or there is no
  // cloud). Accounts are only set up after that, so a new device never
  // makes fresh accounts over the ones already in the cloud.
  const [synced, setSynced] = useState(!supabase);
  useEffect(() => {
    if (!supabase) return;
    pullAll().then(remote => {
      setSynced(true);
      if (!remote) return;
      const local = load();
      const trades = mergeByKey(local.trades, remote.trades, t => t.id);
      const sessions = mergeByKey(local.sessions, remote.sessions, s => s.date, remote.sessionTimes);
      const set = pickSettings(local.settings, remote.settings, remote.settingsTime);
      const merged = {
        trades: trades.list.sort((a, b) => a.openedAt.localeCompare(b.openedAt)),
        sessions: sessions.list.sort((a, b) => a.date.localeCompare(b.date)),
        // defaults first, so settings added in a newer version still get a value
        settings: { ...DEFAULT_SETTINGS, ...set.settings },
      };
      dispatch({ type: 'replaceAll', state: merged });

      trades.upload.forEach(t => pushRow('trades', t.id, t));
      sessions.upload.forEach(s => pushRow('sessions', s.date, s));
      if (set.upload) pushRow('settings', 'me', merged.settings);
    });
  }, []);

  // First start with accounts: make the starting accounts from the old
  // settings (lib/accounts.js). Runs once; old trades map to them by id.
  useEffect(() => {
    if (!synced) return;
    const init = startingAccounts(state.settings, state.trades);
    if (!init) return;
    const p = { ...init, updatedAt: new Date().toISOString() };
    dispatch({ type: 'settings', patch: p });
    pushRow('settings', 'me', { ...state.settings, ...p });
  }, [synced, state.settings.accounts]);

  const api = useMemo(() => ({
    saveTrade(trade) {
      const t = { ...trade, updatedAt: new Date().toISOString() };
      dispatch({ type: 'upsertTrade', trade: t });
      pushRow('trades', t.id, t);
    },
    deleteTrade(id) {
      dispatch({ type: 'deleteTrade', id });
      // files first, then the trade (the cascade then clears the screenshot rows)
      removeTradeScreenshots(id).finally(() => deleteRow('trades', id));
    },
    saveSession(session) {
      const s = { ...session, updatedAt: new Date().toISOString() };
      dispatch({ type: 'upsertSession', session: s });
      pushRow('sessions', s.date, s);
    },
    updateSettings(patch) {
      // the time stamp is what lets the newer copy win on the next start
      const p = { ...patch, updatedAt: new Date().toISOString() };
      dispatch({ type: 'settings', patch: p });
      pushRow('settings', 'me', { ...state.settings, ...p });
    },
    // Replace one account (by id) or add it if new
    saveAccount(account) {
      const list = state.settings.accounts || [];
      const accounts = list.some(a => a.id === account.id) ? list.map(a => (a.id === account.id ? account : a)) : [...list, account];
      api.updateSettings({ accounts });
    },
    setActiveAccount(id) {
      if (id !== state.settings.activeAccountId) api.updateSettings({ activeAccountId: id });
    },
    importAll(data) {
      dispatch({ type: 'replaceAll', state: { ...load(), ...data } });
    },
  }), [state.settings]);

  return <StoreCtx.Provider value={{ ...state, ...api, mt5, refreshMt5, cloud }}>{children}</StoreCtx.Provider>;
}

export const useStore = () => useContext(StoreCtx);

export const newId = () =>
  (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
