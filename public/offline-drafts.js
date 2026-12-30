let opening;
function drafts() {
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('ida-lume-offline-drafts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'workshopId' }).createIndex('scope', 'scope', { unique: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = undefined; reject(request.error); };
  });
}

async function read(key, byScope = false) {
  if (!key) return null;
  const database = await drafts();
  return new Promise((resolve, reject) => {
    const store = database.transaction('drafts').objectStore('drafts');
    const request = (byScope ? store.index('scope') : store).get(key);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

export const readDraft = workshopId => read(workshopId);

export function fingerprint(value) {
  return JSON.stringify(value, (key, child) => child && typeof child === 'object' && !Array.isArray(child)
    ? Object.fromEntries(Object.keys(child).sort().map(name => [name, child[name]])) : child);
}

export async function readOfflineDraft() {
  const scope = document.cookie.match(/(?:^|;\s*)lumen_offline_scope=([a-f0-9]{64})(?:;|$)/)?.[1];
  const record = await read(scope, true);
  return record && record.until > Date.now() ? record : null;
}

export async function storeDraft(record, previous) {
  const database = await drafts();
  const key = record?.workshopId ?? previous.workshopId;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    const store = transaction.objectStore('drafts');
    const existing = store.get(key);
    const stamp = crypto.randomUUID();
    existing.onsuccess = () => {
      if (existing.result?.stamp !== previous?.stamp) return transaction.abort();
      if (record) store.put({ ...record, stamp });
      else store.delete(key);
    };
    transaction.oncomplete = () => resolve(record ? { ...record, stamp } : null);
    transaction.onabort = () => reject(transaction.error || Error('Another tab changed this offline draft.'));
  });
}

export function draftSnapshot(initial, state) {
  const set = {};
  for (const property of ['machine','currency','lang','units','theme','taxName','operatorHr','attend',
    'designHr','bendRate','matMk','procMk','scrap','minCharge','gst','rush','minMargin','deliveryDefault','discounts','quoteValid']) {
    if (state.set[property] !== undefined) set[property] = state.set[property];
  }
  const draft = state.draft?.status === 'Draft' ? state.draft : null;
  return { workshopId: initial.workshopId, scope: initial.offlineScope, until: initial.offlineUntil,
    base: fingerprint(state.draft), set, mats: state.mats, cats: state.cats, draft, pending: false };
}
