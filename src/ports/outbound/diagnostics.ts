/** Outbound port for diagnostics. Host apps may swap in any logger
 *  (pino, winston, …) without touching SDK code. */

export interface Diagnostics {
  info(message: string,  ...args: unknown[]): void;
  warn(message: string,  ...args: unknown[]): void;
  error(message: string, ...args: unknown[]): void;
}

/** Default — forwards to console.* with an `[Argos-SDK]` prefix. */
export class ConsoleDiagnostics implements Diagnostics {
  info(m: string,  ...a: unknown[]): void {  console.info('[Argos-SDK]', m, ...a); }
  warn(m: string,  ...a: unknown[]): void {  console.warn('[Argos-SDK]', m, ...a); }
  error(m: string, ...a: unknown[]): void { console.error('[Argos-SDK]', m, ...a); }
}

/** No-op — useful in tests. */
export class NullDiagnostics implements Diagnostics {
  info(): void  {}
  warn(): void  {}
  error(): void {}
}
