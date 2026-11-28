// Entry point: loads the styles, sets your saved theme before first paint,
// and wraps the app in the data store.
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { StoreProvider } from './data/store.jsx';
import { applyTheme } from './theme/themes.js';
import './styles.css';

try {
  const saved = JSON.parse(localStorage.getItem('tradelog.v1') || '{}');
  applyTheme(saved.settings?.theme);
} catch { applyTheme(); }

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
  </React.StrictMode>
);
