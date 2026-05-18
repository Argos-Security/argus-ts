import {
  extractClientIp
} from "./chunk-JB44OFLE.js";

// src/argos/middleware/fastify.ts
import fp from "fastify-plugin";
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
var createFastifyMiddleware = fp(async (fastify, options) => {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  fastify.addHook("preHandler", async (request, reply) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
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
        user_id: getUserId(request, identityHeader) || "anonymous",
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
export {
  createFastifyMiddleware
};
