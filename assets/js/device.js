/**
 * NEO WiFi Analyst - Ethical Browser & Network Device Inspector
 * Hanya membaca properti standar navigator tanpa fingerprinting invasif.
 */

const DeviceInspector = (() => {
  function getDeviceInfo(deviceId = 'DEV-LOCAL') {
    const ua = navigator.userAgent || 'N/A';
    let browser = 'Unknown Browser';
    if (ua.includes('Firefox/')) browser = 'Mozilla Firefox';
    else if (ua.includes('Edg/')) browser = 'Microsoft Edge';
    else if (ua.includes('Chrome/')) browser = 'Google Chrome';
    else if (ua.includes('Safari/') && !ua.includes('Chrome')) browser = 'Apple Safari';

    let platform = navigator.platform || 'Unknown OS';
    if (/Android/i.test(ua)) platform = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) platform = 'iOS';
    else if (/Windows/i.test(ua)) platform = 'Windows';
    else if (/Mac/i.test(ua)) platform = 'macOS';
    else if (/Linux/i.test(ua)) platform = 'Linux';

    const isMobile = /Mobi|Android|iPhone|iPad/i.test(ua);
    const deviceType = /iPad|Tablet/i.test(ua) ? 'Tablet' : (isMobile ? 'Smartphone' : 'Desktop / Workstation');
    const netInfo = ScannerBridge.getBrowserNetworkInfo();

    return {
      deviceId,
      browser,
      platform,
      deviceType,
      screenSize: `${window.screen.width} x ${window.screen.height} px`,
      userAgent: ua,
      connectionType: netInfo.effectiveType !== 'N/A'
        ? `${netInfo.effectiveType.toUpperCase()} (~${netInfo.downlinkMbps} Mbps, RTT ${netInfo.rttMs} ms)`
        : 'N/A (Network Information API tidak didukung browser ini)',
      onlineStatus: navigator.onLine ? 'Online' : 'Offline'
    };
  }

  return { getDeviceInfo };
})();