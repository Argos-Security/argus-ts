/** Parsed, ready-to-use OpenAPI document. Built once via `parse` from
 *  the raw envelope returned by the gateway, then consumed by
 *  [[OpenApiValidator]]. */

export interface CompiledPath {
  template:   string;
  pattern:    RegExp;
  operations: Record<string, unknown>;
}

export class OpenApiSpec {
  constructor(
    public readonly paths: ReadonlyArray<CompiledPath>,
    /** Raw document, kept so validators can resolve `$ref`s. */
    public readonly raw: Record<string, unknown> = {},
  ) {}

  static parse(raw: string | null | undefined): OpenApiSpec | null {
    if (!raw || raw.trim().length === 0) return null;
    let doc: unknown;
    try {
      doc = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;

    const pathsObj = (doc as Record<string, unknown>).paths;
    if (!pathsObj || typeof pathsObj !== 'object') {
      return new OpenApiSpec([], doc as Record<string, unknown>);
    }

    const compiled: CompiledPath[] = [];
    for (const [template, item] of Object.entries(pathsObj)) {
      if (!item || typeof item !== 'object') continue;
      const operations: Record<string, unknown> = {};
      for (const [opName, opVal] of Object.entries(item as Record<string, unknown>)) {
        operations[opName.toLowerCase()] = opVal;
      }
      compiled.push({
        template,
        pattern:    templateToRegExp(template),
        operations,
      });
    }
    return new OpenApiSpec(compiled, doc as Record<string, unknown>);
  }

  /** Resolve a local `#/...` JSON pointer. Returns null when unresolvable. */
  resolveRef(ref: string): Record<string, unknown> | null {
    if (!ref.startsWith('#/')) return null;
    let cur: unknown = this.raw;
    for (const part of ref.slice(2).split('/')) {
      const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
      if (!cur || typeof cur !== 'object' || !(key in (cur as Record<string, unknown>))) return null;
      cur = (cur as Record<string, unknown>)[key];
    }
    return cur && typeof cur === 'object' ? cur as Record<string, unknown> : null;
  }
}

function templateToRegExp(template: string): RegExp {
  const pattern = template
    .split('/')
    .map((segment) => segment.replace(/\{[^}]+\}/g, '([^/]+)'))
    .join('/');
  return new RegExp(`^${pattern}$`);
}
