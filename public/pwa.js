(() => {
  let deferredPrompt = null;
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  window.FinitePWA = {
    canPrompt: () => Boolean(deferredPrompt) && !standalone(),
    isStandalone: standalone,
    async install() {
      if (!deferredPrompt) return 'unavailable';
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      return choice && choice.outcome ? choice.outcome : 'dismissed';
    }
  };

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    window.dispatchEvent(new CustomEvent('finite:pwa-ready'));
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.dispatchEvent(new CustomEvent('finite:pwa-installed'));
  });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then(reg => {
        /* An installed window can stay open for weeks. Look for a new
           release whenever it comes back to the front, not only on launch. */
        const check = () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); };
        document.addEventListener('visibilitychange', check);
        window.addEventListener('focus', check);
      }).catch(() => {
        // The app remains usable online even if service-worker registration fails.
      });
    });
    /* A new release took over: show it now, once, instead of leaving the old
       shell (old name, old mark, old words) on screen until a manual reload.
       Skipped on the very first install, when there was no old shell. */
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      // A release must never close the keyboard or discard an unsaved form.
      const notice = document.createElement('aside');
      notice.setAttribute('role', 'status');
      notice.className = 'finite-update-notice';
      notice.style.cssText = 'position:fixed;bottom:calc(80px + env(safe-area-inset-bottom));left:16px;right:16px;z-index:1000;padding:12px;background:#fff;color:#111;border:1px solid #777;border-radius:12px';
      notice.append('Update ready. Save your work, then ');
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = 'Reload';
      button.onclick = () => window.location.reload();
      notice.append(button);
      document.body.append(notice);
    });
  }
})();
