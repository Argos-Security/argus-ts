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

// src/client.ts
var client_exports = {};
__export(client_exports, {
  ArgosAPIError: () => ArgosAPIError,
  ArgosAuthenticationError: () => ArgosAuthenticationError,
  ArgosCircuitOpenError: () => ArgosCircuitOpenError,
  ArgosClient: () => ArgosClient,
  ArgosError: () => ArgosError,
  ArgosRateLimitError: () => ArgosRateLimitError,
  ArgosTimeoutError: () => ArgosTimeoutError,
  ArgosValidationError: () => ArgosValidationError,
  Event: () => Event,
  argosClient: () => argosClient,
  createClient: () => createClient,
  createClientSync: () => createClientSync,
  normalizeEventResponse: () => normalizeEventResponse
});
module.exports = __toCommonJS(client_exports);

// src/domain/configuration/config.ts
var DEFAULTS = {
  apiKey: "",
  baseURL: "https://api.argossecops.com",
  timeout: 3e4,
  maxRetries: 3,
  retryStrategy: "exponential",
  retryBaseDelay: 500,
  retryMaxDelay: 3e4,
  retryJitter: true,
  circuitBreakerThreshold: 5,
  circuitBreakerTimeout: 6e4,
  queueSize: 1e3,
  flushInterval: 5e3,
  autoBlockOnBlock: false,
  autoBlockTTL: 36e5,
  trustedProxies: [],
  environmentId: "",
  specCacheTtl: 36e5,
  blocklistCacheTtl: 6e4
};
function mergeDefaults(opts) {
  return { ...DEFAULTS, ...opts };
}

// src/ports/outbound/clock.ts
var SystemClock = class {
  now() {
    return Date.now();
  }
};

// src/domain/caching/blocklist-cache.ts
var BlocklistCache = class {
  constructor(ttlMs, clock = new SystemClock()) {
    this.ttlMs = ttlMs;
    this.clock = clock;
  }
  entries = /* @__PURE__ */ new Map();
  get(key) {
    const e = this.entries.get(key);
    if (!e) return null;
    if (this.clock.now() > e.expiresAt) {
      this.entries.delete(key);
      return null;
    }
    return { blocked: e.blocked, reason: e.reason };
  }
  set(key, blocked, reason) {
    this.entries.set(key, {
      blocked,
      reason,
      expiresAt: this.clock.now() + this.ttlMs
    });
  }
  clear() {
    this.entries.clear();
  }
};

// src/domain/resilience/circuit-breaker.ts
var CircuitBreaker = class {
  constructor(config = { threshold: 5, timeout: 6e4 }, clock = new SystemClock()) {
    this.config = config;
    this.clock = clock;
  }
  failureCount = 0;
  lastFailureTime = 0;
  circuitOpen = false;
  isOpen() {
    if (!this.circuitOpen) return false;
    if (this.lastFailureTime && this.clock.now() - this.lastFailureTime > this.config.timeout) {
      this.circuitOpen = false;
      this.failureCount = 0;
      return false;
    }
    return true;
  }
  recordSuccess() {
    this.failureCount = 0;
    this.circuitOpen = false;
  }
  recordFailure() {
    this.failureCount++;
    this.lastFailureTime = this.clock.now();
    if (this.failureCount >= this.config.threshold) this.circuitOpen = true;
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

// src/domain/resilience/retry.ts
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
    if (this.config.jitter) delay = delay * (0.5 + Math.random() * 0.5);
    return delay;
  }
};

// src/domain/errors/index.ts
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
  statusCode;
  response;
  constructor(message, statusCode, response) {
    super(message);
    this.name = "ArgosValidationError";
    this.statusCode = statusCode;
    this.response = response;
  }
};

