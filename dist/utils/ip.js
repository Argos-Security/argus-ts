"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeIp = normalizeIp;
exports.isIpInCidr = isIpInCidr;
exports.extractClientIp = extractClientIp;
const net = require("node:net");
function ipToLong(ip) {
    return ip.split('.').reduce((long, octet) => (long << 8) + parseInt(octet, 10), 0) >>> 0;
}
function normalizeIp(ip) {
    if (ip.startsWith('::ffff:')) {
        return ip.substring(7);
    }
    return ip;
}
function isIpInCidr(ipStr, cidr) {
    const ip = normalizeIp(ipStr);
    if (cidr === ip)
        return true;
    if (!cidr.includes('/'))
        return false;
    const [subnetStr, maskStr] = cidr.split('/');
    const subnet = normalizeIp(subnetStr);
    const maskInt = parseInt(maskStr, 10);
    if (net.isIPv4(ip) && net.isIPv4(subnet)) {
        const ipLong = ipToLong(ip);
        const subLong = ipToLong(subnet);
        const bitMask = maskInt === 0 ? 0 : (-1 << (32 - maskInt)) >>> 0;
        return (ipLong & bitMask) === (subLong & bitMask);
    }
    if (net.isIPv6(ip) && net.isIPv6(subnet)) {
        if (maskInt === 128)
            return ip === subnet;
        // Simplistic fallback for IPv6
    }
    return false;
}
function extractClientIp(directIpStr, xForwardedFor, xRealIp, trustedProxies) {
    const directIp = normalizeIp(directIpStr || 'unknown');
    if (!trustedProxies || trustedProxies.length === 0) {
        return directIp;
    }
    const isTrusted = trustedProxies.some(cidr => isIpInCidr(directIp, cidr));
    if (!isTrusted) {
        return directIp;
    }
    if (xForwardedFor) {
        const headerStr = Array.isArray(xForwardedFor) ? xForwardedFor[0] : xForwardedFor;
        const parts = headerStr.split(',').map(s => s.trim()).filter(Boolean);
        // Left-to-right processing per user instruction
        for (const part of parts) {
            const normalizedPart = normalizeIp(part);
            if (!trustedProxies.some(cidr => isIpInCidr(normalizedPart, cidr))) {
                if (net.isIP(normalizedPart)) {
                    return normalizedPart;
                }
            }
        }
    }
    if (xRealIp) {
        const realIp = normalizeIp(Array.isArray(xRealIp) ? xRealIp[0] : xRealIp);
        if (net.isIP(realIp)) {
            return realIp;
        }
    }
    return directIp;
}
