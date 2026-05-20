/** Application service: cached OpenAPI document + delegation to the
 *  pure [[OpenApiValidator]]. Fails open. */

import { OpenApiSpec } from '../../domain/validation/openapi-spec';
import { OpenApiValidator } from '../../domain/validation/openapi-validator';
import type { SDKValidationResult } from '../../domain/validation/result';
import type { Clock } from '../../ports/outbound/clock';
import { SystemClock } from '../../ports/outbound/clock';
import type { Diagnostics } from '../../ports/outbound/diagnostics';
import { ConsoleDiagnostics } from '../../ports/outbound/diagnostics';
import type { SpecSource } from '../../ports/outbound/spec-source';

export class SpecValidationService {
  private spec: OpenApiSpec | null = null;
  private lastFetch = 0;

  constructor(
    private source: SpecSource,
    private ttlMs:  number     = 3_600_000,
    private clock:  Clock      = new SystemClock(),
    private diag:   Diagnostics = new ConsoleDiagnostics(),
  ) {}

  get isLoaded():    boolean { return this.spec !== null; }
  get lastFetchMs(): number  { return this.lastFetch; }
  get pathCount():   number  { return this.spec?.paths.length ?? 0; }

  /** Eagerly fetch the spec. Swallows errors. */
  async initialize(): Promise<void> {
    try {
      await this.fetchAndLoad();
    } catch (e) {
      this.diag.warn('Spec validator will retry/initialize on demand:', e);
    }
  }

  /** Validate a single outbound request. Returns null when spec is not
   *  loaded (callers treat as "validation skipped"). */
  async validate(
    method:  string,
    path:    string,
    headers: Record<string, string>,
    query:   Record<string, string>,
    body?:   unknown,
  ): Promise<SDKValidationResult | null> {
    await this.ensureFresh();
    if (!this.spec) return null;
    return OpenApiValidator.validate(this.spec, method, path, headers, query, body);
  }

  private async ensureFresh(): Promise<void> {
    const stale = !this.spec || (this.clock.now() - this.lastFetch > this.ttlMs);
    if (!stale) return;
    try {
      await this.fetchAndLoad();
    } catch (e) {
      this.diag.warn('Background spec refresh failed:', e);
      // Defer next attempt by 5 minutes
      this.lastFetch = this.clock.now() - this.ttlMs + 5 * 60_000;
    }
  }

  private async fetchAndLoad(): Promise<void> {
    const raw    = await this.source.fetch();
    const parsed = OpenApiSpec.parse(raw);
    if (!parsed) throw new Error('fetched empty openapi spec');
    this.spec = parsed;
    this.lastFetch = this.clock.now();
    this.diag.info(`OpenAPI spec loaded (${parsed.paths.length} paths)`);
  }
}