// src/adapters/http/fetch-transport.ts
var FetchArgosTransport = class {
  constructor(config, breaker, envId, diag) {
    this.config = config;
    this.breaker = breaker;
    this.envId = envId;
    this.diag = diag;
    this.retry = new RetryCalculator({
      strategy: this.config.retryStrategy,
      baseDelay: this.config.retryBaseDelay,
      maxDelay: this.config.retryMaxDelay,
      jitter: this.config.retryJitter,
      maxRetries: this.config.maxRetries
    });
  }
  retry;
  async send(request) {
    if (this.breaker.isOpen()) throw new ArgosCircuitOpenError();
    const url = this.buildUrl(request);
    const headers = this.buildHeaders(request.extraHeaders);
    let lastError = null;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        const response = await fetch(url, {
          method: request.method,
          headers,
          body: request.body ? JSON.stringify(request.body) : void 0,
          signal: AbortSignal.timeout(this.config.timeout)
        });
        const status = response.status;
        const body = await response.text();
        if (status >= 200 && status < 300) {
          this.breaker.recordSuccess();
          return { status, body };
        }
        if (status >= 500 && attempt < this.config.maxRetries) {
          await sleep(this.retry.calculateDelay(attempt + 1));
          continue;
        }
        if (status >= 500) this.breaker.recordFailure();
        let retryAfterSecs;
        if (status === 429) {
          const ra = response.headers.get("Retry-After");
          retryAfterSecs = ra ? parseFloat(ra) : 60;
        }
        return { status, body, retryAfterSecs };
      } catch (e) {
        const err = e;
        const isTimeout = err.name === "TimeoutError" || err.message.includes("timeout");
        const isNetwork = err.message.includes("Failed to fetch") || err.message.includes("NetworkError");
        if (isTimeout) {
          lastError = new ArgosTimeoutError(`Request timeout: ${err.message}`);
        } else if (isNetwork) {
          lastError = new ArgosError(`Connection error: ${err.message}`);
        } else {
          this.breaker.recordFailure();
          throw new ArgosError(`Unexpected error: ${err.message}`);
        }
        if (attempt < this.config.maxRetries) {
          this.diag.warn(`Retrying after ${err.name || "error"}\u2026`);
          await sleep(this.retry.calculateDelay(attempt + 1));
        } else {
          this.breaker.recordFailure();
        }
      }
    }
    throw lastError ?? new ArgosError("Unknown transport error");
  }
  buildUrl(req) {
    const url = new URL(req.endpoint, this.config.baseURL);
    if (req.query) {
      for (const [k, v] of Object.entries(req.query)) url.searchParams.append(k, v);
    }
    return url.toString();
  }
  buildHeaders(extra) {
    const h = {
      "Content-Type": "application/json",
      "X-API-Key": this.config.apiKey,
      "User-Agent": "Argos-TypeScript-SDK/1.0.0",
      "X-Argos-Schema-Version": "2"
    };
    const eid = this.envId.get();
    if (eid) h["X-Environment-ID"] = eid;
    return { ...h, ...extra ?? {} };
  }
};
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// src/ports/outbound/transport.ts
function isSuccess(r) {
  return r.status >= 200 && r.status < 300;
}

// src/adapters/http/fetch-spec-source.ts
var FetchSpecSource = class {
  constructor(transport) {
    this.transport = transport;
  }
  async fetch() {
    const res = await this.transport.send({ method: "GET", endpoint: "/api/v1/spec" });
    if (!isSuccess(res)) return null;
    let envelope;
    try {
      envelope = JSON.parse(res.body);
    } catch {
      return null;
    }
    if (!envelope || typeof envelope !== "object") return null;
    const raw = envelope.spec;
    if (raw == null) return null;
    if (typeof raw === "string") return raw.length > 0 ? raw : null;
    return JSON.stringify(raw);
  }
};

// src/ports/outbound/diagnostics.ts
var ConsoleDiagnostics = class {
  info(m, ...a) {
    console.info("[Argos-SDK]", m, ...a);
  }
  warn(m, ...a) {
    console.warn("[Argos-SDK]", m, ...a);
  }
  error(m, ...a) {
    console.error("[Argos-SDK]", m, ...a);
  }
};

