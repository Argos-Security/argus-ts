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

// src/index.ts
var src_exports = {};
__export(src_exports, {
  JidarAPIError: () => JidarAPIError,
  JidarAuthenticationError: () => JidarAuthenticationError,
  JidarCircuitOpenError: () => JidarCircuitOpenError,
  JidarClient: () => JidarClient,
  JidarError: () => JidarError,
  JidarRateLimitError: () => JidarRateLimitError,
  JidarTimeoutError: () => JidarTimeoutError,
  JidarValidationError: () => JidarValidationError,
  createClient: () => createClient,
  createExpressMiddleware: () => createExpressMiddleware,
  createKoaMiddleware: () => createKoaMiddleware,
  createNextMiddleware: () => createNextMiddleware,
  isAllowed: () => isAllowed,
  isBlocked: () => isBlocked,
  isPending: () => isPending,
  jidarFastify: () => jidarFastify,
  version: () => version
});
module.exports = __toCommonJS(src_exports);

// src/types.ts
var JidarError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "JidarError";
  }
};
var JidarAPIError = class extends JidarError {
  constructor(message, statusCode, response) {
    super(message);
    this.name = "JidarAPIError";
    this.statusCode = statusCode;
    this.response = response;
  }
};
var JidarAuthenticationError = class extends JidarAPIError {
  constructor(message, statusCode, response) {
    super(message, statusCode, response);
    this.name = "JidarAuthenticationError";
  }
};
var JidarRateLimitError = class extends JidarAPIError {
  constructor(message, statusCode, response, retryAfter) {
    super(message, statusCode, response);
    this.name = "JidarRateLimitError";
    this.retryAfter = retryAfter;
  }
};
var JidarTimeoutError = class extends JidarError {
  constructor(message) {
    super(message);
    this.name = "JidarTimeoutError";
  }
};
var JidarCircuitOpenError = class extends JidarError {
  constructor(message) {
    super(message);
    this.name = "JidarCircuitOpenError";
  }
};
var JidarValidationError = class extends JidarError {
  constructor(message) {
    super(message);
    this.name = "JidarValidationError";
  }
};
function isAllowed(decision) {
  return decision.verdict.toLowerCase() === "allow";
}
function isBlocked(decision) {
  return decision.verdict.toLowerCase() === "block";
}
function isPending(decision) {
  return decision.verdict.toLowerCase() === "pending";
}

