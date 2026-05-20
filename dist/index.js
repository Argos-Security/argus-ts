import {
  ArgosClient,
  BlockEntityUseCase,
  BlocklistCache,
  CircuitBreaker,
  ConsoleDiagnostics,
  FetchArgosTransport,
  FetchSpecSource,
  NullDiagnostics,
  OpenApiSpec,
  OpenApiValidator,
  RetryCalculator,
  RetryStrategy,
  SpecValidationService,
  SystemClock,
  VERDICT_ALLOW,
  VERDICT_BLOCK,
  VERDICT_FLAG,
  VERDICT_PENDING,
  Verdict,
  argosClient,
  calculateDelay,
  createClient,
  createClientSync,
  isSuccess,
  validateIP,
  validateMetadata,
  validateRFC3339,
  validateUUID
} from "./chunk-OMV2T26W.js";
import {
  Decision,
  isAllowed,
  isBlocked,
  isPending
} from "./chunk-R4ZLI5FH.js";
import {
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosCircuitOpenError,
  ArgosError,
  ArgosQueueFullError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosValidationError,
  Event,
  normalizeEventResponse
} from "./chunk-6IWR75EG.js";

// src/utils/ip.ts
import * as net from "net";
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

// src/middleware/express.ts
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
function createExpressMiddleware(client, options = {}) {
  const clientConfig = client.getConfig();
  const {
    mode = "async",
    includeHeaders = true,
    includeBody = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  return async (req, res, next) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some((path) => req.path.startsWith(path))) {
      return next();
    }
    const clientIp = getClientIp(req, client.getConfig().trustedProxies);
    if (checkBlocklist && clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          res.setHeader("X-Argos-Verdict", "block");
          res.setHeader("X-Argos-Reason", "ip_blocked:" + result.reason);
          return res.status(403).json({
            error: "blocked",
            reason: "IP blocked by Argos: " + result.reason
          });
        }
      } catch (error) {
        console.error("[Argos] Error checking blocklist:", error);
      }
    }
    let requestBody = null;
    if (includeBody && req.body) {
      requestBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    }
    const payload = {
      event: {
        type: "http_request",
        method: req.method,
        path: req.path,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      },
      actor: {
        user_id: getUserId(req, identityHeader) || "anonymous",
        ip: clientIp,
        ua: req.headers["user-agent"] || ""
      },
      data: {
        headers: includeHeaders ? req.headers : {},
        query: req.query || {},
        body: requestBody || "",
        content_length: req.get("content-length") ? parseInt(req.get("content-length")) : 0,
        is_ajax: req.xhr || req.headers["accept"] && req.headers["accept"].includes("application/json")
      }
    };
    try {
      if (mode === "sync") {
        const event = await client.ingest(payload, {
          source: "middleware-express-sync",
          client_ip: clientIp,
          env_id: environmentId
        });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomaly_score !== void 0 ? `anomaly_score=${event.anomaly_score}` : "ingest_response";
        const decision = { verdict, reason };
        req.argosDecision = decision;
        if (verdict === "block") {
          res.setHeader("X-Argos-Verdict", "block");
          res.setHeader("X-Argos-Reason", reason);
          return res.status(403).json({
            error: "blocked",
            reason
          });
        }
      } else {
        client.ingest(payload, {
          source: "middleware-express-async",
          client_ip: clientIp,
          env_id: environmentId
        }).catch((err) => {
          console.error("[Argos] Async ingest error:", err);
        });
      }
    } catch (error) {
      console.error("[Argos] Error processing request:", error);
    }
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      var _a, _b;
      res.setHeader("X-Argos-Verdict", mode === "sync" ? ((_a = req.argosDecision) == null ? void 0 : _a.verdict) || "allow" : "allow");
      res.setHeader("X-Argos-Reason", mode === "sync" ? ((_b = req.argosDecision) == null ? void 0 : _b.reason) || "sync_complete" : "async_pending");
      return originalJson(body);
    };
    next();
  };
}
function getClientIp(req, trustedProxies) {
  const directIp = req.ip || req.socket.remoteAddress || "unknown";
  return extractClientIp(
    directIp,
    req.headers["x-forwarded-for"],
    req.headers["x-real-ip"],
    trustedProxies
  );
}
function getUserId(req, header) {
  const userId = req.headers[header.toLowerCase()];
  if (userId) return userId;
  for (const h of ["x-user-id", "x-auth-user-id", "remote-user"]) {
    const value = req.headers[h];
    if (value) return value;
  }
  return void 0;
}

// src/middleware/fastify.ts
import fp from "fastify-plugin";
var DEFAULT_EXCLUDE_PATHS2 = ["/health", "/metrics", "/_health"];
var createFastifyMiddleware = fp(async (fastify, options) => {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS2,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  fastify.addHook("preHandler", async (request, reply) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some((path) => request.url.startsWith(path))) {
      return;
    }
    const clientIp = getClientIp2(request, client.getConfig().trustedProxies);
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
    let requestBody = null;
    if (options.includeBody !== false && request.body) {
      requestBody = typeof request.body === "string" ? request.body : JSON.stringify(request.body);
    }
    const payload = {
      event: {
        type: "http_request",
        method: request.method,
        path: request.url,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      },
      actor: {
        user_id: getUserId2(request, identityHeader) || "anonymous",
        ip: clientIp,
        ua: request.headers["user-agent"] || ""
      },
      data: {
        headers: includeHeaders ? request.headers : {},
        query: request.query || {},
        body: requestBody || "",
        content_length: request.headers["content-length"] ? parseInt(request.headers["content-length"]) : 0,
        is_ajax: request.headers["x-requested-with"] === "XMLHttpRequest" || request.headers["accept"] && request.headers["accept"].includes("application/json")
      }
    };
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
}, {
  name: "argos-fastify",
  fastify: ">=4.x"
});
function getClientIp2(request, trustedProxies) {
  const directIp = request.ip || "unknown";
  return extractClientIp(
    directIp,
    request.headers["x-forwarded-for"],
    request.headers["x-real-ip"],
    trustedProxies
  );
}
function getUserId2(request, header) {
  const userId = request.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}

