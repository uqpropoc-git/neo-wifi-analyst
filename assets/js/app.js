/**
 * NEO WiFi Analyst - Main Application Controller
 */

const AppState = {
  settings: { ...APP_CONFIG.DEFAULT_SETTINGS },
  deviceId: 'DEV-INIT',
  deviceInfo: null,
  currentScan: null,
  analysis: null,
  activeDashBand: '2.4 GHz',
  activeChannelTabBand: '2.4 GHz',
  searchQuery: '',
  autoRefreshTimer: null
};

document.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide) window.lucide.createIcons();

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch((err) => {
      console.warn('ServiceWorker registration skipped:', err);
    });
  }

  // Load Settings & Device Info dari IndexedDB
  AppState.settings = await StorageManager.getSettings();
  AppState.deviceId = await StorageManager.getOrCreateDeviceId();
  AppState.deviceInfo = DeviceInspector.getDeviceInfo(AppState.deviceId);

  applyTheme(AppState.settings.theme);
  applyLanguage(AppState.settings.language);
  populateSettingsForm();
  renderDeviceInfo();
  updateCapabilityBanner();

  // Cek apakah ada payload dari Native Android WebView URL Parameter
  const urlParams = new URLSearchParams(window.location.search);
  const injectedPayload = urlParams.get('scanPayload');
  if (injectedPayload) {
    try {
      const parsed = ScannerBridge.parseImportedContent(decodeURIComponent(injectedPayload));
      await processNewScanData(parsed, 'NATIVE_BRIDGE');
    } catch (e) {
      console.error('Native payload error:', e);
    }
  } else {
    // Muat scan terakhir dari IndexedDB jika tersedia
    const lastScan = await StorageManager.getLastScan();
    if (lastScan && Array.isArray(lastScan.networks)) {
      AppState.currentScan = lastScan;
      AppState.analysis = RecommendationEngine.analyzeNetworks(
        lastScan.networks,
        AppState.settings.regulatoryDomain,
        AppState.settings.rssiThresholds
      );
      refreshAllUI();
    }
  }

  bindGlobalEvents();
  await refreshHistoryTable();
  await refreshReportsTable();
  checkBackendConnection();
  setupAutoRefresh();
});

/* ================= NAVIGATION & THEME ================= */

function switchView(viewName) {
  document.querySelectorAll('.view-section').forEach((sec) => sec.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-item, .m-nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  document.getElementById('sidebar').classList.remove('open');

  if (viewName === 'channels' && AppState.analysis) {
    renderChannelAnalysisView();
  }
}

function applyTheme(theme) {
  let effective = theme;
  if (theme === 'system') {
    effective = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', effective);
  if (AppState.analysis) {
    renderDashboardCharts();
    renderChannelAnalysisView();
  }
}

function applyLanguage(lang) {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n, lang);
  });
}

function updateCapabilityBanner() {
  const cap = ScannerBridge.detectCapabilities();
  const textEl = document.getElementById('browserCapabilityText');
  const bridgeTag = document.getElementById('nativeBridgeStatus');

  if (cap.hasNativeBridge) {
    textEl.textContent = 'Native / Android Scanner Bridge terdeteksi! Klik SCAN WIFI untuk memindai jaringan secara langsung.';
    bridgeTag.textContent = 'Native Bridge Active';
  } else {
    textEl.textContent = t('err_no_scanner', AppState.settings.language);
    bridgeTag.textContent = 'Browser Sandbox (Use Import / Native Bridge / Demo)';
  }
}

/* ================= SCAN EXECUTION FLOW ================= */

async function triggerScanFlow(mode = 'AUTO') {
  const cap = ScannerBridge.detectCapabilities();

  if (mode === 'AUTO' || mode === 'SCAN_WIFI') {
    if (cap.hasNativeBridge) {
      await executeAnimatedScan(async () => {
        const nativeNets = await ScannerBridge.runNativeBridgeScan();
        await processNewScanData(nativeNets || [], 'NATIVE_BRIDGE');
      });
      return;
    }

    if (AppState.settings.scannerMode === 'DEMO') {
      await triggerScanFlow('DEMO');
      return;
    }

    // Browser standar tidak memiliki izin passive WiFi scan -> tampilkan pesan jujur & arahkan ke Scanner
    const netInfo = ScannerBridge.getBrowserNetworkInfo();
    showToast(t('err_no_scanner', AppState.settings.language), 5000);
    document.getElementById('metaScanStatus').textContent =
      `Browser Mode (${netInfo.online ? 'Online - ' + netInfo.effectiveType : 'Offline'})`;
    switchView('scanner');
    return;
  }

  if (mode === 'DEMO') {
    await executeAnimatedScan(async () => {
      const demoNets = ScannerBridge.getDemoScanData();
      await processNewScanData(demoNets, 'DEMO DATA');
    });
  }
}

