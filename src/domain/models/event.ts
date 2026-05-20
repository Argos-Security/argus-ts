/** Event + related data shapes. */

import type { DecisionData } from './decision';

export interface EventData {
  id?: string;
  event_id?: string;
  session_id?: string;
  environment_id?: string;
  time?: string;
  payload?: Record<string, unknown>;
  session?: Session;
  environment?: Record<string, unknown>;
  decision?: DecisionData;
  investigations?: Investigation[];
  signal?: string;
  anomaly_score?: number;
}

export class Event {
  readonly id:             string | null;
  readonly eventId:        string | null;
  readonly sessionId:      string | null;
  readonly environmentId:  string | null;
  readonly time:           string | null;
  readonly payload:        Record<string, unknown> | null;
  readonly session:        Session | null;
  readonly environment:    Record<string, unknown> | null;
  readonly decision:       DecisionData | null;
  readonly investigations: Investigation[] | null;
  readonly signal:         string | null;
  readonly anomalyScore:   number | null;

  constructor(data: EventData) {
    this.id             = data.id ?? data.event_id ?? null;
    this.eventId        = data.event_id ?? null;
    this.sessionId      = data.session_id ?? null;
    this.environmentId  = data.environment_id ?? null;
    this.time           = data.time ?? null;
    this.payload        = data.payload ?? null;
    this.session        = data.session ?? null;
    this.environment    = data.environment ?? null;
    this.decision       = data.decision ?? null;
    this.investigations = data.investigations ?? null;
    const rawSignal     = data.signal ?? (data as unknown as Record<string, unknown>)['verdict'];
    this.signal         = (rawSignal as string | undefined) ?? null;
    this.anomalyScore   = data.anomaly_score ?? null;
  }

  /** Normalised verdict — checks signal, then decision.verdict, then 'pending'. */
  get verdict(): string {
    return this.signal ?? this.decision?.verdict ?? 'pending';
  }

  get eventType(): string {
    if (this.payload && typeof this.payload === 'object') {
      return (this.payload as Record<string, unknown>).event_type as string ?? 'unknown';
    }
    return 'unknown';
  }
}

export interface Session {
  id: string;
  identity_id: string;
  environment_id: string;
  started_at: string;
  ended_at?: string;
  user_agent?: string;
  ip_address?: string;
}

export interface Investigation {
  id: string;
  event_id: string;
  status: string;
  created_at: string;
  findings?: Record<string, unknown>;
}

/** Parse a raw API response into an [[Event]] with all field aliases mapped. */
export function normalizeEventResponse(data: Record<string, unknown>): Event {
  return new Event({
    id:             (data.id as string)             ?? (data.event_id as string),
    event_id:       data.event_id as string,
    session_id:     (data.session_id as string)     ?? (data.sessionID as string),
    environment_id: (data.environment_id as string) ?? (data.environmentID as string),
    time:           (data.time as string)           ?? (data.created_at as string) ?? (data.Time as string),
    payload:        data.payload as Record<string, unknown> | undefined,
    anomaly_score:  data.anomaly_score as number | undefined,
    signal:         (data.signal as string)         ?? (data.verdict as string),
    decision:       data.decision as DecisionData | undefined,
  });
}
