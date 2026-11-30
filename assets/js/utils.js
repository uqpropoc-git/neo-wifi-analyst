/**
 * NEO WiFi Analyst - Utility & Translation Module
 */

const I18N = {
  id: {
    nav_dashboard: 'Dashboard',
    nav_scanner: 'WiFi Scanner',
    nav_networks: 'Networks',
    nav_channels: 'Channel Analysis',
    nav_recommendations: 'Recommendations',
    nav_device: 'Device Info',
    nav_history: 'Scan History',
    nav_reports: 'Reports',
    nav_settings: 'Settings',
    nav_about: 'About',
    err_no_scanner: 'Perangkat/browser ini tidak memberikan akses langsung untuk WiFi scanning. Gunakan NEO WiFi Scanner pada perangkat yang mendukung scanning atau import hasil scan.',
    err_offline: 'Server tidak dapat dihubungi. Data disimpan secara lokal.',
    err_no_network: 'Tidak ditemukan jaringan WiFi.',
    err_api: 'Terjadi masalah komunikasi dengan server.'
  },
  en: {
    nav_dashboard: 'Dashboard',
    nav_scanner: 'WiFi Scanner',
    nav_networks: 'Networks',
    nav_channels: 'Channel Analysis',
    nav_recommendations: 'Recommendations',
    nav_device: 'Device Info',
    nav_history: 'Scan History',
    nav_reports: 'Reports',
    nav_settings: 'Settings',
    nav_about: 'About',
    err_no_scanner: 'This device/browser does not provide direct access for passive WiFi scanning. Use NEO WiFi Scanner on a supported device or import scan results.',
    err_offline: 'Server unreachable. Data has been saved locally.',
    err_no_network: 'No WiFi networks detected.',
    err_api: 'Communication error with backend server.'
  }
};

function t(key, lang = 'id') {
  return (I18N[lang] && I18N[lang][key]) || I18N.id[key] || key;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return 'N/A';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateId(prefix = 'ID') {
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString().slice(-6)}-${rand}`;
}

function formatDateTime(isoString) {
  if (!isoString) return { date: '-', time: '-', full: '-' };
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return { date: isoString, time: '-', full: isoString };
  const date = d.toLocaleDateString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const time = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return { date, time, full: `${date} ${time}` };
}

function showToast(message, durationMs = 3500) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, durationMs);
}

function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}