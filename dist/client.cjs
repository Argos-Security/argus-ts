"use strict";
/**
 * Jidar Security SDK - Core Client
 *
 * Production-ready TypeScript client for Jidar security API.
 * Features:
 * - Retry with exponential backoff and jitter
 * - Circuit breaker pattern
 * - Event queue for offline resilience
 * - Connection pooling
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.JidarClient = void 0;
exports.createClient = createClient;
const types_1 = require("./types.cjs");
const DEFAULT_BASE_URL = 'http://localhost:7656';
const DEFAULT_TIMEOUT = 30000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_DELAY = 500;
const DEFAULT_RETRY_MAX_DELAY = 30000;
const DEFAULT_CIRCUIT_BREAKER_THRESHOLD = 5;
const DEFAULT_CIRCUIT_BREAKER_TIMEOUT = 60000;
const DEFAULT_QUEUE_SIZE = 1000;
class JidarClient {
    constructor(options) {
        this.failureCount = 0;
        this.lastFailureTime = 0;
        this.circuitOpen = false;
        this.eventQueue = [];
        this.queueLock = false;
        this.config = {
            apiKey: options.apiKey,
            baseURL: options.baseURL ?? DEFAULT_BASE_URL,
            timeout: options.timeout ?? DEFAULT_TIMEOUT,
            maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
            retryStrategy: options.retryStrategy ?? 'exponential',
            retryBaseDelay: options.retryBaseDelay ?? DEFAULT_RETRY_BASE_DELAY,
            retryMaxDelay: options.retryMaxDelay ?? DEFAULT_RETRY_MAX_DELAY,
            retryJitter: options.retryJitter ?? true,
            circuitBreakerThreshold: options.circuitBreakerThreshold ?? DEFAULT_CIRCUIT_BREAKER_THRESHOLD,
            circuitBreakerTimeout: options.circuitBreakerTimeout ?? DEFAULT_CIRCUIT_BREAKER_TIMEOUT,
            queueSize: options.queueSize ?? DEFAULT_QUEUE_SIZE,
        };
    }
    getHeaders() {
        return {
            'Content-Type': 'application/json',
            'X-API-Key': this.config.apiKey,
            'User-Agent': 'Jidar-TS-SDK/1.0.0',
        };
    }
    isCircuitOpen() {
        if (!this.circuitOpen)
            return false;
        if (this.lastFailureTime) {
            const elapsed = Date.now() - this.lastFailureTime;
            if (elapsed > this.config.circuitBreakerTimeout) {
                console.log('[Jidar] Circuit breaker: attempting reset');
                this.circuitOpen = false;
                this.failureCount = 0;
                return false;
            }
        }
        return true;
    }
    recordFailure() {
        this.failureCount++;
        this.lastFailureTime = Date.now();
        if (this.failureCount >= this.config.circuitBreakerThreshold) {
            this.circuitOpen = true;
            console.warn(`[Jidar] Circuit breaker opened after ${this.failureCount} failures`);
        }
    }
    recordSuccess() {
        this.failureCount = 0;
        this.circuitOpen = false;
    }
    calculateDelay(attempt) {
        let delay;
        if (this.config.retryStrategy === 'linear') {
            delay = this.config.retryBaseDelay * attempt;
        }
        else {
            delay = this.config.retryBaseDelay * Math.pow(2, attempt - 1);
        }
        delay = Math.min(delay, this.config.retryMaxDelay);
        if (this.config.retryJitter) {
            delay = delay * (0.5 + Math.random() * 0.5);
        }
        return delay;
    }
    async request(method, endpoint, body, params) {
        if (this.isCircuitOpen()) {
            throw new types_1.JidarCircuitOpenError('Circuit breaker is open. Too many recent failures.');
        }
        let lastError = new types_1.JidarError('Unknown error');
        const url = new URL(endpoint, this.config.baseURL);
        if (params) {
            Object.entries(params).forEach(([key, value]) => {
                url.searchParams.append(key, value);
            });
        }
        for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
            try {
                const response = await fetch(url.toString(), {
                    method,
                    headers: this.getHeaders(),
                    body: body ? JSON.stringify(body) : undefined,
                    signal: AbortSignal.timeout(this.config.timeout),
                });
                this.recordSuccess();
                if (response.status === 200 || response.status === 201) {
                    const data = await response.json();
                    return data;
                }
                const errorText = await response.text();
                if (response.status === 401) {
                    throw new types_1.JidarAuthenticationError('Invalid API key', response.status, errorText);
                }
                if (response.status === 429) {
                    const retryAfter = parseFloat(response.headers.get('Retry-After') || '60');
                    throw new types_1.JidarRateLimitError('Rate limit exceeded', response.status, errorText, retryAfter);
                }
                if (response.status >= 500) {
                    throw new types_1.JidarAPIError(`Server error: ${response.status}`, response.status, errorText);
                }
                throw new types_1.JidarAPIError(`API error: ${response.status}`, response.status, errorText);
            }
            catch (error) {
                if (error instanceof types_1.JidarError) {
                    throw error;
                }
                if (error instanceof Error) {
                    if (error.name === 'TimeoutError' || error.message.includes('timeout')) {
                        lastError = new types_1.JidarTimeoutError(`Request timeout: ${error.message}`);
                        if (attempt < this.config.maxRetries) {
                            const delay = this.calculateDelay(attempt + 1);
                            console.warn(`[Jidar] Request timeout, retrying in ${delay.toFixed(0)}ms`);
                            await this.sleep(delay);
                        }
                        else {
                            this.recordFailure();
                        }
                        continue;
                    }
                    if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
                        lastError = new types_1.JidarError(`Connection error: ${error.message}`);
                        if (attempt < this.config.maxRetries) {
                            const delay = this.calculateDelay(attempt + 1);
                            console.warn(`[Jidar] Connection error, retrying in ${delay.toFixed(0)}ms`);
                            await this.sleep(delay);
                        }
                        else {
                            this.recordFailure();
                        }
                        continue;
                    }
                }
                lastError = new types_1.JidarError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
                this.recordFailure();
                throw lastError;
            }
        }
        throw lastError;
    }
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    /**
     * Ingest a single event to the Jidar API.
     */
    async ingest(payload, metadata) {
        const data = { payload };
        if (metadata) {
            data.metadata = metadata;
        }
        const response = await this.request('POST', '/api/v1/ingest', data);
        return response;
    }
    /**
     * Ingest multiple events in a single batch request.
     */
    async ingestBatch(payloads, metadata) {
        const data = { payloads };
        if (metadata) {
            data.metadata = metadata;
        }
        const response = await this.request('POST', '/api/v1/ingest/batch', data);
        return response;
    }
    /**
     * Get the decision/verdict for an event.
     */
    async getDecision(eventId) {
        const response = await this.request('GET', `/api/v1/events/${eventId}/decision`);
        return response;
    }
    /**
     * Queue an event for later processing.
     * Useful for high-throughput scenarios.
     */
    queueEvent(payload, metadata) {
        if (this.eventQueue.length >= this.config.queueSize) {
            console.warn('[Jidar] Event queue full, dropping oldest event');
            this.eventQueue.shift();
        }
        this.eventQueue.push({ payload, metadata });
    }
    /**
     * Flush all queued events to the API.
     */
    async flushQueue() {
        if (this.eventQueue.length === 0) {
            return [];
        }
        const events = [...this.eventQueue];
        this.eventQueue.length = 0;
        const payloads = events.map(e => e.payload);
        const metadata = events.map(e => e.metadata).filter((m) => m !== undefined);
        if (metadata.length > 0) {
            return this.ingestBatch(payloads, metadata);
        }
        else {
            return this.ingestBatch(payloads);
        }
    }
    /**
     * Check the health of the Jidar API.
     */
    async healthCheck() {
        const response = await this.request('GET', '/health');
        return response;
    }
    /**
     * Check if an IP is blocked in Jidar.
     */
    async isBlocked(ip) {
        const response = await this.request('GET', '/api/v1/admin/blocklist/check', undefined, { ip });
        return response;
    }
    /**
     * Close the client and release resources.
     */
    close() {
        this.eventQueue = [];
    }
}
exports.JidarClient = JidarClient;
/**
 * Create a JidarClient with sensible defaults.
 */
function createClient(options) {
    return new JidarClient(options);
}
