# NEO WiFi Analyst — Google Sheets Database Schema

Database dibuat otomatis melalui `setupDatabase()` di `Database.gs`:
- **SCANS**: Menyimpan ringkasan tiap sesi pemindaian (`id`, `timestamp`, `deviceId`, `scanDuration`, `networkCount`, `bestChannel24`, `bestChannel5`, `bestChannel6`, `healthScore`, `sourceMode`, `createdBy`).
- **NETWORKS**: Relasi *one-to-many* ke `SCANS` via `scanId` yang menyimpan detail setiap Access Point (`ssid`, `bssid`, `rssi`, `channel`, `frequency`, `band`, `width`, `security`, `standard`, `maxRate`, `vendor`, `noise`, `signalQuality`).
- **REPORTS**: Menyimpan log laporan PDF yang telah dibuat (`id`, `scanId`, `createdAt`, `title`, `summary`, `recommendation`, `pdfUrl`).
- **AUDIT_LOG**: Mencatat jejak keamanan setiap panggilan API (`timestamp`, `action`, `user`, `clientInfo`, `status`, `details`).