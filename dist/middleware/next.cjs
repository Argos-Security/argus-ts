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

// src/middleware/next.ts
var next_exports = {};
__export(next_exports, {
  createNextMiddleware: () => createNextMiddleware
});
module.exports = __toCommonJS(next_exports);
var import_server = require("next/server");
var DEFAULT_EXCLUDE_PATHS = ["/_next", "/static", "/api/_health", "/favicon.ico"];
function createNextMiddleware(options) {
  const {
    client,
    mode = "async",
    excludePaths = DEFAULT_EXCLUDE_PATHS
  } = options;
  return async (request) => {
    if (excludePaths.some((path) => request.nextUrl.pathname.startsWith(path))) {
      return import_server.NextResponse.next();
    }
    const clientIp = getClientIp(request);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          const response2 = import_server.NextResponse.json(
            { error: "blocked", reason: "IP blocked by Jidar: " + result.reason },
            { status: 403 }
          );
          response2.headers.set("X-Jidar-Verdict", "block");
          response2.headers.set("X-Jidar-Reason", "ip_blocked:" + result.reason);
          return response2;
        }
      } catch (error) {
        console.error("[Jidar] Error checking blocklist:", error);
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
          return import_server.NextResponse.json(
            { error: "blocked", reason },
            { status: 403 }
          );
        }
      } else {
        client.queueEvent(payload, { source: "middleware-next-async" });
      }
    } catch (error) {
      console.error("[Jidar] Error processing request:", error);
    }
    const response = import_server.NextResponse.next();
    response.headers.set("X-Jidar-Verdict", "allow");
    response.headers.set("X-Jidar-Reason", mode === "async" ? "async_pending" : "sync_complete");
    return response;
  };
}
function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "unknown";
}
function getUserId(request) {
  for (const header of ["x-user-id", "x-auth-user-id", "x-user-id"]) {
    const value = request.headers.get(header);
    if (value) return value;
  }
  return void 0;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createNextMiddleware
});
//# sourceMappingURL=next.cjs.map