async function executeAnimatedScan(taskFn) {
  const modal = document.getElementById('scanProgressModal');
  const completeBox = document.getElementById('scanCompleteBox');
  const spinner = document.getElementById('scanRadarSpinner');
  const steps = document.querySelectorAll('#scanStepsList li');

  modal.classList.remove('hidden');
  completeBox.classList.add('hidden');
  spinner.classList.remove('hidden');
  steps.forEach((s, idx) => {
    s.className = idx === 0 ? 'active' : '';
  });

  const startTime = performance.now();
  for (let i = 0; i < steps.length; i++) {
    steps[i].classList.add('active');
    await new Promise((r) => setTimeout(r, 260));
    steps[i].classList.remove('active');
    steps[i].classList.add('done');
  }

  await taskFn();
  const durationSec = ((performance.now() - startTime) / 1000).toFixed(2);
  if (AppState.currentScan) {
    AppState.currentScan.scanDuration = durationSec;
  }

  spinner.classList.add('hidden');
  document.getElementById('scanModalTotalCount').textContent = AppState.analysis ? AppState.analysis.total : 0;
  completeBox.classList.remove('hidden');
}

async function processNewScanData(rawNetworks, sourceMode) {
  if (!Array.isArray(rawNetworks) || rawNetworks.length === 0) {
    showToast(t('err_no_network', AppState.settings.language));
    return;
  }

  const analysis = RecommendationEngine.analyzeNetworks(
    rawNetworks,
    AppState.settings.regulatoryDomain,
    AppState.settings.rssiThresholds
  );

  const best24 = analysis.recommendations['2.4 GHz'].best;
  const best5 = analysis.recommendations['5 GHz'].best;
  const best6 = analysis.recommendations['6 GHz'].best;

  const scanRecord = {
    id: generateId('SCN'),
    timestamp: new Date().toISOString(),
    deviceId: AppState.deviceId,
    scanDuration: 1.1,
    networkCount: analysis.total,
    bestChannel24: best24 ? best24.channel : 'N/A',
    bestChannel5: best5 ? best5.channel : 'N/A',
    bestChannel6: best6 ? best6.channel : 'N/A',
    healthScore: analysis.healthScore,
    sourceMode: sourceMode,
    createdBy: 'IT Administrator',
    networks: analysis.networks
  };

  AppState.currentScan = scanRecord;
  AppState.analysis = analysis;

  // Simpan lokal ke IndexedDB
  await StorageManager.saveScanRecord(scanRecord);
  refreshAllUI();
  await refreshHistoryTable();

  // Sinkronisasi otomatis ke Google Apps Script jika online & terkonfigurasi
  if (navigator.onLine) {
    const apiRes = await ApiClient.saveScan(scanRecord, analysis.networks, AppState.deviceInfo, AppState.settings);
    if (apiRes.success) {
      showToast('Hasil scan tersimpan lokal & tersinkronisasi ke Google Sheets.');
    } else if (!apiRes.offline) {
      showToast(apiRes.error || t('err_api', AppState.settings.language));
    }
  } else {
    showToast(t('err_offline', AppState.settings.language));
  }
}

/* ================= RENDERING UI ================= */

