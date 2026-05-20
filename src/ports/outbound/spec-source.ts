/** Outbound port: where the SDK obtains the OpenAPI document. */

export interface SpecSource {
  /** Returns the raw OpenAPI document, or `null` when unavailable.
   *  Implementations should NOT throw — callers treat null as
   *  "validator inactive". */
  fetch(): Promise<string | null>;
}
