/**
 * NEO WiFi Analyst - Enterprise A4 PDF Report Generator (jsPDF)
 */

const PdfReportGenerator = (() => {
  function generatePdf(scanRecord, analysisResult, deviceInfo) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('Library jsPDF belum dimuat. Periksa koneksi internet Anda.');
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const dt = formatDateTime(scanRecord.timestamp);
    const isDemo = scanRecord.sourceMode === 'DEMO DATA';

    // Header Branding Banner
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 34, 'F');

    doc.setTextColor(56, 189, 248);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('NEO WiFi Analyst', 14, 15);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text('WiFi Analysis Report — Professional Wireless Network Audit', 14, 23);

    if (isDemo) {
      doc.setFillColor(245, 158, 11);
      doc.roundedRect(pageWidth - 52, 10, 38, 8, 2, 2, 'F');
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text('DEMO DATA', pageWidth - 33, 15.5, { align: 'center' });
    }

    // Metadata Box
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    let y = 43;
    doc.text(`Tanggal Scan : ${dt.full}`, 14, y);
    doc.text(`Scan ID      : ${scanRecord.id}`, 110, y);
    y += 6;
    doc.text(`Device       : ${deviceInfo.platform} (${deviceInfo.browser})`, 14, y);
    doc.text(`Sumber Data  : ${scanRecord.sourceMode}`, 110, y);

    // Executive Summary
    y += 11;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('1. Executive Summary', 14, y);
    y += 6;
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');

    const best24 = analysisResult.recommendations['2.4 GHz'].best;
    const best5 = analysisResult.recommendations['5 GHz'].best;
    const best6 = analysisResult.recommendations['6 GHz'].best;

    const summaryLines = [
      `Total WiFi Terdeteksi : ${analysisResult.total} Access Points (2.4 GHz: ${analysisResult.band24.length} | 5 GHz: ${analysisResult.band5.length} | 6 GHz: ${analysisResult.band6.length})`,
      `Wireless Health Score : ${analysisResult.healthScore} / 100 (${analysisResult.healthCategory}) | Rata-rata RSSI: ${analysisResult.avgRssi ?? 'N/A'} dBm`,
      `Interference Alert    : ${analysisResult.highInterferenceCount} jaringan terindikasi mengalami kepadatan atau overlap tinggi.`
    ];
    summaryLines.forEach((line) => {
      doc.text(line, 14, y);
      y += 5.5;
    });

    // Channel & Recommendation Summary
    y += 5;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('2. Channel & Interference Recommendations', 14, y);
    y += 4;

    const recRows = [
      [
        '2.4 GHz',
        best24 ? `Channel ${best24.channel} (${best24.score}/100)` : 'N/A',
        analysisResult.recommendations['2.4 GHz'].alternative ? `Channel ${analysisResult.recommendations['2.4 GHz'].alternative.channel}` : 'N/A',
        best24 ? best24.reasons.join('; ') : '-'
      ],
      [
        '5 GHz',
        best5 ? `Channel ${best5.channel} (${best5.score}/100)` : 'N/A',
        analysisResult.recommendations['5 GHz'].alternative ? `Channel ${analysisResult.recommendations['5 GHz'].alternative.channel}` : 'N/A',
        best5 ? best5.reasons.join('; ') : '-'
      ],
      [
        '6 GHz',
        best6 ? `Channel ${best6.channel} (${best6.score}/100)` : 'N/A',
        analysisResult.recommendations['6 GHz'].alternative ? `Channel ${analysisResult.recommendations['6 GHz'].alternative.channel}` : 'N/A',
        best6 ? best6.reasons.join('; ') : '-'
      ]
    ];

    doc.autoTable({
      startY: y,
      head: [['Band', 'Best Channel', 'Alternative Channel', 'Analisis Teknis']],
      body: recRows,
      theme: 'grid',
      headStyles: { fillColor: [2, 132, 199], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8 }
    });

    // Network Table
    y = doc.lastAutoTable.finalY + 9;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('3. Detected WiFi Networks & RSSI Analysis', 14, y);

    const netRows = analysisResult.networks.map((n) => [
      n.ssid,
      n.bssid,
      typeof n.rssi === 'number' ? `${n.rssi} dBm` : 'N/A',
      String(n.channel),
      n.band,
      `${n.channelWidth} MHz`,
      n.security,
      n.signalLevel,
      n.statusLabel
    ]);

    doc.autoTable({
      startY: y + 4,
      head: [['SSID', 'BSSID', 'RSSI', 'Ch', 'Band', 'Width', 'Security', 'RSSI Class', 'Status']],
      body: netRows,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.2 }
    });

    // Footer pada setiap halaman
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Generated by NEO WiFi Analyst — Halaman ${i} dari ${pageCount}`,
        pageWidth / 2,
        doc.internal.pageSize.getHeight() - 8,
        { align: 'center' }
      );
    }

    const fileName = `NEO_WiFi_Report_${scanRecord.id}.pdf`;
    doc.save(fileName);
    return fileName;
  }

  return { generatePdf };
})();