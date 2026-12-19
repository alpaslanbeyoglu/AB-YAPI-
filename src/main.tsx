import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { CompanyProfileProvider } from './context/CompanyProfileContext';
import { FirebaseSyncProvider } from './context/FirebaseSyncContext';
import { LicenseGate } from './components/LicenseGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { APP_VERSION_DETAIL } from './config/appVersion';

// Ignore benign Firebase IndexedDB error when user clears browser data
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason && event.reason.message && event.reason.message.includes('Database deleted by request of the user')) {
    event.preventDefault();
  }
});

// Detect Home Screen Standalone Mini Web App (PWA) mode and apply safe-area classes
if (typeof window !== 'undefined') {
  const isIosStandalone = (window.navigator as any)?.standalone === true;
  const isDisplayStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches === true;
  if (isIosStandalone) {
    document.documentElement.classList.add('is-ios-standalone', 'is-standalone-pwa');
  } else if (isDisplayStandalone) {
    document.documentElement.classList.add('is-standalone-pwa');
  }

  // Automatic cache refresh tied to live app version so deployments appear without stale SW bundles
  const PWA_BUILD_VERSION = APP_VERSION_DETAIL;
  try {
    const currentVersion = localStorage.getItem('ab_yapi_pwa_version');
    if (currentVersion !== PWA_BUILD_VERSION) {
      localStorage.setItem('ab_yapi_pwa_version', PWA_BUILD_VERSION);
      if ('caches' in window) {
        caches.keys().then((keys) => {
          keys.forEach((key) => {
            if (key !== 'google-fonts') {
              caches.delete(key).catch(() => {});
            }
          });
        }).catch(() => {});
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((reg) => {
            reg.update().catch(() => {});
          });
        }).catch(() => {});
      }
    }

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      let hasReloadedForSw = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hasReloadedForSw) return;
        hasReloadedForSw = true;
        window.location.reload();
      });
    }
  } catch (e) {}
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <FirebaseSyncProvider>
        <CompanyProfileProvider>
          <LicenseGate>
            <App />
          </LicenseGate>
        </CompanyProfileProvider>
      </FirebaseSyncProvider>
    </ErrorBoundary>
  </StrictMode>,
);

(window as any).__APP_MOUNTED__ = true;


