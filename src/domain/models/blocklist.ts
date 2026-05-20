/** Aggregate of IP + user blocklist lookups for a single access check. */
export interface BlockStatus {
  ip_blocked:   boolean;
  ip_reason:    string;
  user_blocked: boolean;
  user_reason:  string;
  blocked:      boolean;
  block_reason: string;
}

/** A single Argos blocklist entry. */
export interface BlocklistEntry {
  id:             string;
  type:           'ip' | 'user';
  value:          string;
  reason:         string;
  blocked_at:     string;
  expires_at:     string | null;
  environment_id: string;
}

export function emptyBlockStatus(): BlockStatus {
  return {
    ip_blocked:   false,
    ip_reason:    '',
    user_blocked: false,
    user_reason:  '',
    blocked:      false,
    block_reason: '',
  };
}
