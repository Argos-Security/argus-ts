import {
  extractClientIp
} from "./chunk-6OWFZZM2.js";

// src/middleware/next.ts
import { NextResponse } from "next/server";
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
      return NextResponse.next();
    }
    const clientIp = getClientIp(request, client.getConfig().trustedProxies);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          const response2 = NextResponse.json(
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
          return NextResponse.json(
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
    const response = NextResponse.next();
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
export {
  createNextMiddleware
};
