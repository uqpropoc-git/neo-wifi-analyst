/**
 * NEO WiFi Analyst - Frontend Configuration
 *
 * CATATAN KEAMANAN:
 * Jangan pernah menaruh kredensial administratif rahasia (seperti password database atau
 * admin master key) di file frontend publik (GitHub Pages).
 * API_TOKEN di bawah ini hanyalah token akses klien terbatas (limited-privilege public client token)
 * yang divalidasi terhadap PropertiesService di Google Apps Script untuk mencegah spam publik.
 */

const APP_CONFIG = {
  APP_NAME: 'NEO WiFi Analyst',
  APP_TAGLINE: 'Professional Wireless Network Analysis',
  VERSION: '1.0.0',
  API_URL: 'https://script.google.com/macros/s/AKfycbyqKK5wDWKpj8jkjH1ILsSpB4elUL4_3-PvpwPUtEdMPO8QG0toCJRfswXuNKBpbkCV_w/exec',
  API_TOKEN: 'neo_08d8af294cd94f84b6571f5bdaca4a09',
  DEFAULT_SETTINGS: {
    apiUrl: '',
    apiToken: '',
    regulatoryDomain: 'ID',
    scannerMode: 'AUTO',
    preferredChannelWidth: 20,
    theme: 'light',
    language: 'id',
    autoRefresh: false,
    scanInterval: 30,
    rssiThresholds: {
      excellent: -50,
      good: -60,
      fair: -70,
      weak: -80
    }
  }
};

/**
 * Konfigurasi Kanal per Regulatory Domain (Indonesia default / ETSI-compatible)
 */
const REGULATORY_DOMAINS = {
  ID: {
    name: 'Indonesia (ETSI / SDPPI)',
    channels24: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    nonOverlapping24: [1, 6, 11],
    channels5: [36, 40, 44, 48, 52, 56, 60, 64, 149, 153, 157, 161],
    channels6: [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61]
  },
  US: {
    name: 'United States (FCC)',
    channels24: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    nonOverlapping24: [1, 6, 11],
    channels5: [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157, 161, 165],
    channels6: [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61, 65, 69, 73, 77, 81, 85, 89, 93]
  },
  EU: {
    name: 'Europe (ETSI)',
    channels24: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    nonOverlapping24: [1, 6, 11],
    channels5: [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140],
    channels6: [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61, 65, 69, 73, 77, 81, 85, 89, 93]
  },
  JP: {
    name: 'Japan (MKK)',
    channels24: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    nonOverlapping24: [1, 6, 11],
    channels5: [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144],
    channels6: [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61]
  },
  CUSTOM: {
    name: 'Custom (Global 1-13)',
    channels24: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    nonOverlapping24: [1, 6, 11],
    channels5: [36, 40, 44, 48, 149, 153, 157, 161],
    channels6: [1, 5, 9, 13, 17, 21, 25, 29, 33, 37]
  }
};