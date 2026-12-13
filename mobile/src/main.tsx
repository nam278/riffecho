import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App';
import './styles.css';

// Android WebView edge-to-edge (MainActivity): CSS
// env(safe-area-inset-top) only reflects the display cutout there, not
// the status bar, so the title slides under it (owner feedback
// 2026-12-13). Guarantee a status-bar-sized top inset on Android;
// iOS env() already covers the notch/Dynamic Island.
if (Capacitor.getPlatform() === 'android') {
  document.body.style.paddingTop = 'max(env(safe-area-inset-top), 28px)';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
