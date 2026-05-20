/** Pure transformation: fills `env_id`, `client_ip`, `externalID`,
 *  `userAgent`, `schema_version` from the payload + a default env_id. */

export function normalizeMetadata(
  payload: Record<string, unknown>,
  metadata: Record<string, string> | undefined,
  environmentId: string,
): Record<string, string> {
  const m: Record<string, string> = { ...(metadata ?? {}) };

  // env_id — strip empty so backend can fall back to API-key resolution
  if (!m.env_id) {
    delete m.env_id;
    if (environmentId) m.env_id = environmentId;
  }

  if (!m.schema_version) m.schema_version = '2';

  if (!m.client_ip) {
    if (m.ipAddress) {
      m.client_ip = m.ipAddress;
    } else if (payload.actor && typeof payload.actor === 'object') {
      const ip = (payload.actor as Record<string, unknown>).ip;
      if (typeof ip === 'string') m.client_ip = ip;
    } else if (typeof payload.ip_address === 'string') {
      m.client_ip = payload.ip_address;
    }
  }

  if (!m.externalID && !m.external_id) {
    const fromPayload = (payload.user_id as string)
      ?? (payload.actor && typeof payload.actor === 'object'
            ? (payload.actor as Record<string, unknown>).user_id as string
            : undefined);
    m.externalID = fromPayload || 'anonymous';
  }

  if (!m.userAgent) {
    if (m.user_agent) {
      m.userAgent = m.user_agent;
    } else if (payload.actor && typeof payload.actor === 'object') {
      const ua = (payload.actor as Record<string, unknown>).ua;
      if (typeof ua === 'string') m.userAgent = ua;
    }
  }

  return m;
}
