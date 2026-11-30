/**
 * NEO WiFi Analyst - Google Apps Script REST Client
 * Menggunakan CORS-safe text/plain JSON payload agar tidak terblokir preflight OPTIONS.
 */

const ApiClient = (() => {
  function resolveCredentials(settings) {
    const url = (settings.apiUrl && settings.apiUrl.trim()) || APP_CONFIG.API_URL;
    const token = (settings.apiToken && settings.apiToken.trim()) || APP_CONFIG.API_TOKEN;
    const isConfigured = url && url.startsWith('https://script.google.com/');
    return { url, token, isConfigured };
  }

  async function requestGet(action, params = {}, settings = {}) {
    const { url, token, isConfigured } = resolveCredentials(settings);
    if (!isConfigured) {
      return { success: false, offline: true, error: 'URL Google Apps Script belum dikonfigurasi.' };
    }

    const query = new URLSearchParams({ action, token, ...params });
    try {
      const res = await fetch(`${url}?${query.toString()}`, { method: 'GET' });
      return await res.json();
    } catch (err) {
      console.error('API GET error:', err);
      return { success: false, offline: true, error: t('err_offline', settings.language) };
    }
  }

  async function requestPost(action, payload = {}, settings = {}) {
    const { url, token, isConfigured } = resolveCredentials(settings);
    if (!isConfigured) {
      return { success: false, offline: true, error: 'URL Google Apps Script belum dikonfigurasi.' };
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          token,
          timestamp: new Date().toISOString(),
          ...payload
        })
      });
      return await res.json();
    } catch (err) {
      console.error('API POST error:', err);
      return { success: false, offline: true, error: t('err_offline', settings.language) };
    }
  }

  return {
    resolveCredentials,
    ping: (settings) => requestGet('ping', {}, settings),
    getScans: (settings) => requestGet('getScans', {}, settings),
    getScan: (id, settings) => requestGet('getScan', { id }, settings),
    saveScan: (scan, networks, device, settings) =>
      requestPost('saveScan', { scan, networks, device }, settings),
    deleteScan: (id, settings) => requestPost('deleteScan', { id }, settings),
    saveReport: (report, settings) => requestPost('saveReport', { report }, settings),
    getReports: (settings) => requestGet('getReports', {}, settings),
    saveSettings: (newSettings, settings) =>
      requestPost('saveSettings', { settings: newSettings }, settings)
  };
})();