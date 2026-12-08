import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './hooks/useAuth';
import { SettingsProvider } from './hooks/useSettings';
import App from './App.tsx';
import './index.css';

/**
 * Query defaults tuned for an app whose data is almost always private and
 * changes only when the user acts: retries twice on transient failure, but
 * never refetch on focus, because a stale-but-correct workout screen is better
 * than a surprise refetch mid-set.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

// Use the Pages project path in production while leaving local development at
// the origin root. The base URL is explicit in the Pages build workflow.
const routerBasename = import.meta.env.BASE_URL.startsWith('/')
  ? import.meta.env.BASE_URL.replace(/\/$/, '')
  : undefined;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={routerBasename}>
        <AuthProvider>
          {/* Settings sit above the app so any component can read the active
              1RM formula without its own query. */}
          <SettingsProvider>
            <App />
          </SettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// Cache the static app shell for quick launches. API requests remain online
// and are never cached by the service worker.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const appBaseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  const serviceWorkerUrl = new URL('sw.js', appBaseUrl);
  void navigator.serviceWorker.register(serviceWorkerUrl, { scope: appBaseUrl.pathname });
}
