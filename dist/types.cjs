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
  isAllowed: () => isAllowed,
  isBlocked: () => isBlocked,
  isPending: () => isPending
});
module.exports = __toCommonJS(types_exports);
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosCircuitOpenError,
  ArgosError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosValidationError,
  isAllowed,
  isBlocked,
  isPending
});