// src/client.ts
var DEFAULT_BASE_URL = "http://localhost:7656";
var DEFAULT_TIMEOUT = 3e4;
var DEFAULT_MAX_RETRIES = 3;
var DEFAULT_RETRY_BASE_DELAY = 500;
var DEFAULT_RETRY_MAX_DELAY = 3e4;
var DEFAULT_CIRCUIT_BREAKER_THRESHOLD = 5;
var DEFAULT_CIRCUIT_BREAKER_TIMEOUT = 6e4;
var DEFAULT_QUEUE_SIZE = 1e3;
var JidarClient = class {
  constructor(options) {
    this.failureCount = 0;
    this.lastFailureTime = 0;
    this.circuitOpen = false;
    this.eventQueue = [];
    this.queueLock = false;
    this.config = {
      apiKey: options.apiKey,
      baseURL: options.baseURL ?? DEFAULT_BASE_URL,
      timeout: options.timeout ?? DEFAULT_TIMEOUT,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      retryStrategy: options.retryStrategy ?? "exponential",
      retryBaseDelay: options.retryBaseDelay ?? DEFAULT_RETRY_BASE_DELAY,
      retryMaxDelay: options.retryMaxDelay ?? DEFAULT_RETRY_MAX_DELAY,
      retryJitter: options.retryJitter ?? true,
      circuitBreakerThreshold: options.circuitBreakerThreshold ?? DEFAULT_CIRCUIT_BREAKER_THRESHOLD,
      circuitBreakerTimeout: options.circuitBreakerTimeout ?? DEFAULT_CIRCUIT_BREAKER_TIMEOUT,
      queueSize: options.queueSize ?? DEFAULT_QUEUE_SIZE
    };
  }
  getHeaders() {
    return {
      "Content-Type": "application/json",
      "X-API-Key": this.config.apiKey,
      "User-Agent": "Jidar-TS-SDK/1.0.0"
    };
  }
  isCircuitOpen() {
    if (!this.circuitOpen) return false;
    if (this.lastFailureTime) {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed > this.config.circuitBreakerTimeout) {
        console.log("[Jidar] Circuit breaker: attempting reset");
        this.circuitOpen = false;
        this.failureCount = 0;
        return false;
      }
    }
    return true;
  }
  recordFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.config.circuitBreakerThreshold) {
      this.circuitOpen = true;
      console.warn(`[Jidar] Circuit breaker opened after ${this.failureCount} failures`);
    }
  }
  recordSuccess() {
    this.failureCount = 0;
    this.circuitOpen = false;
  }
  calculateDelay(attempt) {
    let delay;
    if (this.config.retryStrategy === "linear") {
      delay = this.config.retryBaseDelay * attempt;
    } else {
      delay = this.config.retryBaseDelay * Math.pow(2, attempt - 1);
    }
    delay = Math.min(delay, this.config.retryMaxDelay);
    if (this.config.retryJitter) {
      delay = delay * (0.5 + Math.random() * 0.5);
    }
    return delay;
  }
  async request(method, endpoint, body, params) {
    if (this.isCircuitOpen()) {
      throw new JidarCircuitOpenError("Circuit breaker is open. Too many recent failures.");
    }
    let lastError = new JidarError("Unknown error");
    const url = new URL(endpoint, this.config.baseURL);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
    }
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        const response = await fetch(url.toString(), {
          method,
          headers: this.getHeaders(),
          body: body ? JSON.stringify(body) : void 0,
          signal: AbortSignal.timeout(this.config.timeout)
        });
        this.recordSuccess();
        if (response.status === 200 || response.status === 201) {
          const data = await response.json();
          return data;
        }
        if (response.status === 403 && endpoint === "/api/v1/ingest") {
          const data = await response.json();
          return data;
        }
        const errorText = await response.text();
        if (response.status === 401) {
          throw new JidarAuthenticationError("Invalid API key", response.status, errorText);
        }
        if (response.status === 429) {
          const retryAfter = parseFloat(response.headers.get("Retry-After") || "60");
          throw new JidarRateLimitError("Rate limit exceeded", response.status, errorText, retryAfter);
        }
        if (response.status >= 500) {
          throw new JidarAPIError(`Server error: ${response.status}`, response.status, errorText);
        }
        throw new JidarAPIError(`API error: ${response.status}`, response.status, errorText);
      } catch (error) {
        if (error instanceof JidarError) {
          throw error;
        }
        if (error instanceof Error) {
          if (error.name === "TimeoutError" || error.message.includes("timeout")) {
            lastError = new JidarTimeoutError(`Request timeout: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Jidar] Request timeout, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }
          if (error.message.includes("Failed to fetch") || error.message.includes("NetworkError")) {
            lastError = new JidarError(`Connection error: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Jidar] Connection error, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }
        }
        lastError = new JidarError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
        this.recordFailure();
        throw lastError;
      }
    }
    throw lastError;
  }
  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  /**
   * Ingest a single event to the Jidar API.
   */
  async ingest(payload, metadata) {
    const data = { payload };
    if (metadata) {
      data.metadata = metadata;
    }
    const response = await this.request("POST", "/api/v1/ingest", data);
    response.id = response.event_id || response.id || response.ID || "unknown";
    return response;
  }
  /**
   * Ingest multiple events in a single batch request.
   */
  async ingestBatch(payloads, metadata) {
    const data = { payloads };
    if (metadata) {
      data.metadata = metadata;
    }
    const response = await this.request("POST", "/api/v1/ingest/batch", data);
    return response;
  }
  /**
   * Get the decision/verdict for an event.
   */
  async getDecision(eventId) {
    const response = await this.request("GET", `/api/v1/events/${eventId}/decision`);
    return response;
  }
  /**
   * Queue an event for later processing.
   * Useful for high-throughput scenarios.
   */
  queueEvent(payload, metadata) {
    if (this.eventQueue.length >= this.config.queueSize) {
      console.warn("[Jidar] Event queue full, dropping oldest event");
      this.eventQueue.shift();
    }
    this.eventQueue.push({ payload, metadata });
  }
  /**
   * Flush all queued events to the API.
   */
  async flushQueue() {
    if (this.eventQueue.length === 0) {
      return [];
    }
    const events = [...this.eventQueue];
    this.eventQueue.length = 0;
    const payloads = events.map((e) => e.payload);
    const metadata = events.map((e) => e.metadata).filter((m) => m !== void 0);
    if (metadata.length > 0) {
      return this.ingestBatch(payloads, metadata);
    } else {
      return this.ingestBatch(payloads);
    }
  }
  /**
   * Check the health of the Jidar API.
   */
  async healthCheck() {
    const response = await this.request("GET", "/health");
    return response;
  }
  /**
   * Check if an IP is blocked in Jidar.
   */
  async isBlocked(ip) {
    const response = await this.request(
      "GET",
      "/api/v1/admin/blocklist/ip/check",
      void 0,
      { ip }
    );
    return response;
  }
  /**
   * Check if a user_id is blocked in Jidar.
   */
  async isUserBlocked(userId) {
    const response = await this.request(
      "GET",
      "/api/v1/admin/blocklist/user/check",
      void 0,
      { user_id: userId }
    );
    return response;
  }
  /**
   * Check if an IP or user_id is blocked.
   */
  async checkAccess(ip, userId) {
    const status = {
      ip_blocked: false,
      ip_reason: "",
      user_blocked: false,
      user_reason: "",
      blocked: false,
      block_reason: ""
    };
    if (ip) {
      const result = await this.isBlocked(ip);
      if (result.blocked) {
        status.ip_blocked = true;
        status.ip_reason = result.reason || "";
        status.blocked = true;
        status.block_reason = result.reason || "";
      }
    }
    if (userId) {
      const result = await this.isUserBlocked(userId);
      if (result.blocked) {
        status.user_blocked = true;
        status.user_reason = result.reason || "";
        status.blocked = true;
        if (!status.block_reason) {
          status.block_reason = result.reason || "";
        } else {
          status.block_reason = `${status.block_reason}; ${result.reason || ""}`;
        }
      }
    }
    return status;
  }
  /**
   * Proxy a request to a third-party API through Jidar.
   * Applies security checks (IP/user blocklist) before forwarding.
   */
  async proxy(options) {
    const data = {
      url: options.url,
      method: options.method,
      headers: options.headers || {},
      body: options.body
    };
    const response = await this.request("POST", "/api/v1/proxy", data);
    return response;
  }
  /**
   * Close the client and release resources.
   */
  close() {
    this.eventQueue = [];
  }
};
function createClient(options) {
  return new JidarClient(options);
}

