import { useEffect, useState } from 'react';

export default function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showBanner, setShowBanner]         = useState(false);

  useEffect(() => {
    if (localStorage.getItem('pwa_dismissed') === '1') return;

    const visits = parseInt(localStorage.getItem('pwa_visits') || '0', 10) + 1;
    localStorage.setItem('pwa_visits', String(visits));

    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (visits >= 2) setShowBanner(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const install = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setShowBanner(false);
  };

  const dismiss = () => {
    localStorage.setItem('pwa_dismissed', '1');
    setShowBanner(false);
  };

  return { showBanner, install, dismiss };
}