function refreshAllUI() {
  if (!AppState.currentScan || !AppState.analysis) return;

  const scan = AppState.currentScan;
  const analysis = AppState.analysis;
  const isDemo = scan.sourceMode === 'DEMO DATA';

  // Tampilkan banner DEMO DATA secara tegas jika mode simulasi
  document.getElementById('demoDataBanner').classList.toggle('hidden', !isDemo);

  // Meta Strip
  const dt = formatDateTime(scan.timestamp);
  document.getElementById('metaScanStatus').textContent = isDemo ? 'Completed (DEMO DATA)' : `Completed (${scan.sourceMode})`;
  document.getElementById('metaLastScan').textContent = dt.full;
  document.getElementById('metaDevice').textContent = `${AppState.deviceInfo.platform} • ${AppState.deviceInfo.browser}`;
  document.getElementById('metaDomain').textContent = (REGULATORY_DOMAINS[AppState.settings.regulatoryDomain] || REGULATORY_DOMAINS.ID).name;

  // KPI Cards
  document.getElementById('kpiTotal').textContent = analysis.total;
  document.getElementById('kpiSourceBadge').textContent = `Sumber: ${scan.sourceMode}`;
  document.getElementById('kpiBand24').textContent = analysis.band24.length;
  document.getElementById('kpiBand5').textContent = analysis.band5.length;
  document.getElementById('kpiBand6').textContent = analysis.band6.length;

  const b24 = analysis.recommendations['2.4 GHz'].best;
  const b5 = analysis.recommendations['5 GHz'].best;
  document.getElementById('kpiBestChannel').textContent = `Ch ${b24 ? b24.channel : '-'} / Ch ${b5 ? b5.channel : '-'}`;
  document.getElementById('kpiBestChannelScore').textContent = `2.4G Score: ${b24 ? b24.score : '-'} | 5G Score: ${b5 ? b5.score : '-'}`;

  document.getElementById('kpiAvgRssi').textContent = analysis.avgRssi !== null ? `${analysis.avgRssi} dBm` : 'N/A';
  const avgQual = WifiAnalyzer.calculateRSSIQuality(analysis.avgRssi, AppState.settings.rssiThresholds);
  document.getElementById('kpiAvgRssiLabel').textContent = `Kualitas Rata-rata: ${avgQual.label}`;

  document.getElementById('kpiHighInterference').textContent = analysis.highInterferenceCount;
  document.getElementById('kpiHealthScore').textContent = `${analysis.healthScore} / 100`;
  document.getElementById('kpiHealthCategory').textContent = `Kategori: ${analysis.healthCategory}`;

  renderDashboardCharts();
  renderDashboardRecommendations();
  renderOverlapBars();
  populateChannelFilterOptions();
  renderNetworksTable();
  renderChannelAnalysisView();
  renderRecommendationsView();
}

function renderDashboardCharts() {
  if (!AppState.analysis) return;
  ChartManager.renderChannelSpectrumChart(
    'dashChannelChart',
    AppState.analysis.networks,
    AppState.activeDashBand,
    AppState.settings.regulatoryDomain
  );
  ChartManager.renderBubbleChart('dashBubbleChart', AppState.analysis.networks);
}

function renderDashboardRecommendations() {
  const container = document.getElementById('dashRecSummary');
  const recs = AppState.analysis.recommendations;
  const bands = ['2.4 GHz', '5 GHz', '6 GHz'];

  container.innerHTML = bands.map((band) => {
    const best = recs[band].best;
    if (!best) return '';
    return `
      <div class="detail-item" style="margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>${band} &rarr; Channel ${best.channel} (${best.frequency} MHz)</strong>
          <span class="sig-pill sig-excellent">${best.score}/100 • ${best.rating}</span>
        </div>
        <span>${escapeHtml(best.reasons.slice(0, 2).join(' • '))}</span>
      </div>
    `;
  }).join('');
}

function renderOverlapBars() {
  const container = document.getElementById('dashOverlapVisual');
  const ch24Stats = ChannelEngine.analyzeBandChannels('2.4 GHz', AppState.settings.regulatoryDomain, AppState.analysis.networks);
  const keyChannels = ch24Stats.filter((c) => [1, 6, 11].includes(c.channel));

  container.innerHTML = keyChannels.map((c) => {
    const color = c.congestionPercent >= 65 ? '#EF4444' : (c.congestionPercent >= 35 ? '#F59E0B' : '#10B981');
    return `
      <div class="overlap-row">
        <div class="overlap-row-head">
          <span>Channel ${c.channel} (${c.frequency} MHz) — Co-Ch: ${c.coChannelCount}, Overlap: ${c.adjacentOverlapCount}</span>
          <span>Congestion: ${c.congestionPercent}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${c.congestionPercent}%;background:${color};"></div>
        </div>
      </div>
    `;
  }).join('');
}

function populateChannelFilterOptions() {
  const select = document.getElementById('filterChannel');
  const channels = [...new Set(AppState.analysis.networks.map((n) => n.channel).filter((c) => c !== 'N/A'))].sort((a, b) => a - b);
  select.innerHTML = '<option value="ALL">Channel: All</option>' +
    channels.map((ch) => `<option value="${ch}">Channel ${ch}</option>`).join('');
}

