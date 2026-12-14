import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import './styles.css';
import { AppProvider } from './ui/AppContext.tsx';
import { OverlayProvider } from './ui/components.tsx';
import { App } from './ui/App.tsx';
import { OnlineProvider } from './online/OnlineContext.tsx';
import { watchForUpdates } from './update.ts';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProvider>
      <OnlineProvider>
        <OverlayProvider>
          <App />
        </OverlayProvider>
      </OnlineProvider>
    </AppProvider>
  </React.StrictMode>,
);

watchForUpdates();

// Website mode: remove the offline worker and caches that older versions installed,
// so every visit loads the latest version.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
  if ('caches' in window) caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
}
