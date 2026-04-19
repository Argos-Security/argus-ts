// src/middleware/koa.ts
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
function createKoaMiddleware(options) {
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID"
  } = options;
  return async (ctx, next) => {
    if (excludePaths.some((path) => ctx.path.startsWith(path))) {
      return next();
    }
    const clientIp = getClientIp(ctx);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          ctx.set("X-Argus-Verdict", "block");
          ctx.set("X-Argus-Reason", "ip_blocked:" + result.reason);
          ctx.status = 403;
          ctx.body = { error: "blocked", reason: "IP blocked by Argus: " + result.reason };
          return;
        }
      } catch (error) {
        console.error("[Argus] Error checking blocklist:", error);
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
        const event = await client.ingest(payload, { source: "middleware-koa-sync" });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomaly_score !== void 0 ? `anomaly_score=${event.anomaly_score}` : "ingest_response";
        const decision2 = { verdict, reason };
        ctx.argusDecision = decision2;
        if (verdict === "block") {
          ctx.status = 403;
          ctx.body = { error: "blocked", reason };
          return;
        }
      } else {
        client.queueEvent(payload, { source: "middleware-koa-async" });
      }
    } catch (error) {
      console.error("[Argus] Error processing request:", error);
    }
    await next();
    const decision = ctx.argusDecision;
    ctx.set("X-Argus-Verdict", decision?.verdict || "allow");
    ctx.set("X-Argus-Reason", decision?.reason || (mode === "async" ? "async_pending" : "sync_complete"));
  };
}
function getClientIp(ctx) {
  const forwarded = ctx.headers["x-forwarded-for"];
  if (forwarded) return forwarded.split(",")[0].trim();
  return ctx.ip || "unknown";
}
function getUserId(ctx, header) {
  const userId = ctx.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}
export {
  createKoaMiddleware
};
//# sourceMappingURL=koa.js.map