/**
 * NEO WiFi Analyst - Channel Scoring & Wireless Health Recommendation Engine
 */

const RecommendationEngine = (() => {
  function classifyScore(score) {
    if (score >= 85) return 'BEST CHANNEL';
    if (score >= 70) return 'GOOD';
    if (score >= 50) return 'MODERATE';
    if (score >= 30) return 'BUSY';
    return 'HIGH INTERFERENCE';
  }

  function calculateChannelScore(channelStat, domainCode = 'ID') {
    const domain = REGULATORY_DOMAINS[domainCode] || REGULATORY_DOMAINS.ID;

    // Penalti dihitung secara logis dari metrik interferensi & kepadatan
    const sameChannelPenalty = channelStat.coChannelCount * 18;
    const adjacentChannelPenalty = channelStat.adjacentOverlapCount * 11;
    const signalInterferencePenalty = Math.min(35, Math.round(channelStat.interferencePower * 0.22));
    const wideChannelPenalty = channelStat.hasWide40Overlap ? 10 : 0;

    // Pada 2.4 GHz, kanal non-overlapping (1, 6, 11) mendapat prioritas arsitektural
    let nonStandardPenalty = 0;
    if (channelStat.band === '2.4 GHz' && !domain.nonOverlapping24.includes(channelStat.channel)) {
      nonStandardPenalty = 16;
    }

    const totalPenalty =
      sameChannelPenalty +
      adjacentChannelPenalty +
      signalInterferencePenalty +
      wideChannelPenalty +
      nonStandardPenalty;

    const score = Math.max(0, Math.min(100, 100 - totalPenalty));
    const rating = classifyScore(score);

    const reasons = [];
    if (channelStat.coChannelCount === 0) reasons.push('Zero same-channel AP congestion');
    else reasons.push(`${channelStat.coChannelCount} AP terdeteksi pada kanal yang sama`);

    if (channelStat.adjacentOverlapCount === 0) reasons.push('Low overlapping interference');
    else reasons.push(`${channelStat.adjacentOverlapCount} AP berpotensi menyebabkan adjacent overlap`);

    if (channelStat.hasWide40Overlap) {
      reasons.push('Peringatan: Terdeteksi jaringan 40 MHz lebar yang tumpang tindih');
    }

    if (channelStat.band === '2.4 GHz' && domain.nonOverlapping24.includes(channelStat.channel)) {
      reasons.push('Kanal standar non-overlapping (1/6/11)');
    }

    if (score >= 75) reasons.push('Good signal environment & low noise floor impact');

    return {
      ...channelStat,
      score,
      rating,
      reasons
    };
  }

  function getBestChannel(band, domainCode, networks) {
    const analyzed = ChannelEngine.analyzeBandChannels(band, domainCode, networks);
    const scored = analyzed
      .map((item) => calculateChannelScore(item, domainCode))
      .sort((a, b) => b.score - a.score);

    return scored[0] || null;
  }

  function getAlternativeChannels(band, domainCode, networks) {
    const analyzed = ChannelEngine.analyzeBandChannels(band, domainCode, networks);
    const scored = analyzed
      .map((item) => calculateChannelScore(item, domainCode))
      .sort((a, b) => b.score - a.score);

    return {
      best: scored[0] || null,
      alternative: scored[1] || null,
      backup: scored[2] || null,
      allScored: scored
    };
  }

  function analyzeNetworks(networks, domainCode = 'ID', thresholds = APP_CONFIG.DEFAULT_SETTINGS.rssiThresholds) {
    const normalized = networks.map((n) => WifiAnalyzer.normalizeNetwork(n, n.source || 'SCAN', thresholds));

    const band24 = normalized.filter((n) => n.band === '2.4 GHz');
    const band5 = normalized.filter((n) => n.band === '5 GHz');
    const band6 = normalized.filter((n) => n.band === '6 GHz');

    const rec24 = getAlternativeChannels('2.4 GHz', domainCode, normalized);
    const rec5 = getAlternativeChannels('5 GHz', domainCode, normalized);
    const rec6 = getAlternativeChannels('6 GHz', domainCode, normalized);

    // Hitung status interferensi tiap AP
    let highInterferenceCount = 0;
    const enrichedNetworks = normalized.map((net) => {
      const chStats = typeof net.channel === 'number'
        ? ChannelEngine.calculateChannelCongestion(net.channel, net.band, normalized)
        : { congestionPercent: 0, level: 'Unknown', hasWide40Overlap: false };

      const isHighInterference = chStats.congestionPercent >= 50 || (net.band === '2.4 GHz' && Number(net.channelWidth) >= 40);
      if (isHighInterference) highInterferenceCount += 1;

      return {
        ...net,
        congestionPercent: chStats.congestionPercent,
        statusLabel: isHighInterference ? 'High Interference' : (chStats.congestionPercent >= 25 ? 'Moderate' : 'Optimal')
      };
    });

    // Rata-rata RSSI
    const validRssi = enrichedNetworks.filter((n) => typeof n.rssi === 'number').map((n) => n.rssi);
    const avgRssi = validRssi.length
      ? Math.round(validRssi.reduce((acc, v) => acc + v, 0) / validRssi.length)
      : null;

    // Wireless Health Score (0 - 100)
    const best24Score = rec24.best ? rec24.best.score : 80;
    const best5Score = rec5.best ? rec5.best.score : 90;
    const interferenceRatio = enrichedNetworks.length ? (highInterferenceCount / enrichedNetworks.length) : 0;
    const rawHealth = Math.round((best24Score * 0.4 + best5Score * 0.4 + (1 - interferenceRatio) * 20));
    const healthScore = enrichedNetworks.length === 0 ? 100 : Math.max(0, Math.min(100, rawHealth));

    let healthCategory = 'Excellent';
    if (healthScore < 40) healthCategory = 'Critical';
    else if (healthScore < 55) healthCategory = 'Poor';
    else if (healthScore < 70) healthCategory = 'Fair';
    else if (healthScore < 85) healthCategory = 'Good';

    return {
      total: enrichedNetworks.length,
      networks: enrichedNetworks,
      band24,
      band5,
      band6,
      avgRssi,
      highInterferenceCount,
      healthScore,
      healthCategory,
      recommendations: {
        '2.4 GHz': rec24,
        '5 GHz': rec5,
        '6 GHz': rec6
      }
    };
  }

  return {
    calculateChannelScore,
    getBestChannel,
    getAlternativeChannels,
    analyzeNetworks
  };
})();