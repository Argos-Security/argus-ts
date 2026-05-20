/** Inbound port: the facade host apps and framework middlewares call. */

import type { ArgosConfig } from '../../domain/configuration';
import type { Event } from '../../domain/models/event';
import type { BlocklistEntry, BlockStatus } from '../../domain/models/blocklist';
import type { SpecValidationService } from '../../application/services/spec-validation-service';

export interface IArgosClient {
  getConfig(): ArgosConfig;
  getEnvironmentId(): string;
  initialize(): Promise<void>;

  specValidator(): SpecValidationService;

  ingest(payload: Record<string, unknown>, metadata?: Record<string, string>): Promise<Event>;
  ingestBatch(payloads: Record<string, unknown>[], metadata?: Record<string, string>[]): Promise<Event[]>;
  queueEvent(payload: Record<string, unknown>, metadata?: Record<string, string>): void;
  flushQueue(): Promise<Event[]>;

  isBlocked(ip: string): Promise<{ blocked: boolean; reason: string }>;
  isUserBlocked(userId: string): Promise<{ blocked: boolean; reason: string }>;
  checkAccess(ip?: string, userId?: string): Promise<BlockStatus>;

  getBlocklist(): Promise<BlocklistEntry[]>;
  blockIP(ip: string, envId: string, reason?: string): Promise<BlocklistEntry>;
  blockUser(userId: string, envId: string, reason?: string): Promise<BlocklistEntry>;
  unblock(entryId: string): Promise<void>;

  getDecision(eventId: string): Promise<{ verdict: string; reason: string }>;
  healthCheck(): Promise<Record<string, unknown>>;
}