// src/middleware/express.ts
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

// src/middleware/fastify.ts
var DEFAULT_EXCLUDE_PATHS2 = ["/health", "/metrics", "/_health"];
var jidarFastify = async (fastify, options) => {
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS2,
    identityHeader = "X-User-ID"
  } = options;
  fastify.addHook("preHandler", async (request, reply) => {
    if (excludePaths.some((path) => request.url.startsWith(path))) {
      return;
    }
    const clientIp = getClientIp2(request);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          reply.header("X-Jidar-Verdict", "block");
          reply.header("X-Jidar-Reason", "ip_blocked:" + result.reason);
          return reply.status(403).send({
            error: "blocked",
            reason: "IP blocked by Jidar: " + result.reason
          });
        }
      } catch (error) {
        console.error("[Jidar] Error checking blocklist:", error);
      }
    }
    const payload = {
      event_type: request.method.toLowerCase(),
      path: request.url,
      user_id: getUserId2(request, identityHeader) || "anonymous",
      ip_address: clientIp,
      status: "success"
    };
    if (includeHeaders) {
      payload.headers = request.headers;
    }
    try {
      if (mode === "sync") {
        const event = await client.ingest(payload, { source: "middleware-fastify-sync" });
        const signal = event.verdict || event.signal || "ALLOW";
        const verdict = signal.toLowerCase() === "block" ? "block" : "allow";
        const reason = event.anomaly_score !== void 0 ? `anomaly_score=${event.anomaly_score}` : "ingest_response";
        const decision = { verdict, reason };
        request.jidarDecision = decision;
        if (verdict === "block") {
          return reply.status(403).send({ error: "blocked", reason });
        }
      } else {
        client.queueEvent(payload, { source: "middleware-fastify-async" });
      }
    } catch (error) {
      console.error("[Jidar] Error processing request:", error);
    }
  });
  fastify.addHook("onSend", async (request, reply) => {
    const decision = request.jidarDecision;
    reply.header("X-Jidar-Verdict", decision?.verdict || "allow");
    reply.header("X-Jidar-Reason", decision?.reason || (mode === "async" ? "async_pending" : "sync_complete"));
  });
};
function getClientIp2(request) {
  const forwarded = request.headers["x-forwarded-for"];
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.ip || "unknown";
}
function getUserId2(request, header) {
  const userId = request.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}