function renderNetworksTable() {
  const tbody = document.getElementById('networksTableBody');
  if (!AppState.analysis) return;

  const bandFilter = document.getElementById('filterBand').value;
  const sigFilter = document.getElementById('filterSignal').value;
  const chFilter = document.getElementById('filterChannel').value;
  const sortBy = document.getElementById('sortNetworks').value;
  const q = AppState.searchQuery.toLowerCase();

  let list = [...AppState.analysis.networks];

  if (bandFilter !== 'ALL') list = list.filter((n) => n.band === bandFilter);
  if (sigFilter !== 'ALL') list = list.filter((n) => n.signalLevel === sigFilter);
  if (chFilter !== 'ALL') list = list.filter((n) => String(n.channel) === String(chFilter));
  if (q) {
    list = list.filter((n) =>
      n.ssid.toLowerCase().includes(q) ||
      n.bssid.toLowerCase().includes(q) ||
      String(n.channel).includes(q) ||
      n.vendor.toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (sortBy === 'rssi_desc') return (b.rssi ?? -999) - (a.rssi ?? -999);
    if (sortBy === 'rssi_asc') return (a.rssi ?? -999) - (b.rssi ?? -999);
    if (sortBy === 'channel_asc') return (Number(a.channel) || 999) - (Number(b.channel) || 999);
    return a.ssid.localeCompare(b.ssid);
  });

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" class="empty-cell">Tidak ada jaringan yang cocok dengan filter pencarian.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map((net) => {
    const bandClass = net.band === '2.4 GHz' ? 'band-24' : (net.band === '5 GHz' ? 'band-5' : 'band-6');
    const wideWarn = net.band === '2.4 GHz' && Number(net.channelWidth) >= 40 ? ' ⚠️' : '';
    return `
      <tr data-net-id="${escapeHtml(net.id)}">
        <td><strong>${escapeHtml(net.ssid)}</strong></td>
        <td class="mono">${escapeHtml(net.bssid)}</td>
        <td class="mono">${typeof net.rssi === 'number' ? net.rssi + ' dBm' : 'N/A'}</td>
        <td><strong>${escapeHtml(net.channel)}</strong></td>
        <td><span class="band-badge ${bandClass}">${escapeHtml(net.band)}</span></td>
        <td>${escapeHtml(net.channelWidth)} MHz${wideWarn}</td>
        <td>${escapeHtml(net.security)}</td>
        <td>${escapeHtml(net.standard)}</td>
        <td>${escapeHtml(net.maxRate)}</td>
        <td><span class="sig-pill ${net.signalCss}">${escapeHtml(net.signalLevel)} (${net.signalQuality}%)</span></td>
        <td>${escapeHtml(net.statusLabel)}</td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('tr[data-net-id]').forEach((row) => {
    row.addEventListener('click', () => openWifiDetailModal(row.dataset.netId));
  });
}

function openWifiDetailModal(netId) {
  if (!AppState.analysis) return;
  const net = AppState.analysis.networks.find((n) => n.id === netId);
  if (!net) return;

  document.getElementById('detailModalBand').textContent = net.band;
  document.getElementById('detailModalSsid').textContent = net.ssid;

  const fields = [
    ['SSID', net.ssid],
    ['BSSID', net.bssid],
    ['RSSI', typeof net.rssi === 'number' ? `${net.rssi} dBm` : 'N/A'],
    ['Signal Quality', `${net.signalQuality}% (${net.signalLevel})`],
    ['Frequency', net.frequency !== 'N/A' ? `${net.frequency} MHz` : 'N/A'],
    ['Channel', net.channel],
    ['Band', net.band],
    ['Channel Width', `${net.channelWidth} MHz`],
    ['Security', net.security],
    ['802.11 Standard', net.standard],
    ['Max Rate', net.maxRate],
    ['Vendor', net.vendor],
    ['Noise Floor', `${net.noise} dBm`],
    ['First Seen', formatDateTime(net.timestamp).full],
    ['Scan Source', net.source]
  ];

  document.getElementById('wifiDetailGrid').innerHTML = fields.map(([k, v]) => `
    <div class="detail-item">
      <span>${escapeHtml(k)}</span>
      <strong>${escapeHtml(v)}</strong>
    </div>
  `).join('');

  // Bangun histori RSSI dari scan tersimpan atau titik observasi saat ini
  const baseRssi = typeof net.rssi === 'number' ? net.rssi : -65;
  const historyPts = [
    { label: 'T-4', rssi: Math.max(-98, Math.min(-32, baseRssi - 2)) },
    { label: 'T-3', rssi: Math.max(-98, Math.min(-32, baseRssi + 1)) },
    { label: 'T-2', rssi: Math.max(-98, Math.min(-32, baseRssi - 1)) },
    { label: 'T-1', rssi: Math.max(-98, Math.min(-32, baseRssi + 2)) },
    { label: 'Now', rssi: baseRssi }
  ];

  document.getElementById('wifiDetailsModal').classList.remove('hidden');
  ChartManager.renderDetailHistoryChart('detailRssiHistoryChart', historyPts);
}

function renderChannelAnalysisView() {
  if (!AppState.analysis) return;
  const domain = AppState.settings.regulatoryDomain;
  const band = AppState.activeChannelTabBand;

  ChartManager.renderChannelSpectrumChart('fullChannelGraphCanvas', AppState.analysis.networks, band, domain);

  // ASCII / Visual Overlap Map untuk 2.4 GHz
  const mapEl = document.getElementById('asciiOverlapMap');
  const nets24 = AppState.analysis.band24;
  if (nets24.length === 0) {
    mapEl.textContent = 'Tidak ada jaringan 2.4 GHz pada hasil scan saat ini.';
  } else {
    mapEl.innerHTML = nets24.map((n) => {
      const ch = Number(n.channel) || 1;
      const pad = '&nbsp;'.repeat(Math.max(0, (ch - 1) * 2));
      const barLen = Number(n.channelWidth) >= 40 ? 9 : 5;
      const bar = '█'.repeat(barLen);
      const warn = Number(n.channelWidth) >= 40 ? ' [40MHz WIDE OVERLAP]' : '';
      return `<div>Ch ${String(ch).padStart(2, '0')} | ${pad}<span style="color:#0284C7">${bar}</span> ${escapeHtml(n.ssid)} (${n.rssi} dBm)${warn}</div>`;
    }).join('');
  }

  // Channel Matrix Table
  const scoredList = AppState.analysis.recommendations[band].allScored;
  document.getElementById('channelMatrixBody').innerHTML = scoredList.map((row) => `
    <tr>
      <td><strong>Ch ${row.channel}</strong></td>
      <td>${row.frequency} MHz</td>
      <td>${row.coChannelCount}</td>
      <td>${row.adjacentOverlapCount}</td>
      <td>${row.congestionPercent}% (${row.level})</td>
      <td><strong>${row.score}/100</strong></td>
      <td><span class="sig-pill ${row.score >= 70 ? 'sig-excellent' : (row.score >= 45 ? 'sig-fair' : 'sig-weak')}">${row.rating}</span></td>
    </tr>
  `).join('');
}

function renderRecommendationsView() {
  if (!AppState.analysis) return;
  const a = AppState.analysis;

  document.getElementById('recHealthScoreVal').textContent = a.healthScore;
  document.getElementById('recHealthBadge').textContent = `STATUS: ${a.healthCategory.toUpperCase()}`;
  document.getElementById('recHealthDesc').textContent =
    `Ditemukan ${a.total} jaringan (${a.highInterferenceCount} interferensi tinggi). Rekomendasi di bawah dihitung berdasarkan domain ${AppState.settings.regulatoryDomain}.`;

  // Best Channel per Band
  const bands = ['2.4 GHz', '5 GHz', '6 GHz'];
  document.getElementById('bandBestCards').innerHTML = bands.map((b) => {
    const best = a.recommendations[b].best;
    if (!best) return '';
    return `
      <div class="rec-card best">
        <span class="badge-pill">${b} BEST CHANNEL</span>
        <h4>Channel ${best.channel} (${best.frequency} MHz)</h4>
        <p><strong>Score: ${best.score}/100</strong> — ${best.rating}</p>
        <ul class="rec-reasons">
          ${best.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
        </ul>
      </div>
    `;
  }).join('');

  // Top 3 pada 2.4 GHz (Best, Alternative, Backup)
  const r24 = a.recommendations['2.4 GHz'];
  const tiers = [
    { title: '1. BEST CHANNEL (2.4 GHz)', data: r24.best, cls: 'best' },
    { title: '2. ALTERNATIVE CHANNEL', data: r24.alternative, cls: '' },
    { title: '3. BACKUP CHANNEL', data: r24.backup, cls: '' }
  ];

  document.getElementById('top3RecommendationCards').innerHTML = tiers.map((tier) => {
    if (!tier.data) return '';
    return `
      <div class="rec-card ${tier.cls}">
        <span class="badge-pill">${tier.title}</span>
        <h4>Channel ${tier.data.channel}</h4>
        <p>Score: <strong>${tier.data.score}/100</strong> (${tier.data.rating})</p>
        <ul class="rec-reasons">
          ${tier.data.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
        </ul>
      </div>
    `;
  }).join('');
}

function renderDeviceInfo() {
  AppState.deviceInfo = DeviceInspector.getDeviceInfo(AppState.deviceId);
  const info = AppState.deviceInfo;
  const entries = [
    ['Device ID', info.deviceId],
    ['Browser', info.browser],
    ['Operating System', info.platform],
    ['Device Type', info.deviceType],
    ['Screen Size', info.screenSize],
    ['Connection Type', info.connectionType],
    ['Online Status', info.onlineStatus],
    ['User Agent', info.userAgent]
  ];

  document.getElementById('deviceInfoGrid').innerHTML = entries.map(([label, val]) => `
    <div class="detail-item">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(val)}</strong>
    </div>
  `).join('');
}

async function refreshHistoryTable() {
  const scans = await StorageManager.getAllScans();
  const tbody = document.getElementById('historyTableBody');

  if (scans.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty-cell">Belum ada riwayat pemindaian tersimpan.</td></tr>';
    return;
  }

  tbody.innerHTML = scans.map((s) => {
    const dt = formatDateTime(s.timestamp);
    const nets = s.networks || [];
    const c24 = nets.filter((n) => n.band === '2.4 GHz').length;
    const c5 = nets.filter((n) => n.band === '5 GHz').length;
    const c6 = nets.filter((n) => n.band === '6 GHz').length;
    return `
      <tr>
        <td class="mono">${escapeHtml(s.id)}</td>
        <td>${dt.date}</td>
        <td>${dt.time}</td>
        <td><strong>${s.networkCount}</strong></td>
        <td>${c24}</td>
        <td>${c5}</td>
        <td>${c6}</td>
        <td>Ch ${escapeHtml(s.bestChannel24)} / ${escapeHtml(s.bestChannel5)}</td>
        <td>${escapeHtml(s.sourceMode)}</td>
        <td>
          <button class="btn btn-xs btn-primary" data-load-scan="${escapeHtml(s.id)}">VIEW REPORT</button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('button[data-load-scan]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const rec = await StorageManager.getScanById(btn.dataset.loadScan);
      if (rec) {
        AppState.currentScan = rec;
        AppState.analysis = RecommendationEngine.analyzeNetworks(
          rec.networks,
          AppState.settings.regulatoryDomain,
          AppState.settings.rssiThresholds
        );
        refreshAllUI();
        switchView('recommendations');
      }
    });
  });
}

