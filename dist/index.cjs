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
  BlocklistManager: () => BlocklistManager,
  CircuitBreaker: () => CircuitBreaker,
  CircuitOpenError: () => CircuitOpenError,
  Event: () => Event,
  HTTPTransport: () => HTTPTransport,
  RetryCalculator: () => RetryCalculator,
  RetryStrategy: () => RetryStrategy,
  TransportError: () => TransportError,
  argosClient: () => argosClient,
  argusFastify: () => createFastifyMiddleware,
  calculateDelay: () => calculateDelay,
  createClient: () => createClient,
  createClientSync: () => createClientSync,
  createExpressMiddleware: () => createExpressMiddleware,
  createKoaMiddleware: () => createKoaMiddleware,
  isAllowed: () => isAllowed,
  isBlocked: () => isBlocked,
  isPending: () => isPending,
  normalizeEventResponse: () => normalizeEventResponse,
  version: () => version
});
module.exports = __toCommonJS(index_exports);

// src/argos/core/circuit.ts
var CircuitOpenError = class extends Error {
  constructor(message = "Circuit breaker is open") {
    super(message);
    this.name = "CircuitOpenError";
  }
};
var CircuitBreaker = class {
  constructor(config = { threshold: 5, timeout: 6e4 }) {
    this.config = config;
  }
  failureCount = 0;
  lastFailureTime = 0;
  circuitOpen = false;
  isOpen() {
    if (!this.circuitOpen) return false;
    if (this.lastFailureTime) {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed > this.config.timeout) {
        console.log("[Argos] Circuit breaker: attempting reset");
        this.circuitOpen = false;
        this.failureCount = 0;
        return false;
      }
    }
    return true;
  }
  recordSuccess() {
    this.failureCount = 0;
    this.circuitOpen = false;
  }
  recordFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.config.threshold) {
      this.circuitOpen = true;
      console.warn(`[Argos] Circuit breaker opened after ${this.failureCount} failures`);
    }
  }
  get failureCountValue() {
    return this.failureCount;
  }
  reset() {
    this.failureCount = 0;
    this.circuitOpen = false;
    this.lastFailureTime = 0;
  }
};

// src/argos/core/retry.ts
var RetryStrategy = /* @__PURE__ */ ((RetryStrategy2) => {
  RetryStrategy2["NONE"] = "none";
  RetryStrategy2["EXPONENTIAL"] = "exponential";
  RetryStrategy2["LINEAR"] = "linear";
  return RetryStrategy2;
})(RetryStrategy || {});
var RetryCalculator = class {
  constructor(config) {
    this.config = config;
  }
  calculateDelay(attempt) {
    let delay;
    if (this.config.strategy === "linear" /* LINEAR */) {
      delay = this.config.baseDelay * attempt;
    } else if (this.config.strategy === "exponential" /* EXPONENTIAL */) {
      delay = this.config.baseDelay * Math.pow(2, attempt - 1);
    } else {
      delay = this.config.baseDelay;
    }
    delay = Math.min(delay, this.config.maxDelay);
    if (this.config.jitter) {
      delay = delay * (0.5 + Math.random() * 0.5);
    }
    return delay;
  }
};
function calculateDelay(attempt, strategy = "exponential" /* EXPONENTIAL */, baseDelay = 500, maxDelay = 3e4, jitter = true) {
  const calc = new RetryCalculator({
    strategy,
    baseDelay,
    maxDelay,
    jitter,
    maxRetries: 3
  });
  return calc.calculateDelay(attempt);
}

// src/argos/core/transport.ts
var TransportError = class extends Error {
  constructor(message, statusCode, response) {
    super(message);
    this.statusCode = statusCode;
    this.response = response;
    this.name = "TransportError";
  }
};
var HTTPTransport = class {
  constructor(config) {
    this.config = config;
  }
  async request(method, endpoint, jsonData, params) {
    const url = new URL(endpoint, this.config.baseURL);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
    }
    const response = await fetch(url.toString(), {
      method,
      headers: this.config.headers,
      body: jsonData ? JSON.stringify(jsonData) : void 0,
      signal: AbortSignal.timeout(this.config.timeout)
    });
    const body = await response.text();
    const headers = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    if (!response.ok) {
      throw new TransportError(
        `Transport error: ${response.status}`,
        response.status,
        body
      );
    }
    return JSON.parse(body);
  }
  async get(endpoint, params) {
    return this.request("GET", endpoint, void 0, params);
  }
  async post(endpoint, jsonData) {
    return this.request("POST", endpoint, jsonData);
  }
  async delete(endpoint) {
    return this.request("DELETE", endpoint);
  }
};

