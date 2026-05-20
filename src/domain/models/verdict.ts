/** Normalized verdict constants returned by the Argos gateway. */

export const VERDICT_ALLOW   = 'allow';
export const VERDICT_BLOCK   = 'block';
export const VERDICT_PENDING = 'pending';
export const VERDICT_FLAG    = 'flag';

export const Verdict = {
  ALLOW:   VERDICT_ALLOW,
  BLOCK:   VERDICT_BLOCK,
  PENDING: VERDICT_PENDING,
  FLAG:    VERDICT_FLAG,
  isBlock: (raw?: string | null): boolean =>
    !!raw && raw.toUpperCase() === 'BLOCK',
};
