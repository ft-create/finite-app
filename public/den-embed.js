/* The regular Finite shell owns identity, persistence and sync. No credentials
   or time records are passed through the parent window. */
if (location.pathname === '/den-timer') {
  document.documentElement.classList.add('den-embed');
  if (!location.hash) history.replaceState(null, '', '/den-timer#log');
}
