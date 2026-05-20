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
var ArgosQueueFullError = class extends ArgosError {
  constructor(message = "Event queue is full") {
    super(message);
    this.name = "ArgosQueueFullError";
  }
};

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

export {
  ArgosError,
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosCircuitOpenError,
  ArgosValidationError,
  ArgosQueueFullError,
  Event,
  normalizeEventResponse
};
