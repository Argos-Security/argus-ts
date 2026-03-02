"use strict";
/**
 * Jidar Security SDK
 *
 * A production-grade TypeScript/JavaScript SDK for Jidar security services.
 *
 * Features:
 * - Production Ready: Circuit breaker, retry with exponential backoff
 * - Framework Middleware: Express, Fastify, Koa, Next.js
 * - Offline Resilience: Local event queue
 * - Full TypeScript support
 *
 * @example
 * import { createClient } from 'jidar-sdk';
 *
 * const client = createClient({
 *   apiKey: 'jidar_env_...',
 *   baseURL: 'https://api.jidar.io'
 * });
 *
 * // Ingest event
 * const event = await client.ingest({
 *   event_type: 'login',
 *   user_id: 'user123',
 *   status: 'success'
 * });
 *
 * // Get decision
 * const decision = await client.getDecision(event.ID);
 * if (decision.verdict === 'block') {
 *   console.log('Blocked:', decision.reason);
 * }
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.version = exports.isPending = exports.isBlocked = exports.isAllowed = exports.JidarValidationError = exports.JidarCircuitOpenError = exports.JidarTimeoutError = exports.JidarRateLimitError = exports.JidarAuthenticationError = exports.JidarAPIError = exports.JidarError = exports.createClient = exports.JidarClient = void 0;
var client_1 = require("./client");
Object.defineProperty(exports, "JidarClient", { enumerable: true, get: function () { return client_1.JidarClient; } });
Object.defineProperty(exports, "createClient", { enumerable: true, get: function () { return client_1.createClient; } });
var types_1 = require("./types");
Object.defineProperty(exports, "JidarError", { enumerable: true, get: function () { return types_1.JidarError; } });
Object.defineProperty(exports, "JidarAPIError", { enumerable: true, get: function () { return types_1.JidarAPIError; } });
Object.defineProperty(exports, "JidarAuthenticationError", { enumerable: true, get: function () { return types_1.JidarAuthenticationError; } });
Object.defineProperty(exports, "JidarRateLimitError", { enumerable: true, get: function () { return types_1.JidarRateLimitError; } });
Object.defineProperty(exports, "JidarTimeoutError", { enumerable: true, get: function () { return types_1.JidarTimeoutError; } });
Object.defineProperty(exports, "JidarCircuitOpenError", { enumerable: true, get: function () { return types_1.JidarCircuitOpenError; } });
Object.defineProperty(exports, "JidarValidationError", { enumerable: true, get: function () { return types_1.JidarValidationError; } });
Object.defineProperty(exports, "isAllowed", { enumerable: true, get: function () { return types_1.isAllowed; } });
Object.defineProperty(exports, "isBlocked", { enumerable: true, get: function () { return types_1.isBlocked; } });
Object.defineProperty(exports, "isPending", { enumerable: true, get: function () { return types_1.isPending; } });
__exportStar(require("./middleware"), exports);
exports.version = '1.0.0';