// src/argos/core/blocklist.ts
var BlocklistManager = class {
  constructor(requestFn) {
    this.requestFn = requestFn;
  }
  async isBlocked(ip) {
    const response = await this.requestFn(
      "GET",
      "/api/v1/admin/blocklist/ip/check",
      void 0,
      { ip }
    );
    return { blocked: response.blocked, reason: response.reason };
  }
  async isUserBlocked(userId) {
    const response = await this.requestFn(
      "GET",
      "/api/v1/admin/blocklist/user/check",
      void 0,
      { user_id: userId }
    );
    return { blocked: response.blocked, reason: response.reason };
  }
  async getAll() {
    const response = await this.requestFn("GET", "/api/v1/admin/blocklist");
    return response;
  }
  async blockIP(ip, environmentId, reason) {
    const data = {
      type: "ip",
      value: ip,
      environment_id: environmentId
    };
    if (reason) {
      data.reason = reason;
    }
    return this.requestFn("POST", "/api/v1/admin/blocklist", data);
  }
  async blockUser(userId, environmentId, reason) {
    const data = {
      type: "user",
      value: userId,
      environment_id: environmentId
    };
    if (reason) {
      data.reason = reason;
    }
    return this.requestFn("POST", "/api/v1/admin/blocklist", data);
  }
  async unblock(entryId) {
    await this.requestFn("DELETE", `/api/v1/admin/blocklist/${entryId}`);
  }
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
        status.ip_reason = result.reason;
        status.blocked = true;
        status.block_reason = result.reason;
      }
    }
    if (userId) {
      const result = await this.isUserBlocked(userId);
      if (result.blocked) {
        status.user_blocked = true;
        status.user_reason = result.reason;
        status.blocked = true;
        if (!status.block_reason) {
          status.block_reason = result.reason;
        } else {
          status.block_reason = `${status.block_reason}; ${result.reason}`;
        }
      }
    }
    return status;
  }
};

// src/argos/utils/errors.ts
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
  constructor(message = "Circuit breaker is open") {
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

// src/argos/models/decision.ts
function isAllowed(decision) {
  return decision.verdict === "allow";
}
function isBlocked(decision) {
  return decision.verdict === "block";
}
function isPending(decision) {
  return decision.verdict === "pending";
}

// src/argos/models/event.ts
var Event = class {
  id;
  eventId;
  sessionId;
  environmentId;
  time;
  payload;
  session;
  environment;
  decision;
  investigations;
  signal;
  anomalyScore;
  constructor(data) {
    this.id = data.id ?? data.event_id ?? null;
    this.eventId = data.event_id ?? null;
    this.sessionId = data.session_id ?? null;
    this.environmentId = data.environment_id ?? null;
    this.time = data.time ?? null;
    this.payload = data.payload ?? null;
    this.session = data.session ?? null;
    this.environment = data.environment ?? null;
    this.decision = data.decision ?? null;
    this.investigations = data.investigations ?? null;
    const rawSignal = data.signal ?? data["verdict"];
    this.signal = rawSignal ?? null;
    this.anomalyScore = data.anomaly_score ?? null;
  }
  get verdict() {
    return this.signal ?? "pending";
  }
  get eventType() {
    if (this.payload && typeof this.payload === "object") {
      return this.payload.event_type ?? "unknown";
    }
    return "unknown";
  }
};
function normalizeEventResponse(data) {
  return new Event({
    id: data.id ?? data.event_id,
    event_id: data.event_id,
    session_id: data.session_id ?? data.sessionID,
    environment_id: data.environment_id ?? data.environmentID,
    time: data.time ?? data.created_at ?? data.Time,
    payload: data.payload,
    anomaly_score: data.anomaly_score,
    signal: data.signal ?? data.verdict
  });
}

// src/types.ts
var ArgosError2 = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ArgosError";
  }
};
var ArgosValidationError2 = class extends ArgosError2 {
  constructor(message) {
    super(message);
    this.name = "ArgosValidationError";
  }
};

