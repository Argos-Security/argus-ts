// src/middleware/next.ts
import { NextResponse } from "next/server";

// src/utils/ip.ts
import * as net from "net";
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

// src/middleware/next.ts
var DEFAULT_EXCLUDE_PATHS = ["/_next", "/static", "/api/_health", "/favicon.ico"];
function createNextMiddleware(options) {
  const {
    client,
    mode = "async",
    excludePaths = DEFAULT_EXCLUDE_PATHS
  } = options;
  return async (request) => {
    if (excludePaths.some((path) => request.nextUrl.pathname.startsWith(path))) {
      return NextResponse.next();
    }
    const clientIp = getClientIp(request, client.getConfig().trustedProxies);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          const response2 = NextResponse.json(
            { error: "blocked", reason: "IP blocked by argos: " + result.reason },
            { status: 403 }
          );
          response2.headers.set("X-argos-Verdict", "block");
          response2.headers.set("X-argos-Reason", "ip_blocked:" + result.reason);
          return response2;
        }
      } catch (error) {
        console.error("[argos] Error checking blocklist:", error);
      }
    }
    const payload = {
      event_type: request.method.toLowerCase(),
      path: request.nextUrl.pathname,
      user_id: getUserId(request) || "anonymous",
      ip_address: clientIp,
      status: "success",
      headers: Object.fromEntries(request.headers.entries())
    };
    try {
      if (mode === "sync") {
        const event = await client.ingest(payload, { source: "middleware-next-sync" });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomaly_score !== void 0 ? `anomaly_score=${event.anomaly_score}` : "ingest_response";
        if (verdict === "block") {
          return NextResponse.json(
            { error: "blocked", reason },
            { status: 403 }
          );
        }
      } else {
        client.queueEvent(payload, { source: "middleware-next-async" });
      }
    } catch (error) {
      console.error("[argos] Error processing request:", error);
    }
    const response = NextResponse.next();
    response.headers.set("X-argos-Verdict", "allow");
    response.headers.set("X-argos-Reason", mode === "async" ? "async_pending" : "sync_complete");
    return response;
  };
}
function getClientIp(request, trustedProxies) {
  const directIp = request.ip || "unknown";
  return extractClientIp(
    directIp,
    request.headers.get("x-forwarded-for") || void 0,
    request.headers.get("x-real-ip") || void 0,
    trustedProxies
  );
}
function getUserId(request) {
  for (const header of ["x-user-id", "x-auth-user-id", "x-user-id"]) {
    const value = request.headers.get(header);
    if (value) return value;
  }
  return void 0;
}
export {
  createNextMiddleware
};
//# sourceMappingURL=next.js.map