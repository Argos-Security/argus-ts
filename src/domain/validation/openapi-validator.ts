/** Pure validator: given a parsed [[OpenApiSpec]] and a request
 *  (method/path/headers/query/body), produce a [[SDKValidationResult]].
 *  No I/O. Never throws — validation is advisory and must fail open.
 *
 *  Violation taxonomy (identical across Argos SDKs):
 *    UNKNOWN_ROUTE 80 · MISSING_PARAM 60 · INVALID_BODY 50 · TYPE_MISMATCH 30
 */

import type { OpenApiSpec, CompiledPath } from './openapi-spec';
import type { SDKValidationResult, SDKValidationViolation } from './result';

type Dict = Record<string, unknown>;

export const OpenApiValidator = {
  validate(
    spec: OpenApiSpec,
    method: string,
    path: string,
    headers: Record<string, string>,
    query: Record<string, string>,
    body?: unknown,
  ): SDKValidationResult {
    try {
      return validateInner(spec, method, path, headers, query, body);
    } catch (e) {
      // Defensive: a malformed/unsupported document must never break ingest.
      return {
        valid: false,
        route_matched: false,
        violations: [{
          type: 'UNKNOWN_ROUTE',
          message: `Validator error: ${(e as Error).message}`,
          severity: 80,
        }],
      };
    }
  },
};

function validateInner(
  spec: OpenApiSpec,
  method: string,
  path: string,
  headers: Record<string, string>,
  query: Record<string, string>,
  body: unknown,
): SDKValidationResult {
  const normalized = method.toLowerCase();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  let matched: CompiledPath | undefined;
  for (const p of spec.paths) {
    if (p.pattern.test(normalizedPath)) { matched = p; break; }
  }

  if (!matched) {
    return unknownRoute('No route matched in spec');
  }

  const operation = matched.operations[normalized];
  if (!operation || typeof operation !== 'object') {
    return {
      valid: false,
      route_matched: true,
      matched_path: matched.template,
      violations: [{
        type: 'UNKNOWN_ROUTE',
        message: `Method ${method.toUpperCase()} not allowed for ${matched.template}`,
        severity: 80,
      }],
    };
  }

  const op = operation as Dict;
  const violations: SDKValidationViolation[] = [];

  // ── Required parameters (path params are satisfied by the regex match) ──
  for (const param of asArray(op.parameters)) {
    if (!param || typeof param !== 'object') continue;
    const p = param as Dict;
    if (p.required !== true) continue;
    const location = String(p.in ?? '');
    const name = String(p.name ?? '');
    if (!name) continue;
    if (location === 'path') continue;
    const present = location === 'header'
      ? headerValue(headers, name) !== undefined
      : location === 'query'
        ? query[name] !== undefined
        : true;
    if (!present) {
      violations.push({
        type: 'MISSING_PARAM',
        field: name,
        message: `Required ${location} parameter '${name}' is missing`,
        severity: 60,
      });
    }
  }

  // ── Request body ───────────────────────────────────────────────────────
  const schema = jsonBodySchema(op);
  if (schema && body != null && body !== '') {
    const parsed = parseBody(body);
    if (parsed.ok) {
      validateSchema(spec, parsed.value, schema, '', violations);
    } else {
      violations.push({
        type: 'INVALID_BODY',
        message: `Body is not valid JSON: ${parsed.error}`,
        severity: 50,
      });
    }
  }

  return {
    valid: violations.length === 0,
    route_matched: true,
    matched_path: matched.template,
    violations,
  };
}

function unknownRoute(message: string): SDKValidationResult {
  return {
    valid: false,
    route_matched: false,
    violations: [{ type: 'UNKNOWN_ROUTE', message, severity: 80 }],
  };
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function headerValue(headers: Record<string, string>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}

/** Returns the JSON request-body schema, if the operation declares one.
 *  Prefers application/json; falls back to form-urlencoded (values arrive
 *  as a JSON-ish string from middlewares, so we only type-check objects). */
function jsonBodySchema(operation: Dict): Dict | null {
  const rb = operation.requestBody as Dict | undefined;
  if (!rb || typeof rb !== 'object') return null;
  const content = rb.content as Dict | undefined;
  if (!content || typeof content !== 'object') return null;
  const media = (content['application/json'] ?? content['application/x-www-form-urlencoded']) as Dict | undefined;
  const schema = media?.schema;
  return schema && typeof schema === 'object' ? schema as Dict : null;
}

type ParsedBody = { ok: true; value: unknown } | { ok: false; error: string };

function parseBody(body: unknown): ParsedBody {
  if (typeof body !== 'string') return { ok: true, value: body };
  try {
    return { ok: true, value: JSON.parse(body) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function validateSchema(
  spec: OpenApiSpec,
  data: unknown,
  schema: Dict,
  fieldPath: string,
  violations: SDKValidationViolation[],
): void {
  const ref = schema.$ref;
  if (typeof ref === 'string') {
    const resolved = spec.resolveRef(ref);
    if (resolved) validateSchema(spec, data, resolved, fieldPath, violations);
    return;
  }

  const type = schema.type;
  if (type === undefined) return;

  if (type === 'object') {
    if (!isPlainObject(data)) {
      violations.push(typeMismatch(fieldPath, 'object'));
      return;
    }
    const obj = data as Dict;
    for (const req of asArray(schema.required)) {
      const key = String(req);
      if (!(key in obj) || obj[key] === null || obj[key] === '') {
        violations.push({
          type: 'INVALID_BODY',
          field: fieldPath ? `${fieldPath}.${key}` : key,
          message: `Field '${key}' is required`,
          severity: 50,
        });
      }
    }
    const props = schema.properties;
    if (props && typeof props === 'object') {
      for (const [key, propSchema] of Object.entries(props as Dict)) {
        if (key in obj && obj[key] != null && propSchema && typeof propSchema === 'object') {
          validateSchema(
            spec, obj[key], propSchema as Dict,
            fieldPath ? `${fieldPath}.${key}` : key,
            violations,
          );
        }
      }
    }
    return;
  }

  if (type === 'array') {
    if (!Array.isArray(data)) {
      violations.push(typeMismatch(fieldPath, 'array'));
      return;
    }
    const items = schema.items;
    if (items && typeof items === 'object') {
      data.forEach((item, i) => validateSchema(
        spec, item, items as Dict, `${fieldPath}[${i}]`, violations,
      ));
    }
    return;
  }

  if (type === 'string' && typeof data !== 'string') {
    violations.push(typeMismatch(fieldPath, 'string'));
  } else if (type === 'integer' && !(typeof data === 'number' && Number.isInteger(data))) {
    violations.push(typeMismatch(fieldPath, 'integer'));
  } else if (type === 'number' && typeof data !== 'number') {
    violations.push(typeMismatch(fieldPath, 'number'));
  } else if (type === 'boolean' && typeof data !== 'boolean') {
    violations.push(typeMismatch(fieldPath, 'boolean'));
  }
}

function typeMismatch(field: string, expected: string): SDKValidationViolation {
  return {
    type: 'TYPE_MISMATCH',
    ...(field ? { field } : {}),
    message: `Expected ${expected}`,
    severity: 30,
  };
}

function isPlainObject(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
