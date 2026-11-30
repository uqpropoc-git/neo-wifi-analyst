/**
 * NEO WiFi Analyst - 4-Mode Flexible Scanner Bridge
 * MODE A: Browser-supported WiFi/Network information
 * MODE B: Android / Native WebView scanner bridge
 * MODE C: Manual / File Import scan result (JSON/CSV)
 * MODE D: Demo / Test scanner dengan label eksplisit DEMO DATA
 */

const ScannerBridge = (() => {
  const DEMO_NETWORKS = [
    { ssid: 'MSA-CORP-5G', bssid: 'F0:9F:C2:10:44:01', rssi: -46, channel: 36, channelWidth: 80, security: 'WPA3-Enterprise', standard: '802.11ax (WiFi 6)', maxRate: '1201 Mbps', noise: -96 },
    { ssid: 'MSA-CORP-24', bssid: 'F0:9F:C2:10:44:02', rssi: -49, channel: 1, channelWidth: 20, security: 'WPA2/WPA3-Personal', standard: '802.11ax (WiFi 6)', maxRate: '286 Mbps', noise: -92 },
    { ssid: 'Office-WiFi', bssid: '00:1A:2B:88:12:A1', rssi: -55, channel: 6, channelWidth: 20, security: 'WPA2-Enterprise', standard: '802.11ac (WiFi 5)', maxRate: '866 Mbps', noise: -91 },
    { ssid: 'Guest-WiFi', bssid: '00:1A:2B:88:12:A2', rssi: -58, channel: 6, channelWidth: 20, security: 'WPA2-Personal', standard: '802.11n', maxRate: '144 Mbps', noise: -90 },
    { ssid: 'DIRECT-HP-LaserJet-M404', bssid: '24:5A:4C:33:19:08', rssi: -62, channel: 6, channelWidth: 20, security: 'WPA2-Personal', standard: '802.11n', maxRate: '72 Mbps', noise: -89 },
    { ssid: 'MeetingRoom-AP', bssid: '74:83:C2:91:00:1B', rssi: -52, channel: 44, channelWidth: 80, security: 'WPA3-Personal', standard: '802.11ax (WiFi 6)', maxRate: '1201 Mbps', noise: -95 },
    { ssid: 'AP-Lobby-Main', bssid: 'D4:CA:6D:41:7E:90', rssi: -64, channel: 3, channelWidth: 40, security: 'WPA2-Personal', standard: '802.11n', maxRate: '300 Mbps', noise: -88 },
    { ssid: 'Warehouse-Mesh-01', bssid: '50:C7:BF:77:21:C4', rssi: -71, channel: 11, channelWidth: 20, security: 'WPA2-Personal', standard: '802.11ac', maxRate: '433 Mbps', noise: -91 },
    { ssid: 'CCTV-Backhaul-5G', bssid: '48:A9:8A:55:90:12', rssi: -67, channel: 149, channelWidth: 40, security: 'WPA2-Personal', standard: '802.11ac', maxRate: '400 Mbps', noise: -94 },
    { ssid: 'Executive-6E-Ultra', bssid: '9C:1C:12:66:01:FE', rssi: -51, channel: 37, frequency: 6135, band: '6 GHz', channelWidth: 160, security: 'WPA3-SAE', standard: '802.11ax (WiFi 6E)', maxRate: '2402 Mbps', noise: -97 },
    { ssid: 'Vendor-Hotspot-X6', bssid: 'AC:84:C6:12:99:45', rssi: -76, channel: 8, channelWidth: 40, security: 'WPA2-Personal', standard: '802.11n', maxRate: '150 Mbps', noise: -87 },
    { ssid: 'Kantin-Free-WiFi', bssid: 'E8:65:D4:09:44:21', rssi: -82, channel: 11, channelWidth: 20, security: 'Open', standard: '802.11g/n', maxRate: '54 Mbps', noise: -90 },
    { ssid: 'IT-NOC-Lab-5G', bssid: '3C:84:6A:22:71:88', rssi: -44, channel: 157, channelWidth: 80, security: 'WPA3-Enterprise', standard: '802.11ax', maxRate: '1201 Mbps', noise: -96 },
    { ssid: 'Router-Tetangga-24', bssid: '04:D9:F5:71:32:09', rssi: -79, channel: 6, channelWidth: 40, security: 'WPA2-Personal', standard: '802.11n', maxRate: '300 Mbps', noise: -88 }
  ];

  function detectCapabilities() {
    const hasNativeBridge = Boolean(window.NeoNativeScanner || window.AndroidWifiBridge);
    const hasNetworkInfoApi = Boolean(navigator.connection || navigator.mozConnection || navigator.webkitConnection);
    return {
      hasNativeBridge,
      hasNetworkInfoApi,
      canPassiveScanInBrowser: hasNativeBridge
    };
  }

  /**
   * MODE A: Membaca informasi koneksi aktif yang tersedia pada browser standar.
   */
  function getBrowserNetworkInfo() {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return {
      online: navigator.onLine,
      effectiveType: conn ? conn.effectiveType : 'N/A',
      downlinkMbps: conn && conn.downlink !== undefined ? conn.downlink : 'N/A',
      rttMs: conn && conn.rtt !== undefined ? conn.rtt : 'N/A',
      saveData: conn ? conn.saveData : false
    };
  }

  /**
   * MODE B: Memanggil jembatan Android/Native WebView jika tersedia.
   */
  async function runNativeBridgeScan() {
    if (window.NeoNativeScanner && typeof window.NeoNativeScanner.startScan === 'function') {
      const raw = await window.NeoNativeScanner.startScan();
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed : [];
    }
    if (window.AndroidWifiBridge && typeof window.AndroidWifiBridge.getScanResults === 'function') {
      const raw = window.AndroidWifiBridge.getScanResults();
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed : [];
    }
    return null;
  }

  /**
   * MODE C: Parser Import JSON atau CSV hasil scan nyata.
   */
  function parseImportedContent(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('Data import kosong.');

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const json = JSON.parse(trimmed);
      const list = Array.isArray(json) ? json : (json.networks || []);
      if (!Array.isArray(list) || list.length === 0) {
        throw new Error('JSON tidak memiliki daftar jaringan WiFi yang valid.');
      }
      return list.map((item) => ({ ...item, source: 'IMPORT_JSON' }));
    }

    // Parse CSV (Header: ssid,bssid,rssi,channel,channelWidth,security,standard,maxRate)
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length < 2) {
      throw new Error('Format CSV minimal harus memiliki 1 baris header dan 1 baris data.');
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const results = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const row = { source: 'IMPORT_CSV' };
      headers.forEach((h, idx) => {
        if (h === 'ssid') row.ssid = cols[idx];
        else if (h === 'bssid') row.bssid = cols[idx];
        else if (h === 'rssi') row.rssi = Number(cols[idx]);
        else if (h === 'channel') row.channel = Number(cols[idx]);
        else if (h === 'frequency') row.frequency = Number(cols[idx]);
        else if (h === 'width' || h === 'channelwidth') row.channelWidth = Number(cols[idx]);
        else if (h === 'security') row.security = cols[idx];
        else if (h === 'standard') row.standard = cols[idx];
        else if (h === 'maxrate') row.maxRate = cols[idx];
      });
      if (row.ssid || row.bssid) results.push(row);
    }

    if (results.length === 0) throw new Error('Tidak ada baris valid yang dapat diparsing dari CSV.');
    return results;
  }

  /**
   * MODE D: Mengembalikan data simulasi dengan penanda eksplisit DEMO DATA.
   */
  function getDemoScanData() {
    return DEMO_NETWORKS.map((net) => ({
      ...net,
      // Tambahkan sedikit variasi alami (+/- 2 dBm) agar realistis saat refresh
      rssi: net.rssi + Math.floor(Math.random() * 5) - 2,
      source: 'DEMO DATA'
    }));
  }

  return {
    detectCapabilities,
    getBrowserNetworkInfo,
    runNativeBridgeScan,
    parseImportedContent,
    getDemoScanData
  };
})();