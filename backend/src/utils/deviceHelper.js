import { UAParser } from 'ua-parser-js';
import geoip from 'geoip-lite';

export const extractDeviceContext = (req) => {
  const userAgent = req.headers['user-agent'] || '';
  const parser = new UAParser(userAgent);
  const ua = parser.getResult();

  const rawType = ua.device?.type;
  const deviceType = rawType
    ? rawType.charAt(0).toUpperCase() + rawType.slice(1)
    : 'Desktop';

  const browser = ua.browser?.name || 'Unknown Browser';
  const os = ua.os?.name || 'Unknown OS';

  // Extract clean client IP behind proxies or localhost
  const forwarded = req.headers['x-forwarded-for'];
  let ipAddress = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket?.remoteAddress || req.ip || '127.0.0.1';

  if (ipAddress.startsWith('::ffff:')) {
    ipAddress = ipAddress.replace('::ffff:', '');
  }

  let approxLocation = 'Local / Private Network';
  if (ipAddress && ipAddress !== '127.0.0.1' && ipAddress !== '::1') {
    const geo = geoip.lookup(ipAddress);
    if (geo) {
      const parts = [geo.city, geo.region, geo.country].filter(Boolean);
      if (parts.length > 0) approxLocation = parts.join(', ');
    } else {
      approxLocation = 'Unknown Location';
    }
  }

  // VPN-safe fingerprint (ties to hardware/browser/OS, not shifting IP)
  const deviceFingerprint = `${deviceType}|${browser}|${os}`.toLowerCase();

  return {
    deviceType,
    browser,
    os,
    ipAddress,
    approxLocation,
    deviceFingerprint,
  };
};