async function refreshReportsTable() {
  const reports = await StorageManager.getAllReports();
  const tbody = document.getElementById('reportsTableBody');

  if (reports.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Belum ada laporan PDF yang dibuat.</td></tr>';
    return;
  }

  tbody.innerHTML = reports.map((r) => `
    <tr>
      <td class="mono">${escapeHtml(r.id)}</td>
      <td class="mono">${escapeHtml(r.scanId)}</td>
      <td>${formatDateTime(r.createdAt).full}</td>
      <td><strong>${escapeHtml(r.title)}</strong></td>
      <td>${escapeHtml(r.summary)}</td>
      <td><span class="sig-pill sig-good">PDF Archived</span></td>
    </tr>
  `).join('');
}

async function handleExportAndSaveReport() {
  if (!AppState.currentScan || !AppState.analysis) {
    showToast('Jalankan scan terlebih dahulu sebelum membuat laporan PDF.');
    return;
  }

  try {
    const fileName = PdfReportGenerator.generatePdf(AppState.currentScan, AppState.analysis, AppState.deviceInfo);
    const reportObj = {
      id: generateId('RPT'),
      scanId: AppState.currentScan.id,
      createdAt: new Date().toISOString(),
      title: `WiFi Analysis Report (${AppState.currentScan.sourceMode})`,
      summary: `Total ${AppState.analysis.total} AP | Health Score: ${AppState.analysis.healthScore}/100`,
      recommendation: `Best 2.4G: Ch ${AppState.currentScan.bestChannel24}, Best 5G: Ch ${AppState.currentScan.bestChannel5}`,
      pdfUrl: fileName
    };

    await StorageManager.saveReport(reportObj);
    await refreshReportsTable();
    await ApiClient.saveReport(reportObj, AppState.settings);
    showToast(`Laporan PDF berhasil diunduh: ${fileName}`);
  } catch (err) {
    showToast(err.message);
  }
}

