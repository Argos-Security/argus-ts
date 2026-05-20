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

// src/types.ts
var types_exports = {};
__export(types_exports, {
  ArgosAPIError: () => ArgosAPIError,
  ArgosAuthenticationError: () => ArgosAuthenticationError,
  ArgosCircuitOpenError: () => ArgosCircuitOpenError,
  ArgosError: () => ArgosError,
  ArgosRateLimitError: () => ArgosRateLimitError,
  ArgosTimeoutError: () => ArgosTimeoutError,
  ArgosValidationError: () => ArgosValidationError,
  Decision: () => Decision,
  Event: () => Event,
  isAllowed: () => isAllowed,
  isBlocked: () => isBlocked,
  isPending: () => isPending
});
module.exports = __toCommonJS(types_exports);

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

// src/domain/models/decision.ts
var InvalidVerdictError = class extends Error {
  constructor(verdict) {
    super(`Invalid verdict '${verdict}'. Must be one of: allow, block, pending`);
    this.name = "InvalidVerdictError";
  }
};
var VALID_VERDICTS = /* @__PURE__ */ new Set(["allow", "block", "pending"]);
var Decision = class _Decision {
  verdict;
  reason;
  constructor(data) {
    const normalized = data.verdict.toLowerCase();
    if (!VALID_VERDICTS.has(normalized)) throw new InvalidVerdictError(data.verdict);
    this.verdict = normalized;
    this.reason = data.reason ?? "";
  }
  get isAllowed() {
    return this.verdict === "allow";
  }
  get isBlocked() {
    return this.verdict === "block";
  }
  get isPending() {
    return this.verdict === "pending";
  }
  toDict() {
    return { verdict: this.verdict, reason: this.reason };
  }
  static fromAPI(data) {
    return new _Decision({ verdict: data.verdict ?? "pending", reason: data.reason ?? "" });
  }
};
function isAllowed(d) {
  return d.verdict === "allow";
}
function isBlocked(d) {
  return d.verdict === "block";
}
function isPending(d) {
  return d.verdict === "pending";
}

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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosCircuitOpenError,
  ArgosError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosValidationError,
  Decision,
  Event,
  isAllowed,
  isBlocked,
  isPending
});
