// Where your data lives.
// 1. Always saved on the phone (localStorage), so the app works offline.
// 2. If Supabase keys are set (.env), every change is also copied to
//    Supabase, and on start the app pulls what Supabase has. That way a
//    new phone or a cleared browser doesn't lose your journal.

import { createContext, useContext, useEffect, useMemo, useReducer, useState, useCallback } from 'react';
import { DEFAULT_SETTINGS } from './defaults.js';
import { supabase, pullAll, pushRow, deleteRow, removeTradeScreenshots, pullMt5 } from './supabase.js';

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
  useEffect(() => { refreshMt5(); }, [refreshMt5]);

  // Save to the phone on every change.
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  // On start, merge in anything newer from Supabase.
  useEffect(() => {
    if (!supabase) return;
    pullAll().then(remote => {
      if (!remote) return;
      const local = load();
      const byId = new Map(local.trades.map(t => [t.id, t]));
      for (const t of remote.trades) {
        const l = byId.get(t.id);
        if (!l || (t.updatedAt || '') > (l.updatedAt || '')) byId.set(t.id, t);
      }
      const sessions = new Map(local.sessions.map(s => [s.date, s]));
      for (const s of remote.sessions) sessions.set(s.date, s);
      const merged = {
        trades: [...byId.values()].sort((a, b) => a.openedAt.localeCompare(b.openedAt)),
        sessions: [...sessions.values()].sort((a, b) => a.date.localeCompare(b.date)),
        settings: remote.settings ? { ...local.settings, ...remote.settings } : local.settings,
      };
      dispatch({ type: 'replaceAll', state: merged });

      // Upload anything on the phone that Supabase is missing or has an
      // older copy of (trades logged before you connected the database,
      // or saved while the phone was offline).
      const remoteById = new Map(remote.trades.map(t => [t.id, t]));
      const remoteDates = new Set(remote.sessions.map(s => s.date));
      merged.trades
        .filter(t => !remoteById.has(t.id) || (t.updatedAt || '') > (remoteById.get(t.id).updatedAt || ''))
        .forEach(t => pushRow('trades', t.id, t));
      merged.sessions.filter(s => !remoteDates.has(s.date)).forEach(s => pushRow('sessions', s.date, s));
      if (!remote.settings) pushRow('settings', 'me', merged.settings);
    });
  }, []);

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
      dispatch({ type: 'upsertSession', session });
      pushRow('sessions', session.date, session);
    },
    updateSettings(patch) {
      dispatch({ type: 'settings', patch });
      pushRow('settings', 'me', { ...state.settings, ...patch });
    },
    importAll(data) {
      dispatch({ type: 'replaceAll', state: { ...load(), ...data } });
    },
  }), [state.settings]);

  return <StoreCtx.Provider value={{ ...state, ...api, mt5, refreshMt5 }}>{children}</StoreCtx.Provider>;
}

export const useStore = () => useContext(StoreCtx);

export const newId = () =>
  (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
