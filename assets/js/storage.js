/**
 * NEO WiFi Analyst - IndexedDB Offline Storage Manager
 * Menyimpan scan results, scan history, settings, last scan, dan offline reports.
 */

const StorageManager = (() => {
  const DB_NAME = 'NeoWifiAnalystDB';
  const DB_VERSION = 1;
  let dbInstance = null;

  function openDB() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('scans')) {
          db.createObjectStore('scans', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('reports')) {
          db.createObjectStore('reports', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv', { keyPath: 'key' });
        }
      };

      request.onsuccess = (e) => {
        dbInstance = e.target.result;
        resolve(dbInstance);
      };

      request.onerror = (e) => {
        console.error('IndexedDB error:', e.target.error);
        reject(e.target.error);
      };
    });
  }

  async function putItem(storeName, value) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getItem(storeName, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllItems(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteItem(storeName, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  return {
    async saveScanRecord(scanRecord) {
      await putItem('scans', scanRecord);
      await putItem('kv', { key: 'lastScan', value: scanRecord });
    },
    async getLastScan() {
      const row = await getItem('kv', 'lastScan');
      return row ? row.value : null;
    },
    async getAllScans() {
      const items = await getAllItems('scans');
      return items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    },
    async getScanById(id) {
      return getItem('scans', id);
    },
    async deleteScan(id) {
      return deleteItem('scans', id);
    },
    async saveReport(report) {
      return putItem('reports', report);
    },
    async getAllReports() {
      const items = await getAllItems('reports');
      return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },
    async saveSettings(settings) {
      return putItem('kv', { key: 'settings', value: settings });
    },
    async getSettings() {
      const row = await getItem('kv', 'settings');
      return row ? { ...APP_CONFIG.DEFAULT_SETTINGS, ...row.value } : { ...APP_CONFIG.DEFAULT_SETTINGS };
    },
    async getOrCreateDeviceId() {
      const row = await getItem('kv', 'deviceId');
      if (row && row.value) return row.value;
      const newId = generateId('DEV');
      await putItem('kv', { key: 'deviceId', value: newId });
      return newId;
    }
  };
})();