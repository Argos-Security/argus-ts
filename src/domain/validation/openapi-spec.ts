/** Parsed, ready-to-use OpenAPI document. Built once via `parse` from
 *  the raw envelope returned by the gateway, then consumed by
 *  [[OpenApiValidator]]. */

export interface CompiledPath {
  template:   string;
  pattern:    RegExp;
  operations: Record<string, unknown>;
}

export class OpenApiSpec {
  constructor(public readonly paths: ReadonlyArray<CompiledPath>) {}

  static parse(raw: string | null | undefined): OpenApiSpec | null {
    if (!raw || raw.trim().length === 0) return null;
    let doc: unknown;
    try {
      doc = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!doc || typeof doc !== 'object') return null;

    const pathsObj = (doc as Record<string, unknown>).paths;
    if (!pathsObj || typeof pathsObj !== 'object') return new OpenApiSpec([]);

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
    return new OpenApiSpec(compiled);
  }
}

function templateToRegExp(template: string): RegExp {
  const pattern = template.replace(/\{[^}]+\}/g, '([^/]+)');
  return new RegExp(`^${pattern}$`);
}
