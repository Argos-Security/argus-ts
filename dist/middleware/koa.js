import {
  extractClientIp
} from "./chunk-CDO2VRVG.js";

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
    checkBlocklist = true,
    // Use client's auto-detected environmentId (or passed value)
    environmentId = client.getEnvironmentId()
  } = options;
  return async (ctx, next) => {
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
    const payload = {
      event_type: ctx.method.toLowerCase(),
      path: ctx.path,
      user_id: getUserId(ctx, identityHeader) || "anonymous",
      ip_address: clientIp,
      status: "success"
    };
    if (includeHeaders) {
      payload.headers = ctx.headers;
    }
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
