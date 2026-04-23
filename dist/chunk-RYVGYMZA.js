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

export {
  ArgosError,
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosCircuitOpenError,
  ArgosValidationError,
  isAllowed,
  isBlocked,
  isPending
};