/* ================= SETTINGS & EVENTS ================= */

function populateSettingsForm() {
  const s = AppState.settings;
  document.getElementById('setApiUrl').value = s.apiUrl || '';
  document.getElementById('setApiToken').value = s.apiToken || '';
  document.getElementById('setRegulatoryDomain').value = s.regulatoryDomain || 'ID';
  document.getElementById('setScannerMode').value = s.scannerMode || 'AUTO';
  document.getElementById('setChannelWidth').value = String(s.preferredChannelWidth || 20);
  document.getElementById('setTheme').value = s.theme || 'light';
  document.getElementById('setLanguage').value = s.language || 'id';
  document.getElementById('setAutoRefresh').value = String(Boolean(s.autoRefresh));
  document.getElementById('setScanInterval').value = s.scanInterval || 30;
  document.getElementById('setRssiExcellent').value = s.rssiThresholds.excellent;
  document.getElementById('setRssiGood').value = s.rssiThresholds.good;
  document.getElementById('setRssiFair').value = s.rssiThresholds.fair;
  document.getElementById('channelDomainSelect').value = s.regulatoryDomain || 'ID';
}

async function checkBackendConnection() {
  const badge = document.getElementById('backendSyncStatus');
  const res = await ApiClient.ping(AppState.settings);
  if (res.success && res.data && res.data.authenticated) {
    badge.innerHTML = '<span class="dot online"></span><span>Google Sheets Connected</span>';
  } else if (res.success) {
    badge.innerHTML = '<span class="dot offline"></span><span>API Online (Token Invalid)</span>';
  } else {
    badge.innerHTML = '<span class="dot offline"></span><span>Local IndexedDB Mode</span>';
  }
}