// src/domain/validation/openapi-spec.ts
var OpenApiSpec = class _OpenApiSpec {
  constructor(paths) {
    this.paths = paths;
  }
  static parse(raw) {
    if (!raw || raw.trim().length === 0) return null;
    let doc;
    try {
      doc = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!doc || typeof doc !== "object") return null;
    const pathsObj = doc.paths;
    if (!pathsObj || typeof pathsObj !== "object") return new _OpenApiSpec([]);
    const compiled = [];
    for (const [template, item] of Object.entries(pathsObj)) {
      if (!item || typeof item !== "object") continue;
      const operations = {};
      for (const [opName, opVal] of Object.entries(item)) {
        operations[opName.toLowerCase()] = opVal;
      }
      compiled.push({
        template,
        pattern: templateToRegExp(template),
        operations
      });
    }
    return new _OpenApiSpec(compiled);
  }
};
function templateToRegExp(template) {
  const pattern = template.replace(/\{[^}]+\}/g, "([^/]+)");
  return new RegExp(`^${pattern}$`);
}

// src/domain/validation/openapi-validator.ts
var OpenApiValidator = {
  validate(spec, method, path, _headers, _query, body) {
    const normalized = method.toLowerCase();
    let matched;
    for (const p of spec.paths) {
      if (p.pattern.test(path)) {
        matched = p;
        break;
      }
    }
    if (!matched) {
      return {
        valid: false,
        route_matched: false,
        violations: [{
          type: "UNKNOWN_ROUTE",
          message: "No route matched in spec",
          severity: 80
        }]
      };
    }
    const operation = matched.operations[normalized];
    if (!operation || typeof operation !== "object") {
      return {
        valid: false,
        route_matched: true,
        matched_path: matched.template,
        violations: [{
          type: "UNKNOWN_ROUTE",
          message: `Method ${method.toUpperCase()} not allowed for ${matched.template}`,
          severity: 80
        }]
      };
    }
    const violations = [];
    if (hasJsonBody(operation) && body != null) {
      const text = typeof body === "string" ? body : JSON.stringify(body);
      if (text.length > 0) {
        try {
          JSON.parse(text);
        } catch (e) {
          violations.push({
            type: "INVALID_BODY",
            message: `Body is not valid JSON: ${e.message}`,
            severity: 50
          });
        }
      }
    }
    return {
      valid: violations.length === 0,
      route_matched: true,
      matched_path: matched.template,
      violations
    };
  }
};
function hasJsonBody(operation) {
  const rb = operation.requestBody;
  if (!rb || typeof rb !== "object") return false;
  const content = rb.content;
  return !!content && typeof content === "object" && "application/json" in content;
}

// src/application/services/spec-validation-service.ts
var SpecValidationService = class {
  constructor(source, ttlMs = 36e5, clock = new SystemClock(), diag = new ConsoleDiagnostics()) {
    this.source = source;
    this.ttlMs = ttlMs;
    this.clock = clock;
    this.diag = diag;
  }
  spec = null;
  lastFetch = 0;
  get isLoaded() {
    return this.spec !== null;
  }
  get lastFetchMs() {
    return this.lastFetch;
  }
  get pathCount() {
    var _a;
    return ((_a = this.spec) == null ? void 0 : _a.paths.length) ?? 0;
  }
  /** Eagerly fetch the spec. Swallows errors. */
  async initialize() {
    try {
      await this.fetchAndLoad();
    } catch (e) {
      this.diag.warn("Spec validator will retry/initialize on demand:", e);
    }
  }
  /** Validate a single outbound request. Returns null when spec is not
   *  loaded (callers treat as "validation skipped"). */
  async validate(method, path, headers, query, body) {
    await this.ensureFresh();
    if (!this.spec) return null;
    return OpenApiValidator.validate(this.spec, method, path, headers, query, body);
  }
  async ensureFresh() {
    const stale = !this.spec || this.clock.now() - this.lastFetch > this.ttlMs;
    if (!stale) return;
    try {
      await this.fetchAndLoad();
    } catch (e) {
      this.diag.warn("Background spec refresh failed:", e);
      this.lastFetch = this.clock.now() - this.ttlMs + 5 * 6e4;
    }
  }
  async fetchAndLoad() {
    const raw = await this.source.fetch();
    const parsed = OpenApiSpec.parse(raw);
    if (!parsed) throw new Error("fetched empty openapi spec");
    this.spec = parsed;
    this.lastFetch = this.clock.now();
    this.diag.info(`OpenAPI spec loaded (${parsed.paths.length} paths)`);
  }
};

