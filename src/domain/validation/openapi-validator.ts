/** Pure validator: given a parsed [[OpenApiSpec]] and a request
 *  (method/path/body), produce a [[SDKValidationResult]]. No I/O. */

import type { OpenApiSpec, CompiledPath } from './openapi-spec';
import type { SDKValidationResult, SDKValidationViolation } from './result';

export const OpenApiValidator = {
  validate(
    spec: OpenApiSpec,
    method: string,
    path: string,
    _headers: Record<string, string>,
    _query:   Record<string, string>,
    body?:    unknown,
  ): SDKValidationResult {
    const normalized = method.toLowerCase();
    let matched: CompiledPath | undefined;
    for (const p of spec.paths) {
      if (p.pattern.test(path)) { matched = p; break; }
    }

    if (!matched) {
      return {
        valid: false,
        route_matched: false,
        violations: [{
          type: 'UNKNOWN_ROUTE',
          message: 'No route matched in spec',
          severity: 80,
        }],
      };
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

    const violations: SDKValidationViolation[] = [];
    if (hasJsonBody(operation as Record<string, unknown>) && body != null) {
      const text = typeof body === 'string' ? body : JSON.stringify(body);
      if (text.length > 0) {
        try {
          JSON.parse(text);
        } catch (e) {
          violations.push({
            type:     'INVALID_BODY',
            message:  `Body is not valid JSON: ${(e as Error).message}`,
            severity: 50,
          });
        }
      }
    }

    return {
      valid: violations.length === 0,
      route_matched: true,
      matched_path: matched.template,
      violations,
    };
  },
};

function hasJsonBody(operation: Record<string, unknown>): boolean {
  const rb = operation.requestBody as Record<string, unknown> | undefined;
  if (!rb || typeof rb !== 'object') return false;
  const content = rb.content as Record<string, unknown> | undefined;
  return !!content && typeof content === 'object' && 'application/json' in content;
}
