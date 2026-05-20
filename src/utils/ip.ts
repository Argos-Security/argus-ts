import * as net from 'node:net';

function ipToLong(ip: string): number {
  return ip.split('.').reduce((long, octet) => (long << 8) + parseInt(octet, 10), 0) >>> 0;
}

export function normalizeIp(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.substring(7) : ip;
}

export function isIpInCidr(ipStr: string, cidr: string): boolean {
  const ip = normalizeIp(ipStr);
  if (cidr === ip) return true;
  if (!cidr.includes('/')) return false;

  const [subnetStr, maskStr] = cidr.split('/');
  const subnet = normalizeIp(subnetStr);
  const maskInt = parseInt(maskStr, 10);

  if (net.isIPv4(ip) && net.isIPv4(subnet)) {
    const ipLong  = ipToLong(ip);
    const subLong = ipToLong(subnet);
    const bitMask = maskInt === 0 ? 0 : (-1 << (32 - maskInt)) >>> 0;
    return (ipLong & bitMask) === (subLong & bitMask);
  }
  if (net.isIPv6(ip) && net.isIPv6(subnet)) {
    if (maskInt === 128) return ip === subnet;
  }
  return false;
}

export function extractClientIp(
  directIpStr: string,
  xForwardedFor: string | string[] | undefined,
  xRealIp: string | string[] | undefined,
  trustedProxies?: string[],
): string {
  const directIp = normalizeIp(directIpStr || 'unknown');
  if (!trustedProxies || trustedProxies.length === 0) return directIp;

  const isTrusted = trustedProxies.some((cidr) => isIpInCidr(directIp, cidr));
  if (!isTrusted) return directIp;

  if (xForwardedFor) {
    const headerStr = Array.isArray(xForwardedFor) ? xForwardedFor[0] : xForwardedFor;
    const parts = headerStr.split(',').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const np = normalizeIp(part);
      if (!trustedProxies.some((cidr) => isIpInCidr(np, cidr)) && net.isIP(np)) return np;
    }
  }

  if (xRealIp) {
    const realIp = normalizeIp(Array.isArray(xRealIp) ? xRealIp[0] : xRealIp);
    if (net.isIP(realIp)) return realIp;
  }

  return directIp;
}
