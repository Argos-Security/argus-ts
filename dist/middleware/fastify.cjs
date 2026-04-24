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

// src/middleware/fastify.ts
var fastify_exports = {};
__export(fastify_exports, {
  createFastifyMiddleware: () => createFastifyMiddleware
});
module.exports = __toCommonJS(fastify_exports);

// src/utils/ip.ts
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

// src/middleware/fastify.ts
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
var createFastifyMiddleware = async (fastify, options) => {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID",
    checkBlocklist = true,
    // Use client's auto-detected environmentId (or passed value)
    environmentId = client.getEnvironmentId()
  } = options;
  fastify.addHook("preHandler", async (request, reply) => {
    if (excludePaths.some((path) => request.url.startsWith(path))) {
      return;
    }
    const clientIp = getClientIp(request, client.getConfig().trustedProxies);
    if (checkBlocklist && clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          reply.header("X-Argos-Verdict", "block");
          reply.header("X-Argos-Reason", "ip_blocked:" + result.reason);
          return reply.status(403).send({
            error: "blocked",
            reason: "IP blocked by Argos: " + result.reason
          });
        }
      } catch (error) {
        console.error("[Argos] Error checking blocklist:", error);
      }
    }
    const payload = {
      event_type: request.method.toLowerCase(),
      path: request.url,
      user_id: getUserId(request, identityHeader) || "anonymous",
      ip_address: clientIp,
      status: "success"
    };
    if (includeHeaders) {
      payload.headers = request.headers;
    }
    try {
      if (mode === "sync") {
        const event = await client.ingest(payload, {
          source: "middleware-fastify-sync",
          client_ip: clientIp,
          env_id: environmentId
        });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomaly_score !== void 0 ? `anomaly_score=${event.anomaly_score}` : "ingest_response";
        const decision = { verdict, reason };
        request.argosDecision = decision;
        if (verdict === "block") {
          return reply.status(403).send({ error: "blocked", reason });
        }
      } else {
        client.queueEvent(payload, {
          source: "middleware-fastify-async",
          client_ip: clientIp,
          env_id: environmentId
        });
      }
    } catch (error) {
      console.error("[Argos] Error processing request:", error);
    }
  });
  fastify.addHook("onSend", async (request, reply) => {
    const decision = request.argosDecision;
    reply.header("X-Argos-Verdict", (decision == null ? void 0 : decision.verdict) || "allow");
    reply.header("X-Argos-Reason", (decision == null ? void 0 : decision.reason) || (mode === "async" ? "async_pending" : "sync_complete"));
  });
};
function getClientIp(request, trustedProxies) {
  const directIp = request.ip || "unknown";
  return extractClientIp(
    directIp,
    request.headers["x-forwarded-for"],
    request.headers["x-real-ip"],
    trustedProxies
  );
}
function getUserId(request, header) {
  const userId = request.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createFastifyMiddleware
});
