import {
  extractClientIp
} from "./chunk-6OWFZZM2.js";

// src/middleware/koa.ts
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
function createKoaMiddleware(options) {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  return async (ctx, next) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some((path) => ctx.path.startsWith(path))) {
      return next();
    }
    const clientIp = getClientIp(ctx, client.getConfig().trustedProxies);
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
        user_id: getUserId(ctx, identityHeader) || "anonymous",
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
function getClientIp(ctx, trustedProxies) {
  const directIp = ctx.ip || "unknown";
  return extractClientIp(
    directIp,
    ctx.headers["x-forwarded-for"],
    ctx.headers["x-real-ip"],
    trustedProxies
  );
}
function getUserId(ctx, header) {
  const userId = ctx.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}
export {
  createKoaMiddleware
};
