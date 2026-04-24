import {
  extractClientIp
} from "./chunk-CDO2VRVG.js";

// src/middleware/fastify.ts
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
var createFastifyMiddleware = async (fastify, options) => {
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
  fastify.addHook("preHandler", async (request, reply) => {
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
    const payload = {
      event_type: request.method.toLowerCase(),
      path: request.url,
      user_id: getUserId(request, identityHeader) || "anonymous",
      ip_address: clientIp,
      status: "success"
    };
    if (includeHeaders) {
      payload.headers = request.headers;
    }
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
};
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
