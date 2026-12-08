'use client';
import { useEffect } from 'react';

export default function StalaSesja() {
  useEffect(() => {
    const odnow = () => {
      if (document.visibilityState === 'visible') {
        fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' }).catch(() => {});
      }
    };
    odnow();
    const timer = setInterval(odnow, 60 * 60 * 1000);
    document.addEventListener('visibilitychange', odnow);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', odnow); };
  }, []);
  return null;
}
