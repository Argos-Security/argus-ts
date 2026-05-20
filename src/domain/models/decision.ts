/** Decision model with normalized verdict. */

export class InvalidVerdictError extends Error {
  constructor(verdict: string) {
    super(`Invalid verdict '${verdict}'. Must be one of: allow, block, pending`);
    this.name = 'InvalidVerdictError';
  }
}

const VALID_VERDICTS = new Set(['allow', 'block', 'pending']);

export interface DecisionData {
  verdict: string;
  reason?: string;
}

export class Decision {
  readonly verdict: string;
  readonly reason: string;

  constructor(data: DecisionData) {
    const normalized = data.verdict.toLowerCase();
    if (!VALID_VERDICTS.has(normalized)) throw new InvalidVerdictError(data.verdict);
    this.verdict = normalized;
    this.reason  = data.reason ?? '';
  }

  get isAllowed():  boolean { return this.verdict === 'allow';   }
  get isBlocked():  boolean { return this.verdict === 'block';   }
  get isPending():  boolean { return this.verdict === 'pending'; }

  toDict(): DecisionData { return { verdict: this.verdict, reason: this.reason }; }

  static fromAPI(data: { verdict?: string; reason?: string }): Decision {
    return new Decision({ verdict: data.verdict ?? 'pending', reason: data.reason ?? '' });
  }
}

export function isAllowed(d: Decision): boolean { return d.verdict === 'allow';   }
export function isBlocked(d: Decision): boolean { return d.verdict === 'block';   }
export function isPending(d: Decision): boolean { return d.verdict === 'pending'; }
