import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export type OfflineReadiness = 'preparing' | 'ready' | 'unsupported';

export function useOfflineStatus() {
  const [readiness, setReadiness] = useState<OfflineReadiness>('preparing');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if (!('serviceWorker' in navigator)) {
      setReadiness('unsupported');
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }

    // If a controller is already active, precaching completed previously
    if (navigator.serviceWorker.controller) {
      setReadiness('ready');
    }

    try {
      registerSW({
        immediate: true,
        onOfflineReady() {
          setReadiness('ready');
        },
        onNeedRefresh() {
          // Prompt-style update: never force reload during an active trip.
          // The new version activates cleanly on next launch.
          setUpdateAvailable(true);
        },
        onRegisterError() {
          setReadiness('unsupported');
        },
      });
    } catch {
      setReadiness('unsupported');
    }

    // Also resolve once navigator.serviceWorker.ready completes
    navigator.serviceWorker.ready
      .then(() => {
        setReadiness('ready');
      })
      .catch(() => {
        // Keep current status
      });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return { readiness, isOnline, updateAvailable };
}
