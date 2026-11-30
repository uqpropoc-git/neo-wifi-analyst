/**
 * NEO WiFi Analyst - Chart.js Visualization Module
 * 1. Channel Spectrum Curve Chart (2.4 GHz, 5 GHz, 6 GHz)
 * 2. RSSI vs Channel Bubble Chart
 * 3. RSSI Stability History Line Chart (Modal Detail)
 */

const ChartManager = (() => {
  const instances = {};

  function destroyChart(key) {
    if (instances[key]) {
      instances[key].destroy();
      delete instances[key];
    }
  }

  function getThemeColors() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      text: isDark ? '#CBD5E1' : '#475569',
      grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)'
    };
  }

  const PALETTE = [
    '#0284C7', '#10B981', '#6366F1', '#F59E0B', '#EC4899',
    '#06B6D4', '#8B5CF6', '#14B8A6', '#F97316', '#3B82F6'
  ];

  /**
   * Menggambar kurva spektrum WiFi seperti aplikasi WiFi Analyzer profesional.
   */
  function renderChannelSpectrumChart(canvasId, networks, band = '2.4 GHz', domainCode = 'ID') {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart(canvasId);

    const domain = REGULATORY_DOMAINS[domainCode] || REGULATORY_DOMAINS.ID;
    let channels = domain.channels24;
    if (band === '5 GHz') channels = domain.channels5;
    if (band === '6 GHz') channels = domain.channels6;

    const bandNets = networks.filter((n) => n.band === band && typeof n.channel === 'number' && typeof n.rssi === 'number');
    const theme = getThemeColors();

    // Buat sumbu X kontinu berdasarkan daftar kanal pada band tersebut
    const xLabels = channels.map((c) => `Ch ${c}`);
    const datasets = bandNets.map((net, idx) => {
      const color = PALETTE[idx % PALETTE.length];
      const halfSpanChannels = band === '2.4 GHz'
        ? (Number(net.channelWidth) >= 40 ? 4 : 2)
        : Math.max(1, (Number(net.channelWidth) || 20) / 20);

      const points = channels.map((ch) => {
        const dist = Math.abs(ch - net.channel);
        if (dist > halfSpanChannels) return -100;
        // Kurva parabola halus dari puncak RSSI menuju noise floor -100 dBm
        const ratio = 1 - Math.pow(dist / (halfSpanChannels + 0.35), 2);
        return Math.round(-100 + (net.rssi + 100) * Math.max(0, ratio));
      });

      return {
        label: `${net.ssid} (Ch ${net.channel}, ${net.channelWidth}MHz)`,
        data: points,
        borderColor: color,
        backgroundColor: color + '26',
        borderWidth: 2,
        fill: true,
        tension: 0.35,
        pointRadius: 2
      };
    });

    instances[canvasId] = new Chart(canvas, {
      type: 'line',
      data: { labels: xLabels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: theme.text, boxWidth: 12, font: { size: 11 } }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} dBm`
            }
          }
        },
        scales: {
          x: { ticks: { color: theme.text }, grid: { color: theme.grid } },
          y: {
            min: -100,
            max: -30,
            title: { display: true, text: 'Signal Strength (dBm)', color: theme.text },
            ticks: { color: theme.text },
            grid: { color: theme.grid }
          }
        }
      }
    });
  }

  /**
   * Bubble / Scatter Chart: X = Channel, Y = RSSI, Radius = Signal/Width Impact
   */
  function renderBubbleChart(canvasId, networks) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart(canvasId);

    const theme = getThemeColors();
    const groups = { '2.4 GHz': [], '5 GHz': [], '6 GHz': [] };

    networks.forEach((n) => {
      if (typeof n.channel !== 'number' || typeof n.rssi !== 'number') return;
      const strengthRadius = Math.max(6, Math.round((n.rssi + 100) / 4) + (Number(n.channelWidth) >= 80 ? 4 : 0));
      if (groups[n.band]) {
        groups[n.band].push({
          x: n.channel,
          y: n.rssi,
          r: strengthRadius,
          ssid: n.ssid,
          width: n.channelWidth
        });
      }
    });

    instances[canvasId] = new Chart(canvas, {
      type: 'bubble',
      data: {
        datasets: [
          { label: '2.4 GHz', data: groups['2.4 GHz'], backgroundColor: 'rgba(2, 132, 199, 0.55)', borderColor: '#0284C7' },
          { label: '5 GHz', data: groups['5 GHz'], backgroundColor: 'rgba(99, 102, 241, 0.55)', borderColor: '#6366F1' },
          { label: '6 GHz', data: groups['6 GHz'], backgroundColor: 'rgba(16, 185, 129, 0.55)', borderColor: '#10B981' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: theme.text } },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const raw = ctx.raw;
                return `${raw.ssid} | Ch ${raw.x} (${raw.width}MHz) | ${raw.y} dBm`;
              }
            }
          }
        },
        scales: {
          x: {
            title: { display: true, text: 'WiFi Channel', color: theme.text },
            ticks: { color: theme.text },
            grid: { color: theme.grid }
          },
          y: {
            min: -100,
            max: -30,
            title: { display: true, text: 'RSSI (dBm)', color: theme.text },
            ticks: { color: theme.text },
            grid: { color: theme.grid }
          }
        }
      }
    });
  }

  function renderDetailHistoryChart(canvasId, historyPoints) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart(canvasId);

    const theme = getThemeColors();
    instances[canvasId] = new Chart(canvas, {
      type: 'line',
      data: {
        labels: historyPoints.map((p) => p.label),
        datasets: [{
          label: 'RSSI (dBm)',
          data: historyPoints.map((p) => p.rssi),
          borderColor: '#0284C7',
          backgroundColor: 'rgba(2, 132, 199, 0.15)',
          fill: true,
          tension: 0.3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: theme.text }, grid: { color: theme.grid } },
          y: { min: -100, max: -30, ticks: { color: theme.text }, grid: { color: theme.grid } }
        }
      }
    });
  }

  return {
    renderChannelSpectrumChart,
    renderBubbleChart,
    renderDetailHistoryChart
  };
})();