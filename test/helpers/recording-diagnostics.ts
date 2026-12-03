import type { Diagnostics } from '../../src/ports/outbound/diagnostics';

/** Captures diagnostics so tests can assert SDKs log-and-continue. */
export class RecordingDiagnostics implements Diagnostics {
  infoMessages: string[] = [];
  warnMessages: string[] = [];
  errorMessages: string[] = [];

  info(message: string): void { this.infoMessages.push(message); }
  warn(message: string): void { this.warnMessages.push(message); }
  error(message: string): void { this.errorMessages.push(message); }
}
