'use strict';

for (const toggle of document.querySelectorAll('.password-toggle')) {
  const password = document.getElementById(toggle.getAttribute('aria-controls'));
  if (!password) continue;
  toggle.hidden = false;
  toggle.setAttribute('aria-label', 'Show password');
  toggle.addEventListener('click', () => {
    const revealing = password.type === 'password';
    password.type = revealing ? 'text' : 'password';
    toggle.textContent = revealing ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', revealing ? 'Hide password' : 'Show password');
  });
}

const pendingCheckout = document.querySelector('[data-checkout-wait]');
if (pendingCheckout) {
  void (async () => {
    for (let attempt = 0; attempt < 12; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 2500));
      try {
        const status = await fetch(location.href, { signal: AbortSignal.timeout(3500) });
        if (status.redirected && status.ok) {
          location.replace(status.url);
          return;
        }
      } catch {
        // A later check or the manual link can recover from a brief connection loss.
      }
    }
    pendingCheckout.textContent = 'Stripe is still confirming access. Check again in a moment.';
  })();
}