// src/middleware/koa.ts
var DEFAULT_EXCLUDE_PATHS3 = ["/health", "/metrics", "/_health"];
function createKoaMiddleware(options) {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS3,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  return async (ctx, next) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some((path) => ctx.path.startsWith(path))) {
      return next();
    }
    const clientIp = getClientIp3(ctx, client.getConfig().trustedProxies);
    if (checkBlocklist && clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          ctx.set("X-Argos-Verdict", "block");
          ctx.set("X-Argos-Reason", "ip_blocked:" + result.reason);
          ctx.status = 403;
          ctx.body = { error: "blocked", reason: "IP blocked by Argos: " + result.reason };
          return;
        }
      } catch (error) {
        console.error("[Argos] Error checking blocklist:", error);
      }
    }
    let requestBody = null;
    if (options.includeBody !== false && ctx.request.body) {
      requestBody = typeof ctx.request.body === "string" ? ctx.request.body : JSON.stringify(ctx.request.body);
    }
    const payload = {
      event: {
        type: "http_request",
        method: ctx.method,
        path: ctx.path,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      },
      actor: {
        user_id: getUserId3(ctx, identityHeader) || "anonymous",
        ip: clientIp,
        ua: ctx.headers["user-agent"] || ""
      },
      data: {
        headers: includeHeaders ? ctx.headers : {},
        query: ctx.query || {},
        body: requestBody || "",
        content_length: ctx.headers["content-length"] ? parseInt(ctx.headers["content-length"]) : 0,
        is_ajax: ctx.headers["x-requested-with"] === "XMLHttpRequest" || ctx.headers["accept"] && ctx.headers["accept"].includes("application/json")
      }
    };
    try {
      if (mode === "sync") {
        const event = await client.ingest(payload, {
          source: "middleware-koa-sync",
          client_ip: clientIp,
          env_id: environmentId
        });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomaly_score !== void 0 ? `anomaly_score=${event.anomaly_score}` : "ingest_response";
        const decision2 = { verdict, reason };
        ctx.argosDecision = decision2;
        if (verdict === "block") {
          ctx.set("X-Argos-Verdict", "block");
          ctx.set("X-Argos-Reason", reason);
          ctx.status = 403;
          ctx.body = { error: "blocked", reason };
          return;
        }
      } else {
        client.queueEvent(payload, {
          source: "middleware-koa-async",
          client_ip: clientIp,
          env_id: environmentId
        });
      }
    } catch (error) {
      console.error("[Argos] Error processing request:", error);
    }
    await next();
    const decision = ctx.argosDecision;
    ctx.set("X-Argos-Verdict", (decision == null ? void 0 : decision.verdict) || "allow");
    ctx.set("X-Argos-Reason", (decision == null ? void 0 : decision.reason) || (mode === "async" ? "async_pending" : "sync_complete"));
  };
}
function getClientIp3(ctx, trustedProxies) {
  const directIp = ctx.ip || "unknown";
  return extractClientIp(
    directIp,
    ctx.headers["x-forwarded-for"],
    ctx.headers["x-real-ip"],
    trustedProxies
  );
}
function getUserId3(ctx, header) {
  const userId = ctx.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}

// src/index.ts
var TransportError = class extends Error {
  constructor(message, statusCode, response) {
    super(message);
    this.statusCode = statusCode;
    this.response = response;
    this.name = "TransportError";
  }
};
var version = "1.1.6";
export {
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosCircuitOpenError,
  ArgosClient,
  ArgosError,
  ArgosQueueFullError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosValidationError,
  BlocklistCache,
  BlockEntityUseCase as BlocklistManager,
  CircuitBreaker,
  ArgosCircuitOpenError as CircuitOpenError,
  ConsoleDiagnostics,
  Decision,
  Event,
  FetchArgosTransport,
  FetchSpecSource,
  FetchArgosTransport as HTTPTransport,
  NullDiagnostics,
  OpenApiSpec,
  OpenApiValidator,
  RetryCalculator,
  RetryStrategy,
  SpecValidationService,
  SystemClock,
  TransportError,
  VERDICT_ALLOW,
  VERDICT_BLOCK,
  VERDICT_FLAG,
  VERDICT_PENDING,
  Verdict,
  argosClient,
  createFastifyMiddleware as argusFastify,
  calculateDelay,
  createClient,
  createClientSync,
  createExpressMiddleware,
  createFastifyMiddleware,
  createKoaMiddleware,
  isAllowed,
  isBlocked,
  isPending,
  isSuccess,
  normalizeEventResponse,
  validateIP,
  validateMetadata,
  validateRFC3339,
  validateUUID,
  version
};
