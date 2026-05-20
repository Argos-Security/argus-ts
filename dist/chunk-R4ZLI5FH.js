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

export {
  Decision,
  isAllowed,
  isBlocked,
  isPending
};
