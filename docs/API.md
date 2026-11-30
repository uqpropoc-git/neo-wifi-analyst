# NEO WiFi Analyst — REST JSON API Documentation

Base URL: `https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec`

## Authentication
Semua endpoint (kecuali `ping` status publik) membutuhkan parameter `token` yang dicocokkan dengan properti `NEO_API_TOKEN` di `PropertiesService`.

## GET Endpoints
- `GET ?action=ping&token=<TOKEN>` — Cek status server dan validitas token.
- `GET ?action=getScans&token=<TOKEN>` — Mengambil seluruh daftar sesi pemindaian.
- `GET ?action=getScan&id=<SCAN_ID>&token=<TOKEN>` — Mengambil detail sesi dan daftar jaringan WiFi.
- `GET ?action=getReports&token=<TOKEN>` — Mengambil daftar arsip laporan PDF.
- `GET ?action=getSettings&token=<TOKEN>` — Mengambil pengaturan sistem.

## POST Endpoints
Header wajib: `Content-Type: text/plain;charset=utf-8` (untuk kompatibilitas CORS tanpa preflight).

### `saveScan`
```json
{
  "action": "saveScan",
  "token": "neo_xxx",
  "scan": { "id": "SCN-101", "timestamp": "2026-11-30T06:00:00Z", "networkCount": 14, "bestChannel24": 1, "bestChannel5": 44, "bestChannel6": 37, "healthScore": 87, "sourceMode": "IMPORT_JSON" },
  "networks": [],
  "device": { "deviceId": "DEV-01", "platform": "Windows", "browser": "Google Chrome" }
}