/** Validates outbound metadata before it's sent to `/api/v1/ingest`. */

import { ArgosValidationError } from '../errors';

export function validateRFC3339(value: string): boolean {
  if (!value) return true;
  const d = new Date(value);
  return !isNaN(d.getTime()) && value.includes('T');
}

export function validateIP(value: string): boolean {
  if (!value) return true;
  const v4 = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  const v6 = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?::(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?$/;
  return v4.test(value) || v6.test(value);
}

export function validateUUID(value: string): boolean {
  if (!value) return true;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(value);
}

interface FieldError { field: string; message: string; }

export function validateMetadata(metadata: Record<string, unknown>): void {
  const errors: FieldError[] = [];

  const extId = metadata.externalID ?? metadata.external_id;
  if (!extId) errors.push({ field: 'externalID', message: 'cannot be empty' });
  else if (String(extId).length > 512) errors.push({ field: 'externalID', message: 'exceeds maximum length' });

  const envId = metadata.env_id ?? metadata.environment_id;
  if (envId && !validateUUID(String(envId))) errors.push({ field: 'env_id', message: 'must be a valid UUID' });

  const clientIp = metadata.client_ip ?? metadata.ipAddress;
  if (clientIp && !validateIP(String(clientIp))) errors.push({ field: 'client_ip', message: 'invalid IP address format' });

  const ts = metadata.timestamp ?? metadata.time;
  if (ts && !validateRFC3339(String(ts))) errors.push({ field: 'timestamp', message: 'must be a valid RFC3339 datetime' });

  const ua = metadata.userAgent ?? metadata.user_agent;
  if (ua && String(ua).length > 1024) errors.push({ field: 'userAgent', message: 'exceeds maximum length' });

  const sid = metadata.sessionID ?? metadata.session_id;
  if (sid && String(sid).length > 256) errors.push({ field: 'sessionID', message: 'exceeds maximum length' });

  if (errors.length > 0) {
    throw new ArgosValidationError('Validation failed', 400, JSON.stringify(errors));
  }
}
