import { draftSnapshot, fingerprint, readDraft, readOfflineDraft, storeDraft } from './offline-drafts.js';

const offlineShell = document.documentElement.hasAttribute('data-offline-shell');
const status = document.createElement('aside');
status.id = 'cloud-status';
status.setAttribute('role', 'status');
document.body.append(status);

let initial, revision, lastSaved, pending, active, timer, record;
let dirty = false, interrupted = offlineShell, localWrites = Promise.resolve();
let changeVersion = 0, snapshotVersion = 0;

function action(label, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = handler;
  return button;
}

function link(label, href) {
  const anchor = document.createElement('a');
  anchor.textContent = label;
  anchor.href = href;
  return anchor;
}

function exportJSON(value, filename) {
  const url = URL.createObjectURL(new Blob([value], { type: 'application/json' }));
  const download = link('Download', url);
  download.download = filename;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function notice(message, level = 'info', ...actions) {
  clearTimeout(timer);
  status.dataset.level = level;
  status.replaceChildren(document.createTextNode(message), ...actions);
}

function offlineNotice(message) {
  notice(message, 'info', link('Reconnect', '/app'),
    action('Export offline draft', () => exportJSON(fingerprint(record?.draft), 'ida-lume-offline-draft.json')));
}

async function putWorkspace(serialized) {
  return fetch('/api/workspace', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF': initial.csrf, 'If-Match': String(revision) },
    body: serialized, signal: AbortSignal.timeout(12000)
  });
}

async function persistLocal(state) {
  if (!record || record.until <= Date.now()) return false;
  if (state.draft && state.draft.status !== 'Draft') return false;
  if (!offlineShell) {
    const sameExceptDraft = value => fingerprint({ ...value, draft: null, view: 'quote' });
    if (!lastSaved || sameExceptDraft(state) !== sameExceptDraft(JSON.parse(lastSaved))) return false;
  }
  const draft = state.draft;
  const pending = fingerprint(draft) !== record.base;
  try {
    record = await storeDraft({ ...record, draft, pending }, record);
    offlineNotice('Offline draft saved on this device.');
    return true;
  } catch {
    notice('Could not save the offline draft on this device.', 'error',
      action('Export this draft', () => exportJSON(fingerprint(draft), 'ida-lume-offline-draft.json')));
    return false;
  }
}

async function syncOfflineDraft({ replace = false } = {}) {
  if (!record?.pending || !initial.access.write || !initial.state) return false;
  const serverDraft = fingerprint(initial.state.draft);
  if (!replace && serverDraft !== record.base && serverDraft !== fingerprint(record.draft)) return false;
  if (serverDraft !== fingerprint(record.draft)) {
    const state = { ...initial.state, draft: record.draft, view: 'quote' };
    const response = await putWorkspace(fingerprint(state));
    if (!response.ok) return false;
    revision = (await response.json()).revision;
    initial.state = state;
  }
  record = await storeDraft(draftSnapshot(initial, initial.state), record);
  return true;
}

