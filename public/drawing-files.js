const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const limit = 8 * 1024 * 1024;

export function drawingFiles(cloud, report) {
  const { initial } = cloud;
  let database;
  const opening = () => database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('lumen-quote-drawings:' + initial.workshopId, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('f');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = null; reject(request.error); };
  });
  async function local(mode, action) {
    const db = await opening();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('f', mode);
      const request = action(transaction.objectStore('f'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }
  const cached = key => local('readonly', store => store.get(key)).catch(() => null);
  const cache = (key, value) => local('readwrite', store => store.put(value, key));
  const route = key => '/api/drawings/' + encodeURIComponent(key);
  let queue = Promise.resolve();
  let warned = false;
  async function upload(key, file) {
    if (!initial.access.write || cloud.offlineShell || !navigator.onLine || !uuid.test(key) || file.shared) return;
    try {
      if (file.blob.size > limit) throw Error('Files over 8 MB stay on this device.');
      const response = await fetch(route(key), {
        method: 'PUT', body: file.blob, signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/octet-stream', 'X-Drawing-Name': encodeURIComponent(file.name), 'X-CSRF': initial.csrf }
      });
      if (!response.ok) throw Error(response.status === 413 ? 'Shared drawing storage limit reached.' : 'Drawing sharing is temporarily unavailable.');
      await cache(key, { ...file, shared: true }).catch(() => {});
    } catch (error) {
      if (!warned) { warned = true; report(error.message + ' Keep a copy of the original file.'); }
    }
  }
  function syncLocal() {
    if (!initial.access.write || cloud.offlineShell || !navigator.onLine) return;
    queue = queue.then(async () => {
      const keys = await local('readonly', store => store.getAllKeys()).catch(() => []);
      for (const key of keys) {
        const file = await cached(key);
        if (file?.blob) await upload(key, file);
      }
    });
  }
  if (initial.workshopId && !cloud.offlineShell) {
    addEventListener('online', syncLocal);
    syncLocal();
  }
  return {
    async put(key, file) {
      if (!initial.workshopId) return;
      const stored = await cache(key, file).then(() => true, () => false);
      queue = queue.then(() => upload(key, file));
      if (!stored) {
        report('This browser could not save a local copy of the drawing. Keep the original file.');
        await queue;
      }
    },
    async get(key) {
      if (!key || !initial.workshopId) return null;
      const localFile = await cached(key);
      if (localFile?.blob || cloud.offlineShell || !uuid.test(key)) return localFile;
      try {
        const response = await fetch(route(key), { signal: AbortSignal.timeout(10000) });
        if (!response.ok) return null;
        const file = { name: decodeURIComponent(response.headers.get('x-drawing-name')), blob: await response.blob(), shared: true };
        await cache(key, file).catch(() => {});
        return file;
      } catch { return null; }
    }
  };
}
