var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/utils/ip.ts
var ip_exports = {};
__export(ip_exports, {
  extractClientIp: () => extractClientIp,
  isIpInCidr: () => isIpInCidr,
  normalizeIp: () => normalizeIp
});
module.exports = __toCommonJS(ip_exports);
var net = __toESM(require("net"), 1);
function ipToLong(ip) {
  return ip.split(".").reduce((long, octet) => (long << 8) + parseInt(octet, 10), 0) >>> 0;
}
function normalizeIp(ip) {
  if (ip.startsWith("::ffff:")) {
    return ip.substring(7);
  }
  return ip;
}
function isIpInCidr(ipStr, cidr) {
  const ip = normalizeIp(ipStr);
  if (cidr === ip) return true;
  if (!cidr.includes("/")) return false;
  const [subnetStr, maskStr] = cidr.split("/");
  const subnet = normalizeIp(subnetStr);
  const maskInt = parseInt(maskStr, 10);
  if (net.isIPv4(ip) && net.isIPv4(subnet)) {
    const ipLong = ipToLong(ip);
    const subLong = ipToLong(subnet);
    const bitMask = maskInt === 0 ? 0 : -1 << 32 - maskInt >>> 0;
    return (ipLong & bitMask) === (subLong & bitMask);
  }
  if (net.isIPv6(ip) && net.isIPv6(subnet)) {
    if (maskInt === 128) return ip === subnet;
  }
  return false;
}
function extractClientIp(directIpStr, xForwardedFor, xRealIp, trustedProxies) {
  const directIp = normalizeIp(directIpStr || "unknown");
  if (!trustedProxies || trustedProxies.length === 0) {
    return directIp;
  }
  const isTrusted = trustedProxies.some((cidr) => isIpInCidr(directIp, cidr));
  if (!isTrusted) {
    return directIp;
  }
  if (xForwardedFor) {
    const headerStr = Array.isArray(xForwardedFor) ? xForwardedFor[0] : xForwardedFor;
    const parts = headerStr.split(",").map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const normalizedPart = normalizeIp(part);
      if (!trustedProxies.some((cidr) => isIpInCidr(normalizedPart, cidr))) {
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  extractClientIp,
  isIpInCidr,
  normalizeIp
});
