# NEO WiFi Analyst — Professional Wireless Network Analysis

Aplikasi analisis jaringan WiFi enterprise berbasis web (PWA) dengan frontend GitHub Pages dan backend serverless Google Apps Script + Google Sheets.

## Fitur Utama
- **Multi-Mode WiFi Scanner Bridge**: Mendukung Browser Network Info (Mode A), Android WebView Native Bridge (Mode B), Import JSON/CSV hasil scan nyata (Mode C), dan Demo Simulation Mode berlabel `DEMO DATA` (Mode D).
- **Channel & Overlap Engine**: Analisis kanal 2.4 GHz (Ch 1–13/14), 5 GHz, dan 6 GHz dengan deteksi *co-channel interference* dan penalti lebar pita 40/80/160 MHz.
- **Recommendation & Health Score**: Menghitung skor kanal terbaik (Best, Alternative, Backup) dan Wireless Health Score (0–100) sesuai Regulatory Domain (Indonesia default, US, EU, Japan, Custom).
- **Enterprise PDF Export**: Laporan A4 siap cetak menggunakan jsPDF.
- **Offline-First PWA**: IndexedDB menyimpan hasil scan, histori, dan pengaturan saat offline.
