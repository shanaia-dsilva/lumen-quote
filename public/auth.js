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
