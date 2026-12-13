import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// Safe-area insets live in styles.css (body padding): env() maxed with
// the native-injected --safe-area-inset-* vars. Android needs the vars
// because WebView env() alone misses part of the status bar/camera
// inset (owner feedback 2026-12-13); iOS env() already covers the
// notch/Dynamic Island/home-indicator correctly.

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
