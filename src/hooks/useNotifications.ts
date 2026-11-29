import { useCallback, useEffect, useRef, useState } from 'react';
import { NotificationInfo } from '../types';
import { TOAST_DISMISS_DELAY } from '../utils/constants';

export function useNotifications() {
  const [toast, setToast] = useState<NotificationInfo | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearToastTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearToastTimer();
    setToast(null);
  }, [clearToastTimer]);

  useEffect(() => {
    if (!window.electronAPI) return undefined;

    const unsubscribe = window.electronAPI.onNotification((notification) => {
      console.log('[toast] received', notification);
      clearToastTimer();
      setToast(notification);
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, TOAST_DISMISS_DELAY);
    });

    return () => {
      unsubscribe();
      clearToastTimer();
    };
  }, [clearToastTimer]);

  return { toast, dismissToast };
}
