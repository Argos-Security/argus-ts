import {
  extractClientIp
} from "./chunk-CDO2VRVG.js";

// src/middleware/express.ts
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
function createExpressMiddleware(client, options = {}) {
  const clientConfig = client.getConfig();
  const {
    mode = "async",
    includeHeaders = true,
    includeBody = false,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID",
    checkBlocklist = true,
    // Use client's auto-detected environmentId, or trigger detection
    environmentId = client.getEnvironmentIdOrEmpty()
  } = options;
  return async (req, res, next) => {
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
      event_type: req.method.toLowerCase(),
      path: req.path,
      user_id: getUserId(req, identityHeader) || "anonymous",
      ip_address: clientIp,
      status: "success"
    };
    if (includeHeaders) {
      payload.headers = req.headers;
    }
    if (requestBody) {
      payload.body = requestBody;
    }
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
export {
  createExpressMiddleware
};
