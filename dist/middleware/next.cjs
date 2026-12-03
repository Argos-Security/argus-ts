"use strict";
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

// src/middleware/next.ts
var next_exports = {};
__export(next_exports, {
  createNextMiddleware: () => createNextMiddleware
});
module.exports = __toCommonJS(next_exports);
var import_server = require("next/server");

// src/utils/ip.ts
var net = __toESM(require("net"), 1);
function ipToLong(ip) {
  return ip.split(".").reduce((long, octet) => (long << 8) + parseInt(octet, 10), 0) >>> 0;
}
function normalizeIp(ip) {
  return ip.startsWith("::ffff:") ? ip.substring(7) : ip;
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
  if (!trustedProxies || trustedProxies.length === 0) return directIp;
  const isTrusted = trustedProxies.some((cidr) => isIpInCidr(directIp, cidr));
  if (!isTrusted) return directIp;
  if (xForwardedFor) {
    const headerStr = Array.isArray(xForwardedFor) ? xForwardedFor[0] : xForwardedFor;
    const parts = headerStr.split(",").map((s) => s.trim()).filter(Boolean);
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

// src/middleware/next.ts
var DEFAULT_EXCLUDE_PATHS = ["/_next", "/static", "/api/_health", "/favicon.ico"];
function createNextMiddleware(options) {
  const {
    client,
    mode = "async",
    excludePaths = DEFAULT_EXCLUDE_PATHS
  } = options;
  return async (request) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some((path) => request.nextUrl.pathname.startsWith(path))) {
      return import_server.NextResponse.next();
    }
    const clientIp = getClientIp(request, client.getConfig().trustedProxies);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          const response2 = import_server.NextResponse.json(
            { error: "blocked", reason: "IP blocked by Argos: " + result.reason },
            { status: 403 }
          );
          response2.headers.set("X-Argos-Verdict", "block");
          response2.headers.set("X-Argos-Reason", "ip_blocked:" + result.reason);
          return response2;
        }
      } catch (error) {
        console.error("[Argos] Error checking blocklist:", error);
      }
    }
    const payload = {
      event: {
        type: "http_request",
        method: request.method,
        path: request.nextUrl.pathname,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      },
      actor: {
        user_id: getUserId(request) || "anonymous",
        ip: clientIp,
        ua: request.headers.get("user-agent") || ""
      },
      data: {
        headers: headersToObject(request.headers),
        query: Object.fromEntries(request.nextUrl.searchParams.entries()),
        body: "",
        // Body access in Edge Middleware is limited/streaming
        content_length: parseInt(request.headers.get("content-length") || "0"),
        is_ajax: request.headers.get("x-requested-with") === "XMLHttpRequest" || request.headers.get("accept")?.includes("application/json")
      }
    };
    let argosDecision;
    try {
      if (mode === "sync") {
        const event = await client.ingest(payload, {
          source: "middleware-next-sync",
          client_ip: clientIp,
          env_id: environmentId
        });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomalyScore !== null ? `anomaly_score=${event.anomalyScore}` : "ingest_response";
        argosDecision = { verdict, reason };
        if (verdict === "block") {
          return import_server.NextResponse.json(
            { error: "blocked", reason },
            {
              status: 403,
              headers: {
                "X-Argos-Verdict": "block",
                "X-Argos-Reason": reason
              }
            }
          );
        }
      } else {
        client.queueEvent(payload, {
          source: "middleware-next-async",
          client_ip: clientIp,
          env_id: environmentId
        });
      }
    } catch (error) {
      console.error("[Argos] Error processing request:", error);
    }
    const response = import_server.NextResponse.next();
    response.headers.set("X-Argos-Verdict", argosDecision?.verdict ?? "allow");
    response.headers.set(
      "X-Argos-Reason",
      argosDecision?.reason ?? (mode === "async" ? "async_pending" : "sync_complete")
    );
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
  for (const header of ["x-user-id", "x-auth-user-id", "remote-user"]) {
    const value = request.headers.get(header);
    if (value) return value;
  }
  return void 0;
}
function headersToObject(headers) {
  const out = {};
  headers.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createNextMiddleware
});