async function recoverOfflineDraft() {
  if (!confirm('Replace the working draft in this workshop with the offline copy? Saved quotes will stay in the register.')) return;
  try {
    if (active) await active;
    if (!await window.lumenCloud.closeSave()) throw Error('Finish saving changes in this tab first.');
    const response = await fetch('/api/workspace', { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error('Sign in and check your workshop access.');
    const latest = await response.json();
    if (!latest.access.write || latest.workshopId !== record.workshopId || !latest.state) throw Error('The original workshop is unavailable.');
    if (dirty || active) throw Error('Finish saving changes in this tab first.');
    revision = latest.revision;
    initial = latest;
    if (!await syncOfflineDraft({ replace: true })) throw Error('The workshop changed again. Reopen Ida Lume before trying again.');
    location.replace('/app');
  } catch (error) {
    notice(error.message, 'error', action('Export offline draft', () => exportJSON(fingerprint(record?.draft), 'ida-lume-offline-draft.json')));
  }
}

async function send() {
  if (active) return active;
  if (interrupted && record?.pending) return false;
  if (!pending || pending === lastSaved) {
    dirty = changeVersion !== snapshotVersion;
    return true;
  }
  active = (async () => {
    while (pending && pending !== lastSaved) {
      const current = pending;
      let response;
      try {
        notice('Saving to workshop…');
        response = await putWorkspace(current);
      } catch {
        interrupted = true;
        const latest = pending;
        const writing = snapshotVersion;
        if (record && await persistLocal(JSON.parse(latest))) {
          dirty = changeVersion !== writing;
          if (pending === latest) pending = null;
        } else {
          notice('Connection lost. Your changes are still open here.', 'error', action('Retry sync', () => void send()),
            action('Export unsaved copy', () => exportJSON(pending, 'ida-lume-unsaved.json')));
        }
        return false;
      }
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        notice(detail.error || 'The cloud save failed. Export a copy or retry.', 'error',
          action('Retry sync', () => void send()), action('Export unsaved copy', () => exportJSON(pending, 'ida-lume-unsaved.json')));
        return false;
      }
      revision = (await response.json()).revision;
      lastSaved = current;
      interrupted = false;
      if (record && !record.pending) {
        try { record = await storeDraft(draftSnapshot(initial, JSON.parse(current)), record); }
        catch { record = null; }
      }
    }
    dirty = changeVersion !== snapshotVersion;
    if (!record?.pending) {
      notice('Saved to this workshop.');
      timer = setTimeout(() => { if (!dirty) notice('', 'clear'); }, 2200);
    }
    return true;
  })();
  try { return await active; }
  finally { active = null; }
}

async function toggleOffline() {
  try {
    if (record) {
      if (record.pending && !confirm('Remove the offline draft saved on this device?')) return;
      await localWrites;
      record = await storeDraft(null, record);
      notice('Offline drafts disabled on this device.');
      return;
    }
    if (!navigator.serviceWorker) throw Error('Offline drafts require a browser that supports app installation.');
    if (!confirm('Keep a quote draft and pricing settings on this device for offline use? Enable this only on a trusted device.')) return;
    await navigator.serviceWorker.register('/service-worker.js');
    await navigator.serviceWorker.ready;
    if (!(await window.lumenCloud.closeSave()) || !lastSaved) throw Error('Save the current workspace online first.');
    record = await storeDraft(draftSnapshot(initial, JSON.parse(lastSaved)), null);
    notice('Offline drafts enabled on this device.');
  } catch (error) { notice(error.message || 'Offline drafts could not be enabled.', 'error'); }
}

async function start() {
  if (!offlineShell && navigator.serviceWorker && !window.chrome?.webview) {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  }
  if (offlineShell) {
    record = await readOfflineDraft().catch(() => null);
    if (!record) {
      document.querySelector('.wrap')?.remove();
      notice('Connect to Ida Lume to sign in or enable offline drafts on this device.', 'info', link('Open Ida Lume', '/app'));
      return;
    }
    initial = { workshopId: record.workshopId, state: { set: record.set, mats: record.mats, cats: record.cats,
      draft: record.draft, view: 'quote' }, access: { label: 'Offline drafts', read: true, write: true } };
    offlineNotice('Offline mode. Only the working quote draft is saved on this device.');
  } else {
    let response;
    try { response = await fetch('/api/workspace', { signal: AbortSignal.timeout(10000) }); }
    catch { location.replace('/offline-workbench'); return; }
    if (response.status === 401 || response.status === 403) return location.replace('/portal');
    if (!response.ok) throw Error('Workspace unavailable');
    initial = await response.json();
    revision = initial.revision;
    record = await readDraft(initial.workshopId).catch(() => null);
    if (record?.pending) {
      const synced = await syncOfflineDraft().catch(() => false);
      if (!synced) {
        const canReview = record.scope === initial.offlineScope;
        notice('Your offline draft is still on this device. The online draft was left as it is.', 'info',
          ...(canReview ? [link('Review offline draft', '/offline-workbench')] : []),
          ...(initial.access.write && initial.state ? [action('Use offline draft', () => void recoverOfflineDraft())] : []),
          action('Export offline draft', () => exportJSON(fingerprint(record.draft), 'ida-lume-offline-draft.json')));
      } else {
        notice('Your offline draft is now in the quote editor.');
        timer = setTimeout(() => { if (!dirty) notice('', 'clear'); }, 3500);
      }
    } else if (!initial.access.write) {
      notice('Read and export only. Changes will not be saved.', 'info', link('Manage subscription', '/portal'));
    } else notice('', 'clear');
    lastSaved = initial.state ? fingerprint(initial.state) : null;
  }
  window.lumenCloud = {
    initial, offlineShell, canPublish: () => initial.access.write && !offlineShell && !interrupted && navigator.onLine,
    offlineControl: () => !offlineShell && initial.access.write && !window.chrome?.webview
      ? action(record ? 'Disable offline drafts' : 'Enable offline drafts', () => void toggleOffline()) : null,
    changed() { if (initial.access.write) { dirty = true; changeVersion++; } },
    save(state) {
      if (!initial.access.write) return Promise.resolve(true);
      const serialized = fingerprint(state);
      snapshotVersion = changeVersion;
      if (offlineShell || (!navigator.onLine && record) || (interrupted && record?.pending)) {
        interrupted = true;
        const writing = snapshotVersion;
        localWrites = localWrites.then(async () => {
          const saved = await persistLocal(JSON.parse(serialized));
          if (saved) dirty = changeVersion !== writing;
          else notice('Only quote drafts can be saved offline. Export a copy before closing.', 'error',
            action('Export unsaved copy', () => exportJSON(serialized, 'ida-lume-unsaved.json')));
          return saved;
        });
        return localWrites;
      }
      pending = serialized;
      return send();
    },
    get dirty() { return dirty; }
  };
  addEventListener('beforeunload', event => {
    if (dirty) { event.preventDefault(); event.returnValue = ''; }
  });
  addEventListener('online', () => {
    if (offlineShell || (interrupted && record?.pending)) offlineNotice('You’re back online. Reconnect to sync your draft.');
    else if (pending && dirty) void send();
  });
  await import('./workbench.js');
}

void start().catch(() => notice('Ida Lume could not load the workspace. Reload to try again.', 'error'));
