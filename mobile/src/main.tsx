import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App';
import './styles.css';

// Android WebView edge-to-edge (MainActivity): CSS env(safe-area-*)
// only reflects the display cutout there, not the status/navigation
// bars, so the title slides under the status bar and the bottom nav
// under the gesture pill (owner feedback 2026-12-13). Guarantee
// bar-sized insets on Android; iOS env() already covers the
// notch/Dynamic Island/home-indicator correctly.
if (Capacitor.getPlatform() === 'android') {
  document.body.style.paddingTop = 'max(env(safe-area-inset-top), 28px)';
  document.body.style.paddingBottom =
    'max(env(safe-area-inset-bottom), 24px)';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
