import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { AppProvider } from './ui/AppContext.tsx';
import { OverlayProvider } from './ui/components.tsx';
import { App } from './ui/App.tsx';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProvider>
      <OverlayProvider>
        <App />
      </OverlayProvider>
    </AppProvider>
  </React.StrictMode>,
);

// Offline support: register the service worker in production builds served over http(s).
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline caching unavailable; the app still works online */
    });
  });
}
