'use strict';

(async function start() {
  const status = document.createElement('aside');
  status.id = 'cloud-status';
  status.setAttribute('role', 'status');
  document.body.append(status);
  function notice(message, level = 'info', actions = false) {
    status.dataset.level = level;
    status.replaceChildren(document.createTextNode(message));
    if (!actions) return;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry sync';
    retry.onclick = () => void send();
    const backup = document.createElement('button');
    backup.type = 'button';
    backup.textContent = 'Export unsaved copy';
    backup.onclick = () => {
      if (!pending) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([pending], { type: 'application/json' }));
      link.download = 'lumen-quote-unsaved.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    };
    status.append(retry, backup);
  }
  function fingerprint(value) {
    return JSON.stringify(value, (key, child) => {
      if (!child || typeof child !== 'object' || Array.isArray(child)) return child;
      return Object.fromEntries(Object.keys(child).sort().map(name => [name, child[name]]));
    });
  }
  let active, pending, dirty = false, initial, revision, lastSaved, timer;
  let changeVersion = 0, snapshotVersion = 0;
  async function send() {
    if (active) return active;
    if (!pending || pending === lastSaved) {
      dirty = changeVersion !== snapshotVersion;
      return true;
    }
    active = (async () => {
      while (pending && pending !== lastSaved) {
        const current = pending;
        try {
          notice('Saving to workshop…');
          const response = await fetch('/api/workspace', {
            method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF': initial.csrf, 'If-Match': String(revision) },
            body: current, signal: AbortSignal.timeout(12000)
          });
          if (response.status === 409) {
            notice('Workspace changed on another device. Export this unsaved copy and reopen the workspace before merging changes.', 'error', true);
            return false;
          }
          if (!response.ok) {
            const detail = await response.json().catch(() => ({}));
            notice(detail.error || 'The cloud save failed. Export a copy or retry.', 'error', true);
            return false;
          }
          revision = (await response.json()).revision;
          lastSaved = current;
        } catch {
          notice('Connection lost. Your changes are still open here.', 'error', true);
          return false;
        }
      }
      dirty = changeVersion !== snapshotVersion;
      notice('Saved to this workshop.');
      clearTimeout(timer);
      timer = setTimeout(() => { if (!dirty) notice('', 'clear'); }, 2200);
      return true;
    })();
    try { return await active; }
    finally { active = null; }
  }
  try {
    const response = await fetch('/api/workspace', { signal: AbortSignal.timeout(10000) });
    if (response.status === 401 || response.status === 403) return location.replace('/portal');
    if (!response.ok) throw new Error('Workspace unavailable');
    initial = await response.json();
    revision = initial.revision;
    lastSaved = initial.state ? fingerprint(initial.state) : null;
    window.lumenCloud = {
      initial, changed() { if (initial.access.write) { dirty = true; changeVersion++; } },
      save(state) {
        if (!initial.access.write) return Promise.resolve(true);
        pending = fingerprint(state);
        snapshotVersion = changeVersion;
        return send();
      },
      get dirty() { return dirty; }
    };
    addEventListener('beforeunload', event => {
      if (dirty) { event.preventDefault(); event.returnValue = ''; }
    });
    addEventListener('online', () => { if (pending && dirty) void send(); });
    const original = document.createElement('script');
    original.src = '/assets/workbench.js';
    original.onerror = () => notice('The workspace could not start. Reload to try again.', 'error');
    document.head.append(original);
    if (!initial.access.write) {
      notice('Read and export only. Changes will not be saved.');
      const link = document.createElement('a');
      link.href = '/portal';
      link.textContent = 'Manage subscription';
      status.append(link);
    } else notice('', 'clear');
  } catch {
    notice('Lumen Quote could not reach the workspace. Reload to try again.', 'error');
  }
})();