// src/application/services/response-interpreter.ts
var ResponseInterpreter = {
  /** Parse a successful or 403-ingest response into JSON. Throws ArgosError on
   *  other failures. A 403 on /ingest is the ML BLOCK verdict — surface its
   *  body to the caller so the caller can normalise it into an Event. */
  interpretIngest(res) {
    if (isSuccess(res) || res.status === 403) {
      return parseJson(res.body);
    }
    throw mapError(res);
  },
  /** Parse a successful response. Throws on any non-2xx. */
  interpret(res) {
    if (isSuccess(res)) return parseJson(res.body);
    throw mapError(res);
  }
};
function parseJson(body) {
  if (!body) return {};
  try {
    const v = JSON.parse(body);
    return typeof v === "object" && v !== null ? v : {};
  } catch {
    return {};
  }
}
function mapError(res) {
  if (res.status === 401) return new ArgosAuthenticationError("Invalid API key", 401, res.body);
  if (res.status === 429) return new ArgosRateLimitError("Rate limit exceeded", 429, res.body, res.retryAfterSecs ?? 60);
  if (res.status >= 500) return new ArgosAPIError(`Server error: ${res.status}`, res.status, res.body);
  return new ArgosAPIError(`API error: ${res.status}`, res.status, res.body);
}

// src/domain/models/event.ts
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
  /** Normalised verdict — checks signal, then decision.verdict, then 'pending'. */
  get verdict() {
    var _a;
    return this.signal ?? ((_a = this.decision) == null ? void 0 : _a.verdict) ?? "pending";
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
    signal: data.signal ?? data.verdict,
    decision: data.decision
  });
}

// src/domain/events/event-normalizer.ts
function normalizeMetadata(payload, metadata, environmentId) {
  const m = { ...metadata ?? {} };
  if (!m.env_id) {
    delete m.env_id;
    if (environmentId) m.env_id = environmentId;
  }
  if (!m.schema_version) m.schema_version = "2";
  if (!m.client_ip) {
    if (m.ipAddress) {
      m.client_ip = m.ipAddress;
    } else if (payload.actor && typeof payload.actor === "object") {
      const ip = payload.actor.ip;
      if (typeof ip === "string") m.client_ip = ip;
    } else if (typeof payload.ip_address === "string") {
      m.client_ip = payload.ip_address;
    }
  }
  if (!m.externalID && !m.external_id) {
    const fromPayload = payload.user_id ?? (payload.actor && typeof payload.actor === "object" ? payload.actor.user_id : void 0);
    m.externalID = fromPayload || "anonymous";
  }
  if (!m.userAgent) {
    if (m.user_agent) {
      m.userAgent = m.user_agent;
    } else if (payload.actor && typeof payload.actor === "object") {
      const ua = payload.actor.ua;
      if (typeof ua === "string") m.userAgent = ua;
    }
  }
  return m;
}

// src/domain/models/verdict.ts
var VERDICT_ALLOW = "allow";
var VERDICT_BLOCK = "block";
var VERDICT_PENDING = "pending";
var VERDICT_FLAG = "flag";
var Verdict = {
  ALLOW: VERDICT_ALLOW,
  BLOCK: VERDICT_BLOCK,
  PENDING: VERDICT_PENDING,
  FLAG: VERDICT_FLAG,
  isBlock: (raw) => !!raw && raw.toUpperCase() === "BLOCK"
};