// src/middleware/koa.ts
var DEFAULT_EXCLUDE_PATHS3 = ["/health", "/metrics", "/_health"];
function createKoaMiddleware(options) {
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS3,
    identityHeader = "X-User-ID"
  } = options;
  return async (ctx, next) => {
    if (excludePaths.some((path) => ctx.path.startsWith(path))) {
      return next();
    }
    const clientIp = getClientIp3(ctx);
    if (clientIp && clientIp !== "unknown") {
      try {
        const result = await client.isBlocked(clientIp);
        if (result.blocked) {
          ctx.set("X-Jidar-Verdict", "block");
          ctx.set("X-Jidar-Reason", "ip_blocked:" + result.reason);
          ctx.status = 403;
          ctx.body = { error: "blocked", reason: "IP blocked by Jidar: " + result.reason };
          return;
        }
      } catch (error) {
        console.error("[Jidar] Error checking blocklist:", error);
      }
    }
    const payload = {
      event_type: ctx.method.toLowerCase(),
      path: ctx.path,
      user_id: getUserId3(ctx, identityHeader) || "anonymous",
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
        ctx.jidarDecision = decision2;
        if (verdict === "block") {
          ctx.status = 403;
          ctx.body = { error: "blocked", reason };
          return;
        }
      } else {
        client.queueEvent(payload, { source: "middleware-koa-async" });
      }
    } catch (error) {
      console.error("[Jidar] Error processing request:", error);
    }
    await next();
    const decision = ctx.jidarDecision;
    ctx.set("X-Jidar-Verdict", decision?.verdict || "allow");
    ctx.set("X-Jidar-Reason", decision?.reason || (mode === "async" ? "async_pending" : "sync_complete"));
  };
}
function getClientIp3(ctx) {
  const forwarded = ctx.headers["x-forwarded-for"];
  if (forwarded) return forwarded.split(",")[0].trim();
  return ctx.ip || "unknown";
}
function getUserId3(ctx, header) {
  const userId = ctx.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}

// src/middleware/next.ts
var import_server = require("next/server");
var DEFAULT_EXCLUDE_PATHS4 = ["/_next", "/static", "/api/_health", "/favicon.ico"];
function createNextMiddleware(options) {
  const {
    client,
    mode = "async",
    excludePaths = DEFAULT_EXCLUDE_PATHS4
  } = options;
  return async (request) => {
    if (excludePaths.some((path) => request.nextUrl.pathname.startsWith(path))) {
      return import_server.NextResponse.next();
    }
    const clientIp = getClientIp4(request);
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
      user_id: getUserId4(request) || "anonymous",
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
function getClientIp4(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "unknown";
}
function getUserId4(request) {
  for (const header of ["x-user-id", "x-auth-user-id", "x-user-id"]) {
    const value = request.headers.get(header);
    if (value) return value;
  }
  return void 0;
}

// src/index.ts
var version = "1.0.0";
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  JidarAPIError,
  JidarAuthenticationError,
  JidarCircuitOpenError,
  JidarClient,
  JidarError,
  JidarRateLimitError,
  JidarTimeoutError,
  JidarValidationError,
  createClient,
  createExpressMiddleware,
  createKoaMiddleware,
  createNextMiddleware,
  isAllowed,
  isBlocked,
  isPending,
  jidarFastify,
  version
});
//# sourceMappingURL=index.cjs.map