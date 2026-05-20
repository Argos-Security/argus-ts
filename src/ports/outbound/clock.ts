/** Outbound port for time. Lets tests advance "now" without sleeping. */
export interface Clock {
  /** Milliseconds since epoch (Date.now()). */
  now(): number;
}

export class SystemClock implements Clock {
  now(): number { return Date.now(); }
}
