import Ajv from 'ajv';

export interface SDKValidationViolation {
  type: string;
  field?: string;
  message: string;
  severity: number;
}

export interface SDKValidationResult {
  valid: boolean;
  route_matched: boolean;
  matched_path?: string;
  violations: SDKValidationViolation[];
}

export class SpecValidator {
  private baseURL: string;
  private apiKey: string;
  private cachedSpec: any = null;
  private ajv: Ajv;
  private lastFetch: number = 0;
  private ttl = 60 * 60 * 1000; // 1 hour

  get isLoaded(): boolean { return this.cachedSpec !== null; }
  get lastFetchMs(): number { return this.lastFetch; }
  get ttlMs(): number { return this.ttl; }
  get pathCount(): number { return Object.keys(this.cachedSpec?.paths ?? {}).length; }

  constructor(baseURL: string, apiKey: string) {
    this.baseURL = baseURL;
    this.apiKey = apiKey;
    this.ajv = new Ajv({ allErrors: true, strict: false });
  }

  async initialize(): Promise<void> {
    try {
      await this.fetchAndLoad();
    } catch (err) {
      console.warn(`[Argos-SDK] Spec validator will retry/initialize on demand:`, err);
    }
  }

  private async fetchAndLoad(): Promise<void> {
    const url = `${this.baseURL}/api/v1/spec`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-API-Key': this.apiKey,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`failed to fetch spec: status ${response.status}`);
    }

    const data = await response.json();
    if (!data.spec) {
      throw new Error('fetched empty openapi spec');
    }

    this.cachedSpec = typeof data.spec === 'string' ? JSON.parse(data.spec) : data.spec;
    this.lastFetch = Date.now();
    console.log(`[Argos-SDK] OpenAPI spec fetched and loaded successfully (${Object.keys(this.cachedSpec.paths || {}).length} paths)`);
  }

  private async ensureFresh(): Promise<void> {
    const needRefresh = !this.cachedSpec || (Date.now() - this.lastFetch > this.ttl);
    if (needRefresh) {
      try {
        await this.fetchAndLoad();
      } catch (err) {
        console.warn(`[Argos-SDK] Background spec refresh failed:`, err);
        this.lastFetch = Date.now() - this.ttl + 5 * 60 * 1000;
      }
    }
  }

  async validate(method: string, path: string, headers: Record<string, string>, query: Record<string, string>, body?: any): Promise<SDKValidationResult | null> {
    await this.ensureFresh();
    if (!this.cachedSpec) {
      return null;
    }

    const result: SDKValidationResult = {
      valid: true,
      route_matched: false,
      violations: [],
    };

    const normalizedMethod = method.toLowerCase();
    const paths = this.cachedSpec.paths || {};

    let matchedPathPattern: string | null = null;
    let pathItem: any = null;

    for (const pattern of Object.keys(paths)) {
      const reg = this.openApiPathToRegExp(pattern);
      if (reg.test(path)) {
        matchedPathPattern = pattern;
        pathItem = paths[pattern];
        break;
      }
    }

    if (!matchedPathPattern || !pathItem) {
      result.valid = false;
      result.route_matched = false;
      result.violations.push({
        type: 'UNKNOWN_ROUTE',
        message: 'No route matched in spec',
        severity: 80,
      });
      return result;
    }

    result.route_matched = true;
    result.matched_path = matchedPathPattern;

    const operation = pathItem[normalizedMethod];
    if (!operation) {
      result.valid = false;
      result.violations.push({
        type: 'UNKNOWN_ROUTE',
        message: `Method ${method} not allowed for path ${matchedPathPattern}`,
        severity: 80,
      });
      return result;
    }

    if (body && operation.requestBody) {
      const content = operation.requestBody.content || {};
      const jsonContent = content['application/json'];
      if (jsonContent && jsonContent.schema) {
        try {
          const validateSchema = this.ajv.compile(jsonContent.schema);
          const parsedBody = typeof body === 'string' ? JSON.parse(body) : body;
          const valid = validateSchema(parsedBody);
          if (!valid && validateSchema.errors) {
            result.valid = false;
            for (const error of validateSchema.errors) {
              result.violations.push({
                type: 'INVALID_BODY',
                field: error.instancePath || error.schemaPath,
                message: error.message || 'invalid body structure',
                severity: 50,
              });
            }
          }
        } catch (err: any) {
          result.valid = false;
          result.violations.push({
            type: 'TYPE_MISMATCH',
            message: `Body schema compilation/validation error: ${err.message}`,
            severity: 30,
          });
        }
      }
    }

    return result;
  }

  private openApiPathToRegExp(path: string): RegExp {
    const pattern = path.replace(/\{([^}]+)\}/g, '([^/]+)');
    return new RegExp(`^${pattern}$`);
  }
}
