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

// src/client.ts
var client_exports = {};
__export(client_exports, {
  ArgosClient: () => ArgosClient,
  argosClient: () => argosClient,
  createClient: () => createClient,
  createClientSync: () => createClientSync
});
module.exports = __toCommonJS(client_exports);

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
    throw new ArgosValidationError("Validation failed", 400, JSON.stringify(errors));
  }
}

// src/spec/validator.ts
var import_ajv = __toESM(require("ajv"), 1);
var SpecValidator = class {
  baseURL;
  apiKey;
  cachedSpec = null;
  ajv;
  lastFetch = 0;
  ttl = 60 * 60 * 1e3;
  // 1 hour
  get isLoaded() {
    return this.cachedSpec !== null;
  }
  get lastFetchMs() {
    return this.lastFetch;
  }
  get ttlMs() {
    return this.ttl;
  }
  get pathCount() {
    var _a;
    return Object.keys(((_a = this.cachedSpec) == null ? void 0 : _a.paths) ?? {}).length;
  }
  constructor(baseURL, apiKey) {
    this.baseURL = baseURL;
    this.apiKey = apiKey;
    this.ajv = new import_ajv.default({ allErrors: true, strict: false });
  }
  async initialize() {
    try {
      await this.fetchAndLoad();
    } catch (err) {
      console.warn(`[Argos-SDK] Spec validator will retry/initialize on demand:`, err);
    }
  }
  async fetchAndLoad() {
    const url = `${this.baseURL}/api/v1/spec`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "X-API-Key": this.apiKey,
        "Content-Type": "application/json"
      }
    });
    if (!response.ok) {
      throw new Error(`failed to fetch spec: status ${response.status}`);
    }
    const data = await response.json();
    if (!data.spec) {
      throw new Error("fetched empty openapi spec");
    }
    this.cachedSpec = typeof data.spec === "string" ? JSON.parse(data.spec) : data.spec;
    this.lastFetch = Date.now();
    console.log(`[Argos-SDK] OpenAPI spec fetched and loaded successfully (${Object.keys(this.cachedSpec.paths || {}).length} paths)`);
  }
  async ensureFresh() {
    const needRefresh = !this.cachedSpec || Date.now() - this.lastFetch > this.ttl;
    if (needRefresh) {
      try {
        await this.fetchAndLoad();
      } catch (err) {
        console.warn(`[Argos-SDK] Background spec refresh failed:`, err);
        this.lastFetch = Date.now() - this.ttl + 5 * 60 * 1e3;
      }
    }
  }
  async validate(method, path, headers, query, body) {
    await this.ensureFresh();
    if (!this.cachedSpec) {
      return null;
    }
    const result = {
      valid: true,
      route_matched: false,
      violations: []
    };
    const normalizedMethod = method.toLowerCase();
    const paths = this.cachedSpec.paths || {};
    let matchedPathPattern = null;
    let pathItem = null;
    for (const pattern of Object.keys(paths)) {
      const reg = this.openApiPathToRegExp(pattern);
      if (reg.test(path)) {
        matchedPathPattern = pattern;
        pathItem = paths[pattern];
        break;
      }
    }
    if (!matchedPathPattern || !pathItem) {
      result.valid = false;
      result.route_matched = false;
      result.violations.push({
        type: "UNKNOWN_ROUTE",
        message: "No route matched in spec",
        severity: 80
      });
      return result;
    }
    result.route_matched = true;
    result.matched_path = matchedPathPattern;
    const operation = pathItem[normalizedMethod];
    if (!operation) {
      result.valid = false;
      result.violations.push({
        type: "UNKNOWN_ROUTE",
        message: `Method ${method} not allowed for path ${matchedPathPattern}`,
        severity: 80
      });
      return result;
    }
    if (body && operation.requestBody) {
      const content = operation.requestBody.content || {};
      const jsonContent = content["application/json"];
      if (jsonContent && jsonContent.schema) {
        try {
          const validateSchema = this.ajv.compile(jsonContent.schema);
          const parsedBody = typeof body === "string" ? JSON.parse(body) : body;
          const valid = validateSchema(parsedBody);
          if (!valid && validateSchema.errors) {
            result.valid = false;
            for (const error of validateSchema.errors) {
              result.violations.push({
                type: "INVALID_BODY",
                field: error.instancePath || error.schemaPath,
                message: error.message || "invalid body structure",
                severity: 50
              });
            }
          }
        } catch (err) {
          result.valid = false;
          result.violations.push({
            type: "TYPE_MISMATCH",
            message: `Body schema compilation/validation error: ${err.message}`,
            severity: 30
          });
        }
      }
    }
    return result;
  }
  openApiPathToRegExp(path) {
    const pattern = path.replace(/\{([^}]+)\}/g, "([^/]+)");
    return new RegExp(`^${pattern}$`);
  }
};

// src/client.ts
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
  failureCount = 0;
  lastFailureTime = 0;
  circuitOpen = false;
  eventQueue = [];
  queueLock = false;
  flushTimer;
  DEFAULT_FLUSH_INTERVAL = 5e3;
  specValidator;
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
    this.specValidator = new SpecValidator(this.config.baseURL, this.config.apiKey);
    this.specValidator.initialize().catch(() => {
    });
    if (!this.config.environmentId) {
      this.detectEnvironmentId().catch(() => {
      });
    }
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
      "User-Agent": "Argos-JS-SDK/1.0.0",
      "X-Argos-Schema-Version": "2"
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
    const packet = this._preparePacket(payload, metadata);
    await this.validateSpecLocally(packet);
    validateMetadata(packet.metadata);
    console.log("[Argos] Ingest packet:", JSON.stringify(packet));
    const response = await this.request("POST", "/api/v1/ingest", packet);
    response.id = response.event_id || response.id || response.ID || "unknown";
    response.payload = payload;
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
    const packets = payloads.map((p, i) => this._preparePacket(p, metadata ? metadata[i] : void 0));
    await Promise.all(packets.map((p) => this.validateSpecLocally(p)));
    packets.forEach((p) => validateMetadata(p.metadata));
    const data = {
      events: packets.map((p) => ({
        payload: p.payload,
        metadata: p.metadata
      }))
    };
    const response = await this.request("POST", "/api/v1/ingest/batch", data);
    return response.map((event, i) => {
      event.payload = payloads[i];
      return event;
    });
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
  async validateSpecLocally(packet) {
    if (!this.specValidator) {
      return;
    }
    try {
      const payload = packet.payload;
      const event = payload.event || {};
      const method = event.method;
      const path = event.path;
      if (!method || !path) {
        return;
      }
      const data = payload.data || {};
      const headers = data.headers || {};
      const query = data.query || {};
      const body = data.body;
      const res = await this.specValidator.validate(method, path, headers, query, body);
      if (res) {
        packet.metadata.sdk_validation = JSON.stringify(res);
        console.log(`[Argos-SDK] Event validated locally: valid=${res.valid} route_matched=${res.route_matched}`);
      }
    } catch (err) {
      console.warn(`[Argos-SDK] Event local validation skipped or failed:`, err);
    }
  }
  /**
   * Internal helper to ensure all ingestion calls have consistent structure.
   */
  _preparePacket(payload, metadata) {
    const m = { ...metadata || {} };
    if (!m.env_id && this.config.environmentId) {
      m.env_id = this.config.environmentId;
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ArgosClient,
  argosClient,
  createClient,
  createClientSync
});
