"use strict";
/**
 * Jidar Security SDK - Types
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.JidarValidationError = exports.JidarCircuitOpenError = exports.JidarTimeoutError = exports.JidarRateLimitError = exports.JidarAuthenticationError = exports.JidarAPIError = exports.JidarError = void 0;
exports.isAllowed = isAllowed;
exports.isBlocked = isBlocked;
exports.isPending = isPending;
/** Custom error classes */
class JidarError extends Error {
    constructor(message) {
        super(message);
        this.name = 'JidarError';
    }
}
exports.JidarError = JidarError;
class JidarAPIError extends JidarError {
    constructor(message, statusCode, response) {
        super(message);
        this.name = 'JidarAPIError';
        this.statusCode = statusCode;
        this.response = response;
    }
}
exports.JidarAPIError = JidarAPIError;
class JidarAuthenticationError extends JidarAPIError {
    constructor(message, statusCode, response) {
        super(message, statusCode, response);
        this.name = 'JidarAuthenticationError';
    }
}
exports.JidarAuthenticationError = JidarAuthenticationError;
class JidarRateLimitError extends JidarAPIError {
    constructor(message, statusCode, response, retryAfter) {
        super(message, statusCode, response);
        this.name = 'JidarRateLimitError';
        this.retryAfter = retryAfter;
    }
}
exports.JidarRateLimitError = JidarRateLimitError;
class JidarTimeoutError extends JidarError {
    constructor(message) {
        super(message);
        this.name = 'JidarTimeoutError';
    }
}
exports.JidarTimeoutError = JidarTimeoutError;
class JidarCircuitOpenError extends JidarError {
    constructor(message) {
        super(message);
        this.name = 'JidarCircuitOpenError';
    }
}
exports.JidarCircuitOpenError = JidarCircuitOpenError;
class JidarValidationError extends JidarError {
    constructor(message) {
        super(message);
        this.name = 'JidarValidationError';
    }
}
exports.JidarValidationError = JidarValidationError;
/** Decision verdict helpers */
function isAllowed(decision) {
    return decision.verdict.toLowerCase() === 'allow';
}
function isBlocked(decision) {
    return decision.verdict.toLowerCase() === 'block';
}
function isPending(decision) {
    return decision.verdict.toLowerCase() === 'pending';
}
