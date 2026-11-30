/**
 * NEO WiFi Analyst - Core RF & WiFi Normalization Engine
 */

const WifiAnalyzer = (() => {
  // Tabel OUI Vendor umum untuk identifikasi perangkat jaringan
  const OUI_VENDORS = {
    '00:1A:2B': 'Cisco Systems',
    'F0:9F:C2': 'Ubiquiti Networks',
    '74:83:C2': 'Ubiquiti UniFi',
    'D4:CA:6D': 'MikroTik RouterBOARD',
    '48:A9:8A': 'MikroTik',
    '24:5A:4C': 'TP-Link Technologies',
    '50:C7:BF': 'TP-Link Omada',
    '00:24:D4': 'Aruba Networks (HPE)',
    '9C:1C:12': 'Aruba Enterprise',
    '3C:84:6A': 'Ruckus Wireless',
    '04:D9:F5': 'ASUS Networking',
    'AC:84:C6': 'Huawei Technologies',
    'E8:65:D4': 'ZTE Corporation'
  };

  function getBand(frequency, channel) {
    const freq = Number(frequency);
    const ch = Number(channel);

    if (!Number.isNaN(freq) && freq > 0) {
      if (freq >= 2400 && freq <= 2500) return '2.4 GHz';
      if (freq >= 5150 && freq <= 5925) return '5 GHz';
      if (freq >= 5925 && freq <= 7125) return '6 GHz';
    }

    if (!Number.isNaN(ch) && ch > 0) {
      if (ch >= 1 && ch <= 14) return '2.4 GHz';
      if (ch >= 32 && ch <= 177) return '5 GHz';
    }
    return '2.4 GHz';
  }

  function getChannelFrequency(channel, band = null) {
    const ch = Number(channel);
    if (Number.isNaN(ch) || ch <= 0) return null;

    if (band === '6 GHz') {
      return 5950 + ch * 5;
    }
    if (ch >= 1 && ch <= 13) {
      return 2407 + ch * 5;
    }
    if (ch === 14) {
      return 2484;
    }
    if (ch >= 32 && ch <= 177) {
      return 5000 + ch * 5;
    }
    return null;
  }

  function frequencyToChannel(frequency) {
    const freq = Number(frequency);
    if (Number.isNaN(freq) || freq <= 0) return null;
    if (freq === 2484) return 14;
    if (freq >= 2412 && freq <= 2472) return Math.round((freq - 2407) / 5);
    if (freq >= 5160 && freq <= 5885) return Math.round((freq - 5000) / 5);
    if (freq >= 5955 && freq <= 7115) return Math.round((freq - 5950) / 5);
    return null;
  }

  function lookupVendor(bssid) {
    if (!bssid || bssid === 'N/A') return 'N/A';
    const prefix = String(bssid).toUpperCase().substring(0, 8);
    return OUI_VENDORS[prefix] || 'Generic / Private OUI';
  }

  function calculateRSSIQuality(rssi, thresholds = APP_CONFIG.DEFAULT_SETTINGS.rssiThresholds) {
    const val = Number(rssi);
    if (Number.isNaN(val)) {
      return { percent: 0, label: 'Unknown', cssClass: 'sig-weak' };
    }

    // Konversi dBm (-100 s/d -30) ke persentase kualitas sinyal (0 - 100%)
    const clamped = Math.max(-100, Math.min(-30, val));
    const percent = Math.round(((clamped + 100) / 70) * 100);

    if (val >= thresholds.excellent) {
      return { percent, label: 'Excellent', cssClass: 'sig-excellent' };
    }
    if (val >= thresholds.good) {
      return { percent, label: 'Good', cssClass: 'sig-good' };
    }
    if (val >= thresholds.fair) {
      return { percent, label: 'Fair', cssClass: 'sig-fair' };
    }
    if (val >= thresholds.weak) {
      return { percent, label: 'Weak', cssClass: 'sig-weak' };
    }
    return { percent, label: 'Very Weak', cssClass: 'sig-weak' };
  }

  /**
   * Menormalisasi objek WiFi mentah agar sesuai dengan Data Model standar aplikasi.
   */
  function normalizeNetwork(raw, source = 'UNKNOWN', thresholds) {
    const band = raw.band || getBand(raw.frequency, raw.channel);
    const channel = raw.channel ? Number(raw.channel) : frequencyToChannel(raw.frequency);
    const frequency = raw.frequency ? Number(raw.frequency) : getChannelFrequency(channel, band);
    const rssi = raw.rssi !== undefined && raw.rssi !== null ? Number(raw.rssi) : null;
    const qualityObj = calculateRSSIQuality(rssi, thresholds);

    return {
      id: raw.id || generateId('NET'),
      timestamp: raw.timestamp || new Date().toISOString(),
      ssid: raw.ssid && String(raw.ssid).trim() !== '' ? String(raw.ssid).trim() : '<Hidden SSID>',
      bssid: raw.bssid ? String(raw.bssid).toUpperCase() : 'N/A',
      rssi: rssi,
      channel: channel || 'N/A',
      frequency: frequency || 'N/A',
      band: band,
      channelWidth: raw.channelWidth ? Number(raw.channelWidth) : 20,
      security: raw.security || 'N/A',
      standard: raw.standard || '802.11ax / ac',
      maxRate: raw.maxRate || 'N/A',
      vendor: raw.vendor && raw.vendor !== 'N/A' ? raw.vendor : lookupVendor(raw.bssid),
      noise: raw.noise !== undefined && raw.noise !== null ? Number(raw.noise) : -95,
      signalQuality: qualityObj.percent,
      signalLevel: qualityObj.label,
      signalCss: qualityObj.cssClass,
      source: raw.source || source
    };
  }

  return {
    getBand,
    getChannelFrequency,
    frequencyToChannel,
    lookupVendor,
    calculateRSSIQuality,
    normalizeNetwork
  };
})();