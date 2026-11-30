/**
 * NEO WiFi Analyst - Channel Congestion & Overlap Analysis Engine
 */

const ChannelEngine = (() => {
  /**
   * Menghitung jarak kanal yang mengalami overlap berdasarkan channel width.
   * Di 2.4 GHz, jarak antar kanal adalah 5 MHz:
   * - 20 MHz mencakup +/- 2 kanal (+/- 10 MHz)
   * - 40 MHz mencakup +/- 4 kanal (+/- 20 MHz) -> overlap berat!
   */
  function getOverlapSpan24(channelWidth) {
    const w = Number(channelWidth) || 20;
    if (w >= 40) return 4;
    return 2;
  }

  function calculateChannelOverlap(targetChannel, band, networks) {
    const bandNets = networks.filter((n) => n.band === band && typeof n.channel === 'number');
    let coChannelCount = 0;
    let adjacentOverlapCount = 0;
    let interferencePower = 0;
    let hasWide40Overlap = false;

    bandNets.forEach((net) => {
      const diff = Math.abs(net.channel - targetChannel);
      const rssiWeight = net.rssi ? Math.max(5, 100 + Number(net.rssi)) : 20;

      if (diff === 0) {
        coChannelCount += 1;
        interferencePower += rssiWeight * 1.4;
      } else if (band === '2.4 GHz') {
        const span = Math.max(2, getOverlapSpan24(net.channelWidth));
        if (diff <= span) {
          adjacentOverlapCount += 1;
          const overlapFactor = (span + 1 - diff) / (span + 1);
          interferencePower += rssiWeight * overlapFactor;
          if (Number(net.channelWidth) >= 40) {
            hasWide40Overlap = true;
          }
        }
      } else {
        // Pada 5 GHz & 6 GHz kanal terpisah 20 MHz; overlap terjadi jika channel width >= 40/80/160 MHz
        const widthChannels = Math.max(1, (Number(net.channelWidth) || 20) / 20);
        const span = (widthChannels - 1) * 4;
        if (span > 0 && diff <= span) {
          adjacentOverlapCount += 1;
          interferencePower += rssiWeight * 0.7;
        }
      }
    });

    return {
      coChannelCount,
      adjacentOverlapCount,
      interferencePower: Math.round(interferencePower),
      hasWide40Overlap
    };
  }

  function calculateChannelCongestion(targetChannel, band, networks) {
    const overlap = calculateChannelOverlap(targetChannel, band, networks);
    // Normalisasi congestion index (0 - 100%)
    const rawCongestion =
      overlap.coChannelCount * 22 +
      overlap.adjacentOverlapCount * 14 +
      Math.round(overlap.interferencePower * 0.25);

    const congestionPercent = Math.min(100, rawCongestion);
    let level = 'Low';
    if (congestionPercent >= 75) level = 'Critical';
    else if (congestionPercent >= 50) level = 'High';
    else if (congestionPercent >= 25) level = 'Moderate';

    return {
      ...overlap,
      congestionPercent,
      level
    };
  }

  function analyzeBandChannels(band, domainCode, networks) {
    const domain = REGULATORY_DOMAINS[domainCode] || REGULATORY_DOMAINS.ID;
    let channelList = domain.channels24;
    if (band === '5 GHz') channelList = domain.channels5;
    if (band === '6 GHz') channelList = domain.channels6;

    return channelList.map((ch) => {
      const stats = calculateChannelCongestion(ch, band, networks);
      return {
        channel: ch,
        band,
        frequency: WifiAnalyzer.getChannelFrequency(ch, band),
        ...stats
      };
    });
  }

  return {
    calculateChannelOverlap,
    calculateChannelCongestion,
    analyzeBandChannels
  };
})();