// Shared Cloudflare D1 API storage (when served over http/https) with IndexedDB fallback for local file:// mode
const DB_NAME = 'npl2027_permanent_db';
const DB_VERSION = 1;
const STORE_REG = 'registrations';
const STORE_META = 'meta';
const LS_FALLBACK_KEY = 'npl2027_registrations_fallback_v1';
const LS_SYNC_PING_KEY = 'npl2027_sync_ping_v1';
const SYNC_CHANNEL_NAME = 'npl2027_sync_channel';
const ADMIN_TOKEN_KEY = 'npl2027_admin_token';

const NPLStorage = (() => {
  let dbPromise = null;
  const listeners = new Set();
  let broadcastChannel = null;

  function isRemoteMode() {
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  function getAdminToken() {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  }

  function setAdminToken(token) {
    if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  }

  function clearAdminToken() {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }

  async function apiFetch(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.auth) {
      const token = getAdminToken();
      if (!token) {
        const err = new Error('Admin authentication required.');
        err.status = 401;
        throw err;
      }
      headers['Authorization'] = `Bearer ${token}`;
    }
    const resp = await fetch(path, { ...options, headers });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      if (resp.status === 401 && options.auth) {
        clearAdminToken();
      }
      const err = new Error(data.error || `Request failed (${resp.status})`);
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  if (typeof BroadcastChannel === 'function') {
    try {
      broadcastChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      broadcastChannel.onmessage = (event) => {
        notifyLocalListeners(event.data || { type: 'sync' });
      };
    } catch {
      broadcastChannel = null;
    }
  }

  window.addEventListener('storage', (event) => {
    if (event.key === LS_SYNC_PING_KEY && event.newValue) {
      try {
        notifyLocalListeners(JSON.parse(event.newValue));
      } catch {
        notifyLocalListeners({ type: 'sync' });
      }
    }
  });

  function notifyLocalListeners(detail) {
    listeners.forEach((cb) => {
      try {
        cb(detail);
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  function emitSync(type, regId = null) {
    const payload = { type, regId, ts: Date.now() };
    notifyLocalListeners(payload);
    if (broadcastChannel) {
      try {
        broadcastChannel.postMessage(payload);
      } catch {
        // Ignore
      }
    }
    try {
      localStorage.setItem(LS_SYNC_PING_KEY, JSON.stringify(payload));
    } catch {
      // Ignore
    }
  }

  function subscribe(callback) {
    if (typeof callback !== 'function') return () => {};
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  function requestPersistence() {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_REG)) {
          db.createObjectStore(STORE_REG, { keyPath: 'regId' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        requestPersistence();
        resolve(req.result);
      };
      req.onerror = () => reject(req.error || new Error('Failed to open database'));
    });
    return dbPromise;
  }

  function readFallback() {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (!raw) return { lastSeq: 0, registrations: [] };
      const parsed = JSON.parse(raw);
      return {
        lastSeq: Number(parsed.lastSeq) || 0,
        registrations: Array.isArray(parsed.registrations) ? parsed.registrations : [],
      };
    } catch {
      return { lastSeq: 0, registrations: [] };
    }
  }

  function writeFallback(data) {
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
    } catch {
      // Ignore
    }
  }

  async function localGetAll() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_REG, 'readonly');
        const req = tx.objectStore(STORE_REG).getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          resolve(rows);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      const fb = readFallback();
      return fb.registrations.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
  }

  async function localNextRegId() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_META, 'readwrite');
        const store = tx.objectStore(STORE_META);
        const getReq = store.get('lastSeq');
        let nextId = null;
        getReq.onsuccess = () => {
          const current = getReq.result ? Number(getReq.result.value) || 0 : 0;
          const next = current + 1;
          nextId = `NPL2027-${String(next).padStart(3, '0')}`;
          store.put({ key: 'lastSeq', value: next });
        };
        getReq.onerror = () => reject(getReq.error);
        tx.oncomplete = () => resolve(nextId);
        tx.onerror = () => reject(tx.error || new Error('Failed to generate Reg ID'));
      });
    } catch {
      const fb = readFallback();
      const next = fb.lastSeq + 1;
      fb.lastSeq = next;
      writeFallback(fb);
      return `NPL2027-${String(next).padStart(3, '0')}`;
    }
  }

  async function localSave(record, options = {}) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_REG, 'readwrite');
        tx.objectStore(STORE_REG).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed to save registration'));
      });
    } catch {
      const fb = readFallback();
      const idx = fb.registrations.findIndex((r) => r.regId === record.regId);
      if (idx >= 0) fb.registrations[idx] = record;
      else fb.registrations.unshift(record);
      writeFallback(fb);
    }
    if (!options.silent) {
      emitSync(options.eventType || 'registered', record.regId);
    }
  }

  // ==================== PUBLIC & ADMIN UNIFIED API ====================
  async function adminLogin(username, password) {
    if (isRemoteMode()) {
      const res = await apiFetch('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAdminToken(res.token);
      return true;
    }
    return false; // Handled by local SHA-256 check in app.js on file://
  }

  async function getPublicStats() {
    if (isRemoteMode()) {
      const res = await apiFetch('/api/stats');
      return { activeCount: Number(res.activeCount) || 0, maxPlayers: res.maxPlayers || 300, isFull: res.isFull || false };
    }
    const rows = await localGetAll();
    const activeCount = rows.filter((r) => r.status !== 'Rejected').length;
    return { activeCount, maxPlayers: 300, isFull: activeCount >= 300 };
  }

  async function createPublicRegistration(payload) {
    if (isRemoteMode()) {
      const res = await apiFetch('/api/registrations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      emitSync('registered', res.registration?.regId || null);
      return res.registration;
    }
    const regId = await localNextRegId();
    const record = { ...payload, regId, status: 'Pending', createdAt: new Date().toISOString() };
    await localSave(record, { eventType: 'registered' });
    return record;
  }

  async function markWhatsappSent(regId) {
    if (isRemoteMode()) {
      await apiFetch(`/api/registrations/${encodeURIComponent(regId)}/whatsapp`, { method: 'POST' });
      emitSync('updated', regId);
      return;
    }
    await updateRegistration(regId, {
      whatsappSent: true,
      whatsappSentAt: new Date().toISOString(),
    });
  }

  async function getAllRegistrations() {
    if (isRemoteMode()) {
      const res = await apiFetch('/api/registrations', { auth: true });
      return Array.isArray(res.registrations) ? res.registrations : [];
    }
    return localGetAll();
  }

  async function getRegistrationById(regId) {
    if (isRemoteMode()) {
      const res = await apiFetch(`/api/registrations/${encodeURIComponent(regId)}`, { auth: true });
      return res.registration || null;
    }
    const all = await localGetAll();
    return all.find((r) => r.regId === regId) || null;
  }

  async function adminCreateRegistration(payload) {
    if (isRemoteMode()) {
      const res = await apiFetch('/api/admin/registrations', {
        method: 'POST',
        auth: true,
        body: JSON.stringify(payload),
      });
      emitSync('registered', res.registration?.regId || null);
      return res.registration;
    }
    const regId = await localNextRegId();
    const record = {
      ...payload,
      regId,
      addedByAdmin: true,
      createdAt: new Date().toISOString(),
    };
    await localSave(record, { eventType: 'registered' });
    return record;
  }

  async function updateRegistration(regId, patch) {
    if (isRemoteMode()) {
      const res = await apiFetch(`/api/registrations/${encodeURIComponent(regId)}`, {
        method: 'PATCH',
        auth: true,
        body: JSON.stringify(patch),
      });
      emitSync('updated', regId);
      return res.registration;
    }
    const all = await localGetAll();
    const target = all.find((r) => r.regId === regId);
    if (!target) return null;
    const updated = { ...target, ...patch, updatedAt: new Date().toISOString() };
    await localSave(updated, { eventType: 'updated' });
    return updated;
  }

  async function deleteRegistration(regId) {
    if (isRemoteMode()) {
      await apiFetch(`/api/registrations/${encodeURIComponent(regId)}`, {
        method: 'DELETE',
        auth: true,
      });
      emitSync('deleted', regId);
      return;
    }
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_REG, 'readwrite');
        tx.objectStore(STORE_REG).delete(regId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      const fb = readFallback();
      fb.registrations = fb.registrations.filter((r) => r.regId !== regId);
      writeFallback(fb);
    }
    emitSync('deleted', regId);
  }

  async function exportBackup() {
    let registrations;
    if (isRemoteMode()) {
      const res = await apiFetch('/api/registrations?full=1', { auth: true });
      registrations = Array.isArray(res.registrations) ? res.registrations : [];
    } else {
      registrations = await localGetAll();
    }
    return {
      app: 'NPL-2027-KINWAT',
      exportedAt: new Date().toISOString(),
      count: registrations.length,
      registrations,
    };
  }

  async function importBackup(payload) {
    if (!payload || !Array.isArray(payload.registrations)) {
      throw new Error('Invalid backup file format.');
    }
    if (isRemoteMode()) {
      const res = await apiFetch('/api/admin/import', {
        method: 'POST',
        auth: true,
        body: JSON.stringify({ registrations: payload.registrations }),
      });
      emitSync('imported');
      return Number(res.imported) || 0;
    }
    let imported = 0;
    let maxSeq = 0;
    for (const item of payload.registrations) {
      if (!item || !item.regId || !item.fullName) continue;
      await localSave(item, { silent: true });
      imported += 1;
      const m = String(item.regId).match(/NPL2027-(\d+)/);
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
    }
    try {
      const db = await openDb();
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_META, 'readwrite');
        const store = tx.objectStore(STORE_META);
        const req = store.get('lastSeq');
        req.onsuccess = () => {
          const cur = req.result ? Number(req.result.value) || 0 : 0;
          if (maxSeq > cur) store.put({ key: 'lastSeq', value: maxSeq });
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore
    }
    emitSync('imported');
    return imported;
  }

  return {
    isRemoteMode,
    getAdminToken,
    clearAdminToken,
    adminLogin,
    getPublicStats,
    createPublicRegistration,
    markWhatsappSent,
    getAllRegistrations,
    getRegistrationById,
    adminCreateRegistration,
    updateRegistration,
    deleteRegistration,
    exportBackup,
    importBackup,
    subscribe,
  };
})();