// src/validation/validator.ts
function validateRFC3339(value) {
  if (!value) return true;
  try {
    const date = new Date(value);
    return !isNaN(date.getTime()) && value.includes("T");
  } catch {
    return false;
  }
}
function validateIP(value) {
  if (!value) return true;
  const ipv4Pattern = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  const ipv6Pattern = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?::(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?$/;
  return ipv4Pattern.test(value) || ipv6Pattern.test(value);
}
function validateUUID(value) {
  if (!value) return true;
  const uuidPattern = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  return uuidPattern.test(value);
}
function validateMetadata(metadata) {
  const errors = [];
  const extId = metadata.externalID || metadata.external_id;
  if (!extId) {
    errors.push({ field: "externalID", message: "cannot be empty" });
  } else if (String(extId).length > 512) {
    errors.push({ field: "externalID", message: "exceeds maximum length" });
  }
  const envId = metadata.env_id || metadata.environment_id;
  if (envId && !validateUUID(String(envId))) {
    errors.push({ field: "env_id", message: "must be a valid UUID" });
  }
  const clientIp = metadata.client_ip || metadata.ipAddress;
  if (clientIp && !validateIP(String(clientIp))) {
    errors.push({ field: "client_ip", message: "invalid IP address format" });
  }
  const timestamp = metadata.timestamp || metadata.time;
  if (timestamp && !validateRFC3339(String(timestamp))) {
    errors.push({ field: "timestamp", message: "must be a valid RFC3339 datetime" });
  }
  const ua = metadata.userAgent || metadata.user_agent;
  if (ua && String(ua).length > 1024) {
    errors.push({ field: "userAgent", message: "exceeds maximum length" });
  }
  const sid = metadata.sessionID || metadata.session_id;
  if (sid && String(sid).length > 256) {
    errors.push({ field: "sessionID", message: "exceeds maximum length" });
  }
  if (errors.length > 0) {
    throw new ArgosValidationError2("Validation failed", 400, JSON.stringify(errors));
  }
}

// src/argos/client.ts
var DEFAULT_BASE_URL = "https://api.argossecops.com";
var DEFAULT_TIMEOUT = 3e4;
var DEFAULT_MAX_RETRIES = 3;
var DEFAULT_RETRY_BASE_DELAY = 500;
var DEFAULT_RETRY_MAX_DELAY = 3e4;
var DEFAULT_CIRCUIT_BREAKER_THRESHOLD = 5;
var DEFAULT_CIRCUIT_BREAKER_TIMEOUT = 6e4;
var DEFAULT_QUEUE_SIZE = 1e3;
var ArgosClient = class _ArgosClient {
  config;
  circuitBreaker;
  retryCalculator;
  eventQueue = [];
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
    this.circuitBreaker = new CircuitBreaker({
      threshold: this.config.circuitBreakerThreshold,
      timeout: this.config.circuitBreakerTimeout
    });
    this.retryCalculator = new RetryCalculator({
      strategy: this.config.retryStrategy === "linear" ? "linear" /* LINEAR */ : "exponential" /* EXPONENTIAL */,
      baseDelay: this.config.retryBaseDelay,
      maxDelay: this.config.retryMaxDelay,
      jitter: this.config.retryJitter,
      maxRetries: this.config.maxRetries
    });
    if (this.config.queueSize > 0) {
      this.startAutoFlush(options.flushInterval ?? this.DEFAULT_FLUSH_INTERVAL);
    }
    if (!this.config.environmentId) {
      this.detectEnvironmentId().catch(() => {
      });
    }
  }
  async initialize() {
    if (!this.config.environmentId) {
      await this.detectEnvironmentId();
    }
  }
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
      "User-Agent": "Argos-TypeScript-SDK/1.0.0",
      "X-Argos-Schema-Version": "2"
    };
  }
  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  async request(method, endpoint, body, params) {
    if (this.circuitBreaker.isOpen()) {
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
        this.circuitBreaker.recordSuccess();
        if (response.status === 200 || response.status === 201) {
          const data = await response.json();
          return data;
        }
        if (response.status === 403) {
          const data = await response.json().catch(() => ({}));
          if (data && (data.event_id || data.id)) {
            return data;
          }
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
              const delay = this.retryCalculator.calculateDelay(attempt + 1);
              console.warn(`[Argos] Request timeout, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.circuitBreaker.recordFailure();
            }
            continue;
          }
          if (error.message.includes("Failed to fetch") || error.message.includes("NetworkError")) {
            lastError = new ArgosError(`Connection error: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.retryCalculator.calculateDelay(attempt + 1);
              console.warn(`[Argos] Connection error, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.circuitBreaker.recordFailure();
            }
            continue;
          }
        }
        lastError = new ArgosError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
        this.circuitBreaker.recordFailure();
        throw lastError;
      }
    }
    throw lastError;
  }
  async ingest(payload, metadata) {
    const packet = this._preparePacket(payload, metadata);
    validateMetadata(packet.metadata);
    const response = await this.request("POST", "/api/v1/ingest", packet);
    const event = normalizeEventResponse(response);
    if (this.config.autoBlockOnBlock) {
      const verdict = (event.signal || "").toUpperCase();
      if (verdict === "BLOCK" && packet.metadata.client_ip && packet.metadata.env_id) {
        try {
          await this.blockIP(packet.metadata.client_ip, packet.metadata.env_id, "auto_blocked: ML verdict");
          console.log(`[Argos] Auto-blocked IP ${packet.metadata.client_ip} after BLOCK verdict`);
        } catch (err) {
          console.error(`[Argos] Auto-block failed for IP ${packet.metadata.client_ip}:`, err);
        }
      }
    }
    return event;
  }
  async ingestBatch(payloads, metadata) {
    const packets = payloads.map((p, i) => this._preparePacket(p, metadata ? metadata[i] : void 0));
    packets.forEach((p) => validateMetadata(p.metadata));
    const data = {
      events: packets.map((p) => ({
        payload: p.payload,
        metadata: p.metadata
      }))
    };
    const response = await this.request("POST", "/api/v1/ingest/batch", data);
    return response.map((r, i) => {
      const event = normalizeEventResponse(r);
      if (this.config.autoBlockOnBlock && (event.signal || "").toUpperCase() === "BLOCK") {
        const m = packets[i].metadata;
        if (m.client_ip && m.env_id) {
          this.blockIP(m.client_ip, m.env_id, "auto_blocked: ML batch verdict").catch(() => {
          });
        }
      }
      return event;
    });
  }
  async getDecision(eventId) {
    return this.request("GET", `/api/v1/events/${eventId}/decision`);
  }
  queueEvent(payload, metadata) {
    if (this.eventQueue.length >= this.config.queueSize) {
      console.warn("[Argos] Event queue full, dropping oldest event");
      this.eventQueue.shift();
    }
    this.eventQueue.push({ payload, metadata });
  }
  startAutoFlush(interval) {
    this.flushTimer = setInterval(async () => {
      try {
        await this.flushQueue();
      } catch (error) {
        console.error("[Argos] Auto-flush error:", error);
      }
    }, interval);
  }
  async flushQueue() {
    if (this.eventQueue.length === 0) {
      return [];
    }
    const events = [...this.eventQueue];
    this.eventQueue.length = 0;
    const payloads = events.map((e) => e.payload);
    const metadata = events.map((e) => e.metadata || {});
    return this.ingestBatch(payloads, metadata);
  }
  async healthCheck() {
    return this.request("GET", "/health");
  }
  async isBlocked(ip) {
    return this.request(
      "GET",
      "/api/v1/admin/blocklist/ip/check",
      void 0,
      { ip }
    );
  }
  async isUserBlocked(userId) {
    return this.request(
      "GET",
      "/api/v1/admin/blocklist/user/check",
      void 0,
      { user_id: userId }
    );
  }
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
  async getBlocklist() {
    return this.request("GET", "/api/v1/admin/blocklist");
  }
  async blockIP(ip, environmentId, reason) {
    const data = {
      type: "ip",
      value: ip,
      environment_id: environmentId
    };
    if (reason) {
      data.reason = reason;
    }
    return this.request("POST", "/api/v1/admin/blocklist", data);
  }
  async blockUser(userId, environmentId, reason) {
    const data = {
      type: "user",
      value: userId,
      environment_id: environmentId
    };
    if (reason) {
      data.reason = reason;
    }
    return this.request("POST", "/api/v1/admin/blocklist", data);
  }
  async unblock(entryId) {
    await this.request("DELETE", `/api/v1/admin/blocklist/${entryId}`);
  }
  async proxy(options) {
    const data = {
      url: options.url,
      method: options.method,
      headers: options.headers || {},
      body: options.body
    };
    return this.request("POST", "/api/v1/proxy", data);
  }
  /**
   * Internal helper to ensure all ingestion calls have consistent structure.
   */
  _preparePacket(payload, metadata) {
    const m = { ...metadata || {} };
    if (!m.env_id || m.env_id === "") {
      delete m.env_id;
      if (this.config.environmentId) {
        m.env_id = this.config.environmentId;
      }
    }
    if (!m.schema_version) {
      m.schema_version = "2";
    }
    if (!m.client_ip) {
      if (m.ipAddress) {
        m.client_ip = m.ipAddress;
      } else if (payload.actor && payload.actor.ip) {
        m.client_ip = payload.actor.ip;
      } else if (payload.ip_address) {
        m.client_ip = payload.ip_address;
      }
    }
    if (!m.externalID && !m.external_id) {
      const userId = payload.user_id || (payload.actor ? payload.actor.user_id : void 0);
      m.externalID = userId || "anonymous";
    }
    if (!m.userAgent) {
      if (m.user_agent) {
        m.userAgent = m.user_agent;
      } else if (payload.actor && payload.actor.ua) {
        m.userAgent = payload.actor.ua;
      }
    }
    return {
      payload,
      metadata: m
    };
  }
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

// src/argos/utils/ip.ts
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

// src/argos/middleware/express.ts
var DEFAULT_EXCLUDE_PATHS = ["/health", "/metrics", "/_health"];
function createExpressMiddleware(client, options = {}) {
  const clientConfig = client.getConfig();
  const {
    mode = "async",
    includeHeaders = true,
    includeBody = true,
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
      event: {
        type: "http_request",
        method: req.method,
        path: req.path,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      },
      actor: {
        user_id: getUserId(req, identityHeader) || "anonymous",
        ip: clientIp,
        ua: req.headers["user-agent"] || ""
      },
      data: {
        headers: includeHeaders ? req.headers : {},
        query: req.query || {},
        body: requestBody || "",
        content_length: req.get("content-length") ? parseInt(req.get("content-length")) : 0,
        is_ajax: req.xhr || req.headers["accept"] && req.headers["accept"].includes("application/json")
      }
    };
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

// src/argos/middleware/fastify.ts
var import_fastify_plugin = __toESM(require("fastify-plugin"), 1);
var DEFAULT_EXCLUDE_PATHS2 = ["/health", "/metrics", "/_health"];
var createFastifyMiddleware = (0, import_fastify_plugin.default)(async (fastify, options) => {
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
        user_id: getUserId2(request, identityHeader) || "anonymous",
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

// src/argos/middleware/koa.ts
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
        user_id: getUserId3(ctx, identityHeader) || "anonymous",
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
  BlocklistManager,
  CircuitBreaker,
  CircuitOpenError,
  Event,
  HTTPTransport,
  RetryCalculator,
  RetryStrategy,
  TransportError,
  argosClient,
  argusFastify,
  calculateDelay,
  createClient,
  createClientSync,
  createExpressMiddleware,
  createKoaMiddleware,
  isAllowed,
  isBlocked,
  isPending,
  normalizeEventResponse,
  version
});
