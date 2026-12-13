import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles.css';

// Embedded previews (sandboxed iframes) cannot use service workers.
if (window.self === window.top) {
  try { registerSW({ immediate: true }); } catch { /* offline support unavailable */ }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
