var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  ArgosAPIError: () => ArgosAPIError,
  ArgosAuthenticationError: () => ArgosAuthenticationError,
  ArgosCircuitOpenError: () => ArgosCircuitOpenError,
  ArgosClient: () => ArgosClient,
  ArgosError: () => ArgosError,
  ArgosRateLimitError: () => ArgosRateLimitError,
  ArgosTimeoutError: () => ArgosTimeoutError,
  ArgosValidationError: () => ArgosValidationError,
  argosClient: () => argosClient,
  argusFastify: () => createFastifyMiddleware,
  createClient: () => createClient,
  createClientSync: () => createClientSync,
  createExpressMiddleware: () => createExpressMiddleware,
  createKoaMiddleware: () => createKoaMiddleware,
  isAllowed: () => isAllowed,
  isBlocked: () => isBlocked,
  isPending: () => isPending,
  version: () => version
});
module.exports = __toCommonJS(index_exports);

// src/types.ts
var ArgosError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ArgosError";
  }
};
var ArgosAPIError = class extends ArgosError {
  statusCode;
  response;
  constructor(message, statusCode, response) {
    super(message);
    this.name = "ArgosAPIError";
    this.statusCode = statusCode;
    this.response = response;
  }
};
var ArgosAuthenticationError = class extends ArgosAPIError {
  constructor(message, statusCode, response) {
    super(message, statusCode, response);
    this.name = "ArgosAuthenticationError";
  }
};
var ArgosRateLimitError = class extends ArgosAPIError {
  retryAfter;
  constructor(message, statusCode, response, retryAfter) {
    super(message, statusCode, response);
    this.name = "ArgosRateLimitError";
    this.retryAfter = retryAfter;
  }
};
var ArgosTimeoutError = class extends ArgosError {
  constructor(message) {
    super(message);
    this.name = "ArgosTimeoutError";
  }
};
var ArgosCircuitOpenError = class extends ArgosError {
  constructor(message) {
    super(message);
    this.name = "ArgosCircuitOpenError";
  }
};
var ArgosValidationError = class extends ArgosError {
  constructor(message) {
    super(message);
    this.name = "ArgosValidationError";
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
var DEFAULT_BASE_URL = "https://argos-api.tachyonix.net";
var DEFAULT_TIMEOUT = 3e4;
var DEFAULT_MAX_RETRIES = 3;
var DEFAULT_RETRY_BASE_DELAY = 500;
var DEFAULT_RETRY_MAX_DELAY = 3e4;
var DEFAULT_CIRCUIT_BREAKER_THRESHOLD = 5;
var DEFAULT_CIRCUIT_BREAKER_TIMEOUT = 6e4;
var DEFAULT_QUEUE_SIZE = 1e3;
var ArgosClient = class _ArgosClient {
  config;
  failureCount = 0;
  lastFailureTime = 0;
  circuitOpen = false;
  eventQueue = [];
  queueLock = false;
  flushTimer;
  DEFAULT_FLUSH_INTERVAL = 5e3;
  constructor(options) {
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
      queueSize: options.queueSize ?? DEFAULT_QUEUE_SIZE,
      flushInterval: options.flushInterval ?? this.DEFAULT_FLUSH_INTERVAL,
      autoBlockOnBlock: options.autoBlockOnBlock ?? false,
      autoBlockTTL: options.autoBlockTTL ?? 36e5,
      trustedProxies: options.trustedProxies ?? [],
      environmentId: options.environmentId ?? ""
    };
    if (this.config.queueSize > 0) {
      this.startAutoFlush(options.flushInterval ?? this.DEFAULT_FLUSH_INTERVAL);
    }
  }
  /**
   * Initialize the client - must be called after construction if not providing environmentId.
   * This ensures environmentId is detected synchronously (like Python).
   * 
   * Example:
   *   const client = new ArgosClient({ apiKey: '...' });
   *   await client.initialize(); // Wait for environment detection
   */
  async initialize() {
    if (!this.config.environmentId) {
      await this.detectEnvironmentId();
    }
  }
  /**
   * Create a fully initialized client (recommended).
   * This ensures environment detection completes before returning.
   * 
   * Example:
   *   const client = await ArgosClient.create({ apiKey: '...' });
   */
  static async create(options) {
    const client = new _ArgosClient(options);
    await client.initialize();
    return client;
  }
  async detectEnvironmentId() {
    try {
      const url = new URL("/api/v1/me", this.config.baseURL);
      const response = await fetch(url.toString(), {
        method: "GET",
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(this.config.timeout)
      });
      if (response.status === 200) {
        const data = await response.json();
        if (data.environment_id) {
          this.config.environmentId = data.environment_id;
          console.info("[Argos] Auto-detected environmentId:", this.config.environmentId);
        }
      }
    } catch (error) {
      console.warn("[Argos] Could not auto-detect environmentId:", error);
    }
  }
  getEnvironmentId() {
    return this.config.environmentId;
  }
  /**
   * Get environment ID synchronously, triggering detection if not available.
   * Returns what we have (even if empty) - caller should handle empty case.
   */
  getEnvironmentIdOrEmpty() {
    if (!this.config.environmentId) {
      this.detectEnvironmentId().catch(() => {
      });
    }
    return this.config.environmentId;
  }
  getConfig() {
    return this.config;
  }
  getHeaders() {
    return {
      "Content-Type": "application/json",
      "X-API-Key": this.config.apiKey,
      "User-Agent": "Argos-SDK/1.0.0"
    };
  }
  isCircuitOpen() {
    if (!this.circuitOpen) return false;
    if (this.lastFailureTime) {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed > this.config.circuitBreakerTimeout) {
        console.log("[Argos] Circuit breaker: attempting reset");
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
      console.warn(`[Argos] Circuit breaker opened after ${this.failureCount} failures`);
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
      throw new ArgosCircuitOpenError("Circuit breaker is open. Too many recent failures.");
    }
    let lastError = new ArgosError("Unknown error");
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
          throw new ArgosAuthenticationError("Invalid API key", response.status, errorText);
        }
        if (response.status === 429) {
          const retryAfter = parseFloat(response.headers.get("Retry-After") || "60");
          throw new ArgosRateLimitError("Rate limit exceeded", response.status, errorText, retryAfter);
        }
        if (response.status >= 500) {
          throw new ArgosAPIError(`Server error: ${response.status}`, response.status, errorText);
        }
        throw new ArgosAPIError(`API error: ${response.status}`, response.status, errorText);
      } catch (error) {
        if (error instanceof ArgosError) {
          throw error;
        }
        if (error instanceof Error) {
          if (error.name === "TimeoutError" || error.message.includes("timeout")) {
            lastError = new ArgosTimeoutError(`Request timeout: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Argos] Request timeout, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }
          if (error.message.includes("Failed to fetch") || error.message.includes("NetworkError")) {
            lastError = new ArgosError(`Connection error: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Argos] Connection error, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }
        }
        lastError = new ArgosError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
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
   * Ingest a single event to the Argos API.
   */
  async ingest(payload, metadata) {
    const data = { payload };
    if (metadata) {
      data.metadata = metadata;
    }
    const response = await this.request("POST", "/api/v1/ingest", data);
    response.id = response.event_id || response.id || response.ID || "unknown";
    console.log("[Argos] Ingest response:", JSON.stringify(response), "autoBlockOnBlock:", this.config.autoBlockOnBlock);
    if (this.config.autoBlockOnBlock) {
      const verdict = (response.verdict || response.signal || "").toUpperCase();
      console.log("[Argos] Verdict:", verdict, "client_ip:", metadata == null ? void 0 : metadata.client_ip, "env_id:", metadata == null ? void 0 : metadata.env_id);
      if (verdict === "BLOCK" && (metadata == null ? void 0 : metadata.client_ip) && (metadata == null ? void 0 : metadata.env_id) && metadata.env_id.trim() !== "") {
        try {
          await this.blockIP(metadata.client_ip, metadata.env_id, "auto_blocked: ML verdict");
          console.log(`[Argos] Auto-blocked IP ${metadata.client_ip} after BLOCK verdict`);
        } catch (err) {
          console.error(`[Argos] Auto-block failed for IP ${metadata.client_ip}:`, err);
        }
      }
    }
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
      console.warn("[Argos] Event queue full, dropping oldest event");
      this.eventQueue.shift();
    }
    this.eventQueue.push({ payload, metadata });
  }
  /**
   * Start auto-flushing the event queue at the specified interval.
   */
  startAutoFlush(interval) {
    this.flushTimer = setInterval(async () => {
      try {
        await this.flushQueue();
      } catch (error) {
        console.error("[Argos] Auto-flush error:", error);
      }
    }, interval);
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
   * Check the health of the Argos API.
   */
  async healthCheck() {
    const response = await this.request("GET", "/health");
    return response;
  }
  /**
   * Check if an IP is blocked in Argos.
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
   * Check if a user_id is blocked in Argos.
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
   * Get all blocklist entries.
   */
  async getBlocklist() {
    const response = await this.request("GET", "/api/v1/admin/blocklist");
    return response;
  }
  /**
   * Block an IP address.
   */
  async blockIP(ip, environmentId, reason) {
    const data = {
      type: "ip",
      value: ip,
      environment_id: environmentId
    };
    if (reason) {
      data.reason = reason;
    }
    const response = await this.request("POST", "/api/v1/admin/blocklist", data);
    return response;
  }
  /**
   * Block a user.
   */
  async blockUser(userId, environmentId, reason) {
    const data = {
      type: "user",
      value: userId,
      environment_id: environmentId
    };
    if (reason) {
      data.reason = reason;
    }
    const response = await this.request("POST", "/api/v1/admin/blocklist", data);
    return response;
  }
  /**
   * Remove an entry from the blocklist.
   */
  async unblock(entryId) {
    await this.request("DELETE", `/api/v1/admin/blocklist/${entryId}`);
  }
  /**
   * Proxy a request to a third-party API through Argos.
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
  // close(): void {
  //   this.eventQueue = [];
  // }
};
async function createClient(options) {
  const client = new ArgosClient(options);
  await client.initialize();
  return client;
}
function createClientSync(options) {
  return new ArgosClient(options);
}
var argosClient = ArgosClient;

// src/utils/ip.ts
var net = __toESM(require("net"), 1);
function ipToLong(ip) {
  return ip.split(".").reduce((long, octet) => (long << 8) + parseInt(octet, 10), 0) >>> 0;
}
function normalizeIp(ip) {
  if (ip.startsWith("::ffff:")) {
    return ip.substring(7);
  }
  return ip;
}
function isIpInCidr(ipStr, cidr) {
  const ip = normalizeIp(ipStr);
  if (cidr === ip) return true;
  if (!cidr.includes("/")) return false;
  const [subnetStr, maskStr] = cidr.split("/");
  const subnet = normalizeIp(subnetStr);
  const maskInt = parseInt(maskStr, 10);
  if (net.isIPv4(ip) && net.isIPv4(subnet)) {
    const ipLong = ipToLong(ip);
    const subLong = ipToLong(subnet);
    const bitMask = maskInt === 0 ? 0 : -1 << 32 - maskInt >>> 0;
    return (ipLong & bitMask) === (subLong & bitMask);
  }
  if (net.isIPv6(ip) && net.isIPv6(subnet)) {
    if (maskInt === 128) return ip === subnet;
  }
  return false;
}
function extractClientIp(directIpStr, xForwardedFor, xRealIp, trustedProxies) {
  const directIp = normalizeIp(directIpStr || "unknown");
  if (!trustedProxies || trustedProxies.length === 0) {
    return directIp;
  }
  const isTrusted = trustedProxies.some((cidr) => isIpInCidr(directIp, cidr));
  if (!isTrusted) {
    return directIp;
  }
  if (xForwardedFor) {
    const headerStr = Array.isArray(xForwardedFor) ? xForwardedFor[0] : xForwardedFor;
    const parts = headerStr.split(",").map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const normalizedPart = normalizeIp(part);
      if (!trustedProxies.some((cidr) => isIpInCidr(normalizedPart, cidr))) {
        if (net.isIP(normalizedPart)) {
          return normalizedPart;
        }
      }
    }
  }
  if (xRealIp) {
    const realIp = normalizeIp(Array.isArray(xRealIp) ? xRealIp[0] : xRealIp);
    if (net.isIP(realIp)) {
      return realIp;
    }
  }
  return directIp;
}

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
    checkBlocklist = true
  } = options;
  return async (req, res, next) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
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

// src/middleware/fastify.ts
var DEFAULT_EXCLUDE_PATHS2 = ["/health", "/metrics", "/_health"];
var createFastifyMiddleware = async (fastify, options) => {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS2,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  fastify.addHook("preHandler", async (request, reply) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some((path) => request.url.startsWith(path))) {
      return;
    }
    const clientIp = getClientIp2(request, client.getConfig().trustedProxies);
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
      user_id: getUserId2(request, identityHeader) || "anonymous",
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
function getClientIp2(request, trustedProxies) {
  const directIp = request.ip || "unknown";
  return extractClientIp(
    directIp,
    request.headers["x-forwarded-for"],
    request.headers["x-real-ip"],
    trustedProxies
  );
}
function getUserId2(request, header) {
  const userId = request.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}

// src/middleware/koa.ts
var DEFAULT_EXCLUDE_PATHS3 = ["/health", "/metrics", "/_health"];
function createKoaMiddleware(options) {
  const clientConfig = options.client.getConfig();
  const {
    client,
    mode = "async",
    includeHeaders = true,
    excludePaths = DEFAULT_EXCLUDE_PATHS3,
    identityHeader = "X-User-ID",
    checkBlocklist = true
  } = options;
  return async (ctx, next) => {
    const environmentId = options.environmentId || client.getEnvironmentId();
    if (excludePaths.some((path) => ctx.path.startsWith(path))) {
      return next();
    }
    const clientIp = getClientIp3(ctx, client.getConfig().trustedProxies);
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
      user_id: getUserId3(ctx, identityHeader) || "anonymous",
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
function getClientIp3(ctx, trustedProxies) {
  const directIp = ctx.ip || "unknown";
  return extractClientIp(
    directIp,
    ctx.headers["x-forwarded-for"],
    ctx.headers["x-real-ip"],
    trustedProxies
  );
}
function getUserId3(ctx, header) {
  const userId = ctx.headers[header.toLowerCase()];
  if (userId) return userId;
  return void 0;
}

// src/index.ts
var version = "1.0.0";
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosCircuitOpenError,
  ArgosClient,
  ArgosError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosValidationError,
  argosClient,
  argusFastify,
  createClient,
  createClientSync,
  createExpressMiddleware,
  createKoaMiddleware,
  isAllowed,
  isBlocked,
  isPending,
  version
});
