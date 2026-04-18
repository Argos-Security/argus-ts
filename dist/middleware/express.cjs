"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/middleware/express.ts
var express_exports = {};
__export(express_exports, {
  createExpressMiddleware: () => createExpressMiddleware
});
module.exports = __toCommonJS(express_exports);
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
function createExpressMiddleware(client, options = {}) {
  const {
    mode = "async",
    includeHeaders = true,
    includeBody = false,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID"
  } = options;
  return async (req, res, next) => {
    if (excludePaths.some((path) => req.path.startsWith(path))) {
      return next();
    }
    const clientIp = getClientIp(req);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          res.setHeader("X-Jidar-Verdict", "block");
          res.setHeader("X-Jidar-Reason", "ip_blocked:" + result.reason);
          return res.status(403).json({
            error: "blocked",
            reason: "IP blocked by Jidar: " + result.reason
          });
        }
      } catch (error) {
        console.error("[Jidar] Error checking blocklist:", error);
      }
    }
    const payload = {
      event_type: req.method.toLowerCase(),
      path: req.path,
      user_id: getUserId(req, identityHeader) || "anonymous",
      ip_address: clientIp,
      status: "success"
    };
    if (includeHeaders) {
      payload.headers = req.headers;
    }
    if (includeBody && req.body) {
      payload.body = req.body;
    }
    try {
      if (mode === "sync") {
        const event = await client.ingest(payload, { source: "middleware-express-sync" });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomaly_score !== void 0 ? `anomaly_score=${event.anomaly_score}` : "ingest_response";
        const decision = { verdict, reason };
        req.jidarDecision = decision;
        if (verdict === "block") {
          return res.status(403).json({
            error: "blocked",
            reason
          });
        }
      } else {
        client.queueEvent(payload, { source: "middleware-express-async" });
      }
    } catch (error) {
      console.error("[Jidar] Error processing request:", error);
    }
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      res.setHeader("X-Jidar-Verdict", mode === "sync" ? req.jidarDecision?.verdict || "allow" : "allow");
      res.setHeader("X-Jidar-Reason", mode === "sync" ? req.jidarDecision?.reason || "sync_complete" : "async_pending");
      return originalJson(body);
    };
    next();
  };
}
function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers["x-real-ip"];
  if (realIp) {
    return realIp;
  }
  return req.ip || req.socket.remoteAddress || "unknown";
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createExpressMiddleware
});
//# sourceMappingURL=express.cjs.map