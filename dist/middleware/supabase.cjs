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

// src/argos/middleware/supabase.ts
var supabase_exports = {};
__export(supabase_exports, {
  createSupabaseMiddleware: () => createSupabaseMiddleware
});
module.exports = __toCommonJS(supabase_exports);
var DEFAULT_EXCLUDE_PATHS = ["/health", "/_health"];
function createSupabaseMiddleware(client, options = {}) {
  const {
    mode = "async",
    includeHeaders = true,
    includeBody = false,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  return (handler) => {
    return async (req) => {
      const environmentId = options.environmentId || client.getEnvironmentId();
      const url = new URL(req.url);
      const path = url.pathname;
      if (excludePaths.some((p) => path.startsWith(p))) {
        return handler(req);
      }
      const clientIp = extractIp(req);
      const userId = extractUserId(req, identityHeader);
      if (checkBlocklist && clientIp && clientIp !== "unknown") {
        try {
          const result = await client.isBlocked(clientIp);
          if (result.blocked) {
            return blockedResponse(
              `IP blocked by Argos: ${result.reason}`,
              `ip_blocked:${result.reason}`
            );
          }
        } catch (error) {
          console.error("[Argos] Error checking blocklist:", error);
        }
      }
      let bodyStr = "";
      let requestForDownstream = req;
      if (includeBody) {
        try {
          const cloned = req.clone();
          bodyStr = await cloned.text();
        } catch (_) {
        }
      }
      const headers = {};
      if (includeHeaders) {
        req.headers.forEach((value, key) => {
          headers[key] = value;
        });
      }
      const payload = {
        event: {
          type: "http_request",
          method: req.method,
          path,
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        },
        actor: {
          user_id: userId || "anonymous",
          ip: clientIp,
          ua: req.headers.get("user-agent") || ""
        },
        data: {
          headers,
          query: Object.fromEntries(url.searchParams),
          body: bodyStr,
          content_length: parseInt(req.headers.get("content-length") || "0", 10),
          is_ajax: req.headers.get("x-requested-with") === "XMLHttpRequest" || (req.headers.get("accept") || "").includes("application/json")
        }
      };
      let argosDecision;
      try {
        if (mode === "sync") {
          const event = await client.ingest(payload, {
            source: "middleware-supabase-sync",
            client_ip: clientIp,
            env_id: environmentId
          });
          const signal = event.verdict || event.signal || "ALLOW";
          const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
          const reason = event.anomalyScore != null ? `anomaly_score=${event.anomalyScore}` : "ingest_response";
          argosDecision = { verdict, reason };
          if (verdict === "block") {
            return blockedResponse(reason, reason);
          }
        } else {
          client.ingest(payload, {
            source: "middleware-supabase-async",
            client_ip: clientIp,
            env_id: environmentId
          }).catch((err) => {
            console.error("[Argos] Async ingest error:", err);
          });
        }
      } catch (error) {
        console.error("[Argos] Error processing request:", error);
      }
      const response = await handler(requestForDownstream);
      const verdictHeaders = new Headers(response.headers);
      if (mode === "sync" && argosDecision) {
        verdictHeaders.set("X-Argos-Verdict", argosDecision.verdict);
        verdictHeaders.set("X-Argos-Reason", argosDecision.reason ?? "");
      } else if (mode === "async") {
        verdictHeaders.set("X-Argos-Verdict", "allow");
        verdictHeaders.set("X-Argos-Reason", "async_pending");
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: verdictHeaders
      });
    };
  };
}
function blockedResponse(reason, headerReason) {
  return new Response(
    JSON.stringify({ error: "blocked", reason }),
    {
      status: 403,
      headers: {
        "content-type": "application/json",
        "X-Argos-Verdict": "block",
        "X-Argos-Reason": headerReason
      }
    }
  );
}
function extractIp(req) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}
function extractUserId(req, identityHeader) {
  const lower = identityHeader.toLowerCase();
  const direct = req.headers.get(lower);
  if (direct) return direct;
  for (const h of ["x-user-id", "x-auth-user-id", "remote-user"]) {
    const v = req.headers.get(h);
    if (v) return v;
  }
  return void 0;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createSupabaseMiddleware
});
