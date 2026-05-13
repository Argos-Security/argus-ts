import {
  ArgosValidationError
} from "./chunk-RYVGYMZA.js";

// src/validation/validator.ts
function validateRFC3339(value) {
  if (!value) return true;
  try {
    const date = new Date(value);
    return !isNaN(date.getTime()) && value.includes("T");
  } catch {
    return false;
  }
}
function validateIP(value) {
  if (!value) return true;
  const ipv4Pattern = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  const ipv6Pattern = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?::(([0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4})?$/;
  return ipv4Pattern.test(value) || ipv6Pattern.test(value);
}
function validateUUID(value) {
  if (!value) return true;
  const uuidPattern = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  return uuidPattern.test(value);
}
function validateMetadata(metadata) {
  const errors = [];
  const extId = metadata.externalID || metadata.external_id;
  if (!extId) {
    errors.push({ field: "externalID", message: "cannot be empty" });
  } else if (String(extId).length > 512) {
    errors.push({ field: "externalID", message: "exceeds maximum length" });
  }
  const envId = metadata.env_id || metadata.environment_id;
  if (envId && !validateUUID(String(envId))) {
    errors.push({ field: "env_id", message: "must be a valid UUID" });
  }
  const clientIp = metadata.client_ip || metadata.ipAddress;
  if (clientIp && !validateIP(String(clientIp))) {
    errors.push({ field: "client_ip", message: "invalid IP address format" });
  }
  const timestamp = metadata.timestamp || metadata.time;
  if (timestamp && !validateRFC3339(String(timestamp))) {
    errors.push({ field: "timestamp", message: "must be a valid RFC3339 datetime" });
  }
  const ua = metadata.userAgent || metadata.user_agent;
  if (ua && String(ua).length > 1024) {
    errors.push({ field: "userAgent", message: "exceeds maximum length" });
  }
  const sid = metadata.sessionID || metadata.session_id;
  if (sid && String(sid).length > 256) {
    errors.push({ field: "sessionID", message: "exceeds maximum length" });
  }
  if (errors.length > 0) {
    throw new ArgosValidationError("Validation failed", 400, JSON.stringify(errors));
  }
}

export {
  validateMetadata
};