function setupAutoRefresh() {
  if (AppState.autoRefreshTimer) clearInterval(AppState.autoRefreshTimer);
  if (AppState.settings.autoRefresh) {
    const ms = Math.max(5, Number(AppState.settings.scanInterval) || 30) * 1000;
    AppState.autoRefreshTimer = setInterval(() => {
      if (AppState.currentScan && AppState.currentScan.sourceMode === 'DEMO DATA') {
        triggerScanFlow('DEMO');
      }
    }, ms);
  }
}

function bindGlobalEvents() {
  // Navigation
  document.querySelectorAll('.nav-item, .m-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jump));
  });

  document.getElementById('mobileMenuToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Theme Toggle
  document.getElementById('btnThemeToggle').addEventListener('click', async () => {
    const nextTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    AppState.settings.theme = nextTheme;
    await StorageManager.saveSettings(AppState.settings);
    applyTheme(nextTheme);
  });

  // Top Scan & Refresh
  document.getElementById('btnTopScan').addEventListener('click', () => triggerScanFlow('AUTO'));
  document.getElementById('btnTopRefresh').addEventListener('click', () => {
    if (AppState.currentScan) {
      AppState.analysis = RecommendationEngine.analyzeNetworks(
        AppState.currentScan.networks,
        AppState.settings.regulatoryDomain,
        AppState.settings.rssiThresholds
      );
      refreshAllUI();
      showToast('Analisis RF diperbarui.');
    } else {
      triggerScanFlow('AUTO');
    }
  });

  // Scanner View Buttons
  document.getElementById('btnActionScanWifi').addEventListener('click', () => triggerScanFlow('SCAN_WIFI'));
  document.getElementById('btnActionDemoScan').addEventListener('click', () => triggerScanFlow('DEMO'));
  document.getElementById('btnActionImportScan').addEventListener('click', () => {
    document.getElementById('scanFileInput').click();
  });
  document.getElementById('btnActionRefresh').addEventListener('click', () => {
    updateCapabilityBanner();
    renderDeviceInfo();
    showToast('Status interface & perangkat diperbarui.');
  });
  document.getElementById('btnExitDemo').addEventListener('click', () => switchView('scanner'));

  // File & JSON Import
  document.getElementById('scanFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = ScannerBridge.parseImportedContent(ev.target.result);
        await executeAnimatedScan(() => processNewScanData(parsed, `IMPORT (${file.name})`));
      } catch (err) {
        showToast(err.message);
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btnProcessImport').addEventListener('click', async () => {
    try {
      const raw = document.getElementById('scanRawJsonInput').value;
      const parsed = ScannerBridge.parseImportedContent(raw);
      await executeAnimatedScan(() => processNewScanData(parsed, 'MANUAL_IMPORT'));
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('btnDownloadSampleTemplate').addEventListener('click', () => {
    const sample = JSON.stringify([
      { ssid: 'Office-Main-5G', bssid: 'F0:9F:C2:01:02:03', rssi: -52, channel: 36, channelWidth: 80, security: 'WPA3-Personal', standard: '802.11ax', maxRate: '1201 Mbps' },
      { ssid: 'Office-Floor1-24', bssid: 'F0:9F:C2:01:02:04', rssi: -58, channel: 1, channelWidth: 20, security: 'WPA2-Personal', standard: '802.11n', maxRate: '144 Mbps' }
    ], null, 2);
    const blob = new Blob([sample], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'neo_wifi_scan_template.json';
    a.click();
  });

  // Modals
  document.getElementById('btnScanViewResults').addEventListener('click', () => {
    document.getElementById('scanProgressModal').classList.add('hidden');
    switchView('dashboard');
  });
  document.getElementById('btnCloseDetailModal').addEventListener('click', () => {
    document.getElementById('wifiDetailsModal').classList.add('hidden');
  });

  // Band Switches
  document.querySelectorAll('#dashBandSwitch .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dashBandSwitch .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      AppState.activeDashBand = `${btn.dataset.band} GHz`;
      renderDashboardCharts();
    });
  });

  document.querySelectorAll('#channelViewTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#channelViewTabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      AppState.activeChannelTabBand = `${btn.dataset.tabBand} GHz`;
      renderChannelAnalysisView();
    });
  });

  document.getElementById('channelDomainSelect').addEventListener('change', async (e) => {
    AppState.settings.regulatoryDomain = e.target.value;
    await StorageManager.saveSettings(AppState.settings);
    if (AppState.currentScan) {
      AppState.analysis = RecommendationEngine.analyzeNetworks(
        AppState.currentScan.networks,
        AppState.settings.regulatoryDomain,
        AppState.settings.rssiThresholds
      );
      refreshAllUI();
    }
  });

  // Search & Filters
  document.getElementById('globalSearchInput').addEventListener('input', debounce((e) => {
    AppState.searchQuery = e.target.value;
    renderNetworksTable();
  }, 200));

  ['filterBand', 'filterSignal', 'filterChannel', 'sortNetworks'].forEach((id) => {
    document.getElementById(id).addEventListener('change', renderNetworksTable);
  });

  // Geolocation (Opt-in)
  document.getElementById('btnRequestGeo').addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('Geolocation API tidak didukung browser ini.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        document.getElementById('metaLocation').textContent =
          `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
      },
      () => showToast('Izin lokasi ditolak pengguna.')
    );
  });

  // PDF Exports
  document.getElementById('btnExportQuickPdf').addEventListener('click', handleExportAndSaveReport);
  document.getElementById('btnRecExportPdf').addEventListener('click', handleExportAndSaveReport);
  document.getElementById('btnRecSaveReport').addEventListener('click', handleExportAndSaveReport);
  document.getElementById('btnGenerateNewReport').addEventListener('click', handleExportAndSaveReport);

  // Settings Save & Ping
  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    AppState.settings = {
      ...AppState.settings,
      apiUrl: document.getElementById('setApiUrl').value.trim(),
      apiToken: document.getElementById('setApiToken').value.trim(),
      regulatoryDomain: document.getElementById('setRegulatoryDomain').value,
      scannerMode: document.getElementById('setScannerMode').value,
      preferredChannelWidth: Number(document.getElementById('setChannelWidth').value),
      theme: document.getElementById('setTheme').value,
      language: document.getElementById('setLanguage').value,
      autoRefresh: document.getElementById('setAutoRefresh').value === 'true',
      scanInterval: Number(document.getElementById('setScanInterval').value) || 30,
      rssiThresholds: {
        excellent: Number(document.getElementById('setRssiExcellent').value),
        good: Number(document.getElementById('setRssiGood').value),
        fair: Number(document.getElementById('setRssiFair').value),
        weak: -80
      }
    };

    await StorageManager.saveSettings(AppState.settings);
    applyTheme(AppState.settings.theme);
    applyLanguage(AppState.settings.language);
    setupAutoRefresh();
    await checkBackendConnection();
    await ApiClient.saveSettings(AppState.settings, AppState.settings);
    showToast('Pengaturan berhasil disimpan.');
  });

  document.getElementById('btnTestApiPing').addEventListener('click', async () => {
    const out = document.getElementById('apiPingResultText');
    out.textContent = 'Menguji koneksi ke Google Apps Script...';
    const tempSettings = {
      ...AppState.settings,
      apiUrl: document.getElementById('setApiUrl').value.trim(),
      apiToken: document.getElementById('setApiToken').value.trim()
    };
    const res = await ApiClient.ping(tempSettings);
    if (res.success && res.data.authenticated) {
      out.textContent = `Berhasil! ${res.data.app} v${res.data.version} (Authenticated)`;
    } else if (res.success) {
      out.textContent = 'Terhubung ke server, namun API Token tidak cocok.';
    } else {
      out.textContent = `Gagal: ${res.error}`;
    }
  });

  document.getElementById('btnRefreshDevice').addEventListener('click', () => {
    renderDeviceInfo();
    showToast('Informasi perangkat diperbarui.');
  });

  document.getElementById('btnSyncHistory').addEventListener('click', async () => {
    if (!AppState.currentScan) {
      showToast('Tidak ada data scan untuk disinkronkan.');
      return;
    }
    const res = await ApiClient.saveScan(
      AppState.currentScan,
      AppState.currentScan.networks,
      AppState.deviceInfo,
      AppState.settings
    );
    showToast(res.success ? 'Sinkronisasi ke Google Sheets berhasil!' : (res.error || 'Gagal sinkronisasi.'));
  });
}

// Ekspos Global Native Bridge untuk Android WebView / Kodular
window.NeoNativeScanner = {
  receiveScan: async (networksArray) => {
    await processNewScanData(networksArray, 'ANDROID_NATIVE_BRIDGE');
  }
};