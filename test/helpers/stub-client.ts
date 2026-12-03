import type { ArgosClient } from '../../src/composition/argos-client';
import { mergeDefaults, type ArgosConfig, type ArgosOptions } from '../../src/domain/configuration';
import { Event } from '../../src/domain/models/event';
import type { BlocklistEntry, BlockStatus } from '../../src/domain/models/blocklist';
import { emptyBlockStatus } from '../../src/domain/models/blocklist';

export interface StubCalls {
  ingest: Array<Record<string, unknown>>;
  ingestMetadata: Array<Record<string, string> | undefined>;
  queueEvent: Array<Record<string, unknown>>;
  isBlocked: string[];
  isUserBlocked: string[];
}

export interface StubOptions {
  config?: Partial<ArgosOptions>;
  blockedIp?: string | null;
  blockedUser?: string | null;
  verdict?: string;
  anomalyScore?: number | null;
  ingestError?: Error;
  environmentId?: string;
}

/** Minimal client surface used by framework middlewares. */
export function makeStubClient(options: StubOptions = {}) {
  const config: ArgosConfig = mergeDefaults({
    apiKey: 'test',
    environmentId: 'f5256970-7c07-78c5-3a85-203022e59a95',
    ...options.config,
  });
  const calls: StubCalls = {
    ingest: [], ingestMetadata: [], queueEvent: [], isBlocked: [], isUserBlocked: [],
  };

  const client = {
    getConfig: () => config,
    getEnvironmentId: () => options.environmentId ?? config.environmentId,
    async ingest(payload: Record<string, unknown>, metadata?: Record<string, string>) {
      calls.ingest.push(payload);
      calls.ingestMetadata.push(metadata);
      if (options.ingestError) throw options.ingestError;
      return new Event({
        event_id: 'evt-1',
        signal: options.verdict ?? 'ALLOW',
        anomaly_score: options.anomalyScore ?? undefined,
      });
    },
    queueEvent(payload: Record<string, unknown>, metadata?: Record<string, string>) {
      calls.queueEvent.push(payload);
      calls.ingestMetadata.push(metadata);
    },
    async isBlocked(ip: string) {
      calls.isBlocked.push(ip);
      return { blocked: options.blockedIp === ip, reason: options.blockedIp === ip ? 'test-block' : '' };
    },
    async isUserBlocked(userId: string) {
      calls.isUserBlocked.push(userId);
      return { blocked: options.blockedUser === userId, reason: options.blockedUser === userId ? 'user-block' : '' };
    },
    checkAccess: async (): Promise<BlockStatus> => emptyBlockStatus(),
    getBlocklist: async (): Promise<BlocklistEntry[]> => [],
    specValidator: () => ({ validate: async () => null }),
  };

  return { client: client as unknown as ArgosClient, calls, config };
}