// src/domain/validation/metadata-validator.ts
function validateRFC3339(value) {
  if (!value) return true;
  const d = new Date(value);
  return !isNaN(d.getTime()) && value.includes("T");
}
function validateIP(value) {
  if (!value) return true;
  const v4 = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  const v6 = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?::(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?$/;
  return v4.test(value) || v6.test(value);
}
function validateUUID(value) {
  if (!value) return true;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(value);
}
function validateMetadata(metadata) {
  const errors = [];
  const extId = metadata.externalID ?? metadata.external_id;
  if (!extId) errors.push({ field: "externalID", message: "cannot be empty" });
  else if (String(extId).length > 512) errors.push({ field: "externalID", message: "exceeds maximum length" });
  const envId = metadata.env_id ?? metadata.environment_id;
  if (envId && !validateUUID(String(envId))) errors.push({ field: "env_id", message: "must be a valid UUID" });
  const clientIp = metadata.client_ip ?? metadata.ipAddress;
  if (clientIp && !validateIP(String(clientIp))) errors.push({ field: "client_ip", message: "invalid IP address format" });
  const ts = metadata.timestamp ?? metadata.time;
  if (ts && !validateRFC3339(String(ts))) errors.push({ field: "timestamp", message: "must be a valid RFC3339 datetime" });
  const ua = metadata.userAgent ?? metadata.user_agent;
  if (ua && String(ua).length > 1024) errors.push({ field: "userAgent", message: "exceeds maximum length" });
  const sid = metadata.sessionID ?? metadata.session_id;
  if (sid && String(sid).length > 256) errors.push({ field: "sessionID", message: "exceeds maximum length" });
  if (errors.length > 0) {
    throw new ArgosValidationError("Validation failed", 400, JSON.stringify(errors));
  }
}

// src/application/use-cases/ingest-event.ts
var IngestEventUseCase = class {
  constructor(config, transport, spec, cache, breaker, block, diag, envId) {
    this.config = config;
    this.transport = transport;
    this.spec = spec;
    this.cache = cache;
    this.breaker = breaker;
    this.block = block;
    this.diag = diag;
    this.envId = envId;
  }
  async execute(payload, metadata) {
    if (this.breaker.isOpen()) throw new ArgosCircuitOpenError();
    const meta = normalizeMetadata(payload, metadata, this.envId.get());
    validateMetadata(meta);
    await this.attachSpecValidation(payload, meta);
    const res = await this.transport.send({
      method: "POST",
      endpoint: "/api/v1/ingest",
      body: { payload, metadata: meta }
    });
    if (res.status >= 200 && res.status < 300) this.breaker.recordSuccess();
    else if (res.status >= 500) this.breaker.recordFailure();
    const data = ResponseInterpreter.interpretIngest(res);
    const event = normalizeEventResponse(data);
    if (this.config.autoBlockOnBlock && Verdict.isBlock(event.signal ?? void 0)) {
      this.queueAutoBlock(meta);
    }
    return event;
  }
  async attachSpecValidation(payload, meta) {
    try {
      const ev = payload.event;
      const data = payload.data;
      const method = ev == null ? void 0 : ev.method;
      const path = ev == null ? void 0 : ev.path;
      if (!method || !path) return;
      const headers = (data == null ? void 0 : data.headers) ?? {};
      const query = (data == null ? void 0 : data.query) ?? {};
      const body = data == null ? void 0 : data.body;
      const result = await this.spec.validate(method, path, headers, query, body);
      if (result) meta.sdk_validation = JSON.stringify(result);
    } catch (e) {
      this.diag.warn("Event local spec validation error:", e);
    }
  }
  queueAutoBlock(meta) {
    const ip = meta.client_ip;
    const env = meta.env_id ?? this.envId.get();
    if (!ip || !env) return;
    this.cache.set(`ip:${ip}`, true, "Auto-blocked: BLOCK verdict");
    this.block.blockIP(ip, env, "Auto-blocked: BLOCK verdict").catch((e) => this.diag.error(`Auto-block failed for IP ${ip}:`, e));
  }
};

// src/application/use-cases/ingest-batch.ts
var IngestBatchUseCase = class {
  constructor(config, transport, block, diag, envId) {
    this.config = config;
    this.transport = transport;
    this.block = block;
    this.diag = diag;
    this.envId = envId;
  }
  async execute(payloads, metadatas) {
    const packets = payloads.map((p, i) => {
      const meta = normalizeMetadata(p, metadatas == null ? void 0 : metadatas[i], this.envId.get());
      validateMetadata(meta);
      return { payload: p, metadata: meta };
    });
    const res = await this.transport.send({
      method: "POST",
      endpoint: "/api/v1/ingest/batch",
      body: { events: packets }
    });
    const data = ResponseInterpreter.interpret(res);
    const arr = Array.isArray(data) ? data : data.events ?? [];
    return arr.map((r, i) => {
      const ev = normalizeEventResponse(r);
      if (this.config.autoBlockOnBlock && Verdict.isBlock(ev.signal ?? void 0)) {
        const m = packets[i].metadata;
        if (m.client_ip && m.env_id) {
          this.block.blockIP(m.client_ip, m.env_id, "Auto-blocked: BLOCK batch verdict").catch((e) => this.diag.error("Batch auto-block failed:", e));
        }
      }
      return ev;
    });
  }
};

// src/domain/models/blocklist.ts
function emptyBlockStatus() {
  return {
    ip_blocked: false,
    ip_reason: "",
    user_blocked: false,
    user_reason: "",
    blocked: false,
    block_reason: ""
  };
}

// src/application/use-cases/check-access.ts
var CheckAccessUseCase = class {
  constructor(transport, cache, breaker) {
    this.transport = transport;
    this.cache = cache;
    this.breaker = breaker;
  }
  isIpBlocked(ip) {
    return this.query(`ip:${ip}`, "/api/v1/admin/blocklist/ip/check", { ip });
  }
  isUserBlocked(userId) {
    return this.query(`user:${userId}`, "/api/v1/admin/blocklist/user/check", { user_id: userId });
  }
  async checkAccess(ip, userId) {
    const status = emptyBlockStatus();
    if (ip) {
      const r = await this.isIpBlocked(ip);
      if (r.blocked) {
        status.ip_blocked = true;
        status.ip_reason = r.reason;
        status.blocked = true;
        status.block_reason = r.reason;
      }
    }
    if (userId) {
      const r = await this.isUserBlocked(userId);
      if (r.blocked) {
        status.user_blocked = true;
        status.user_reason = r.reason;
        status.blocked = true;
        status.block_reason = status.block_reason ? `${status.block_reason}; ${r.reason}` : r.reason;
      }
    }
    return status;
  }
  async query(cacheKey, endpoint, params) {
    const cached = this.cache.get(cacheKey);
    if (cached) return { blocked: cached.blocked, reason: cached.reason ?? "" };
    if (this.breaker.isOpen()) return { blocked: false, reason: "" };
    try {
      const res = await this.transport.send({ method: "GET", endpoint, query: params });
      const data = ResponseInterpreter.interpret(res);
      const blocked = data.blocked ?? false;
      const reason = data.reason ?? "";
      this.cache.set(cacheKey, blocked, reason);
      return { blocked, reason };
    } catch {
      return { blocked: false, reason: "" };
    }
  }
};

// src/application/use-cases/block-entity.ts
var BlockEntityUseCase = class {
  constructor(transport) {
    this.transport = transport;
  }
  async blockIP(ip, envId, reason) {
    const body = { type: "ip", value: ip, environment_id: envId };
    if (reason) body.reason = reason;
    const res = await this.transport.send({ method: "POST", endpoint: "/api/v1/admin/blocklist", body });
    return ResponseInterpreter.interpret(res);
  }
  async blockUser(userId, envId, reason) {
    const body = { type: "user", value: userId, environment_id: envId };
    if (reason) body.reason = reason;
    const res = await this.transport.send({ method: "POST", endpoint: "/api/v1/admin/blocklist", body });
    return ResponseInterpreter.interpret(res);
  }
  async unblock(entryId) {
    const res = await this.transport.send({
      method: "DELETE",
      endpoint: `/api/v1/admin/blocklist/${encodeURIComponent(entryId)}`
    });
    ResponseInterpreter.interpret(res);
  }
  async list() {
    const res = await this.transport.send({ method: "GET", endpoint: "/api/v1/admin/blocklist" });
    const data = ResponseInterpreter.interpret(res);
    return Array.isArray(data) ? data : [];
  }
};

// src/application/use-cases/get-decision.ts
var GetDecisionUseCase = class {
  constructor(transport) {
    this.transport = transport;
  }
  async execute(eventId) {
    const res = await this.transport.send({
      method: "GET",
      endpoint: `/api/v1/events/${encodeURIComponent(eventId)}/decision`
    });
    const data = ResponseInterpreter.interpret(res);
    return { verdict: data.verdict ?? "pending", reason: data.reason ?? "" };
  }
};

// src/application/use-cases/detect-environment.ts
var DetectEnvironmentUseCase = class {
  constructor(transport, setEnv, getEnv, diag) {
    this.transport = transport;
    this.setEnv = setEnv;
    this.getEnv = getEnv;
    this.diag = diag;
  }
  async execute() {
    if (this.getEnv()) return;
    try {
      const res = await this.transport.send({ method: "GET", endpoint: "/api/v1/me" });
      if (!isSuccess(res)) return;
      const data = ResponseInterpreter.interpret(res);
      if (data.environment_id) {
        this.setEnv(data.environment_id);
        this.diag.info("Auto-detected environmentId:", data.environment_id);
      }
    } catch (e) {
      this.diag.warn("Could not auto-detect environmentId:", e);
    }
  }
};

// src/application/use-cases/health-check.ts
var HealthCheckUseCase = class {
  constructor(transport) {
    this.transport = transport;
  }
  async execute() {
    const res = await this.transport.send({ method: "GET", endpoint: "/health" });
    if (!isSuccess(res)) {
      return {};
    }
    return ResponseInterpreter.interpret(res);
  }
};

// src/application/use-cases/event-queue.ts
var EventQueueUseCase = class {
  constructor(config, batch, diag) {
    this.config = config;
    this.batch = batch;
    this.diag = diag;
  }
  queue = [];
  timer;
  start() {
    if (this.config.flushInterval > 0) {
      this.timer = setInterval(() => {
        this.flush().catch((e) => this.diag.error("Auto-flush error:", e));
      }, this.config.flushInterval);
    }
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = void 0;
  }
  enqueue(payload, metadata) {
    if (this.queue.length >= this.config.queueSize) {
      this.diag.warn("Event queue full, dropping oldest event");
      this.queue.shift();
    }
    this.queue.push({ payload, metadata: metadata ?? {} });
  }
  async flush() {
    if (this.queue.length === 0) return [];
    const drained = this.queue.slice();
    this.queue.length = 0;
    try {
      return await this.batch.execute(
        drained.map((e) => e.payload),
        drained.map((e) => e.metadata)
      );
    } catch (e) {
      this.diag.warn("Queue flush failed:", e);
      return [];
    }
  }
};

// src/composition/argos-client.ts
var ArgosClient = class _ArgosClient {
  config;
  env;
  transport;
  spec;
  ingestEvent;
  ingestBatchUc;
  checkAccessUc;
  blockUc;
  decisionUc;
  detectEnvUc;
  healthUc;
  queue;
  diag;
  constructor(options, ports = {}) {
    this.config = mergeDefaults(options);
    this.env = { value: this.config.environmentId };
    this.diag = ports.diagnostics ?? new ConsoleDiagnostics();
    const clock = ports.clock ?? new SystemClock();
    const breaker = new CircuitBreaker(
      { threshold: this.config.circuitBreakerThreshold, timeout: this.config.circuitBreakerTimeout },
      clock
    );
    const cache = new BlocklistCache(this.config.blocklistCacheTtl, clock);
    const envProvider = { get: () => this.env.value };
    this.transport = ports.transport ?? new FetchArgosTransport(this.config, breaker, envProvider, this.diag);
    const specSource = ports.specSource ?? new FetchSpecSource(this.transport);
    this.spec = new SpecValidationService(specSource, this.config.specCacheTtl, clock, this.diag);
    this.blockUc = new BlockEntityUseCase(this.transport);
    this.ingestBatchUc = new IngestBatchUseCase(this.config, this.transport, this.blockUc, this.diag, envProvider);
    this.ingestEvent = new IngestEventUseCase(
      this.config,
      this.transport,
      this.spec,
      cache,
      breaker,
      this.blockUc,
      this.diag,
      envProvider
    );
    this.checkAccessUc = new CheckAccessUseCase(this.transport, cache, breaker);
    this.decisionUc = new GetDecisionUseCase(this.transport);
    this.detectEnvUc = new DetectEnvironmentUseCase(
      this.transport,
      (id) => {
        this.env.value = id;
        this.config.environmentId = id;
      },
      () => this.env.value,
      this.diag
    );
    this.healthUc = new HealthCheckUseCase(this.transport);
    this.queue = new EventQueueUseCase(this.config, this.ingestBatchUc, this.diag);
    if (this.config.queueSize > 0) this.queue.start();
    if (!this.env.value) this.detectEnvUc.execute().catch(() => {
    });
    this.spec.initialize().catch(() => {
    });
  }
  /** Async builder (kept for backwards compat). */
  static async create(options, ports) {
    const c = new _ArgosClient(options, ports);
    await c.initialize();
    return c;
  }
  async initialize() {
    if (!this.env.value) await this.detectEnvUc.execute();
  }
  getConfig() {
    return this.config;
  }
  getEnvironmentId() {
    return this.env.value;
  }
  getEnvironmentIdOrEmpty() {
    if (!this.env.value) this.detectEnvUc.execute().catch(() => {
    });
    return this.env.value;
  }
  specValidator() {
    return this.spec;
  }
  ingest = (p, m) => this.ingestEvent.execute(p, m);
  ingestBatch = (p, m) => this.ingestBatchUc.execute(p, m);
  getDecision = (id) => this.decisionUc.execute(id);
  queueEvent = (p, m) => this.queue.enqueue(p, m);
  flushQueue = () => this.queue.flush();
  isBlocked = (ip) => this.checkAccessUc.isIpBlocked(ip);
  isUserBlocked = (uid) => this.checkAccessUc.isUserBlocked(uid);
  checkAccess = (ip, uid) => this.checkAccessUc.checkAccess(ip, uid);
  getBlocklist = () => this.blockUc.list();
  blockIP = (ip, env, r) => this.blockUc.blockIP(ip, env, r);
  blockUser = (uid, env, r) => this.blockUc.blockUser(uid, env, r);
  unblock = (id) => this.blockUc.unblock(id);
  healthCheck = () => this.healthUc.execute();
  async proxy(options) {
    const req = {
      method: "POST",
      endpoint: "/api/v1/proxy",
      body: { url: options.url, method: options.method, headers: options.headers ?? {}, body: options.body }
    };
    const res = await this.transport.send(req);
    return ResponseInterpreter.interpret(res);
  }
  /** Stops the background flush timer (idempotent). */
  close() {
    this.queue.stop();
  }
};
async function createClient(options) {
  const c = new ArgosClient(options);
  await c.initialize();
  return c;
}
function createClientSync(options) {
  return new ArgosClient(options);
}
var argosClient = ArgosClient;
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
  Event,
  argosClient,
  createClient,
  createClientSync,
  normalizeEventResponse
});
