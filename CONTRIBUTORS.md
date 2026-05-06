# Contributing to argos-ts

Thank you for your interest in contributing to the Argos TypeScript SDK! This document outlines our philosophy, coding standards, and how we work together to build the most resilient security SDK for the JS/TS ecosystem.

## 🧠 Our Philosophy

### 1. High Locality
We believe that logic should be co-located with the data it operates on. In `argos-ts`, we centralize common middleware logic and extraction utilities to ensure consistency across Express, Fastify, and Koa, while keeping framework-specific adapters minimal.

### 2. High Leverage
We strive to build features that provide maximum value with minimum effort. Auto-environment detection and sensible defaults mean a developer can secure their app in seconds. If you're adding a feature, ask: "Can we make this zero-config?"

### 3. Resilience First
Security SDKs must not be the cause of application failure. We implement:
- **Circuit Breakers**: To prevent cascading failures when the backend is under load.
- **Background Flushing**: To ensure event ingestion doesn't block the main request-response cycle.
- **Fail-Safe Defaults**: If the SDK fails, the application should (usually) allow the request and log the error.

### 4. SDK Parity
We maintain consistency across our Python, Go, and TypeScript SDKs. While we respect each language's idioms (like Promises and middleware patterns in TS), the core concepts and configuration options should feel familiar to anyone using Argos in another language.

## 🛠️ Coding Standards

### Type Safety
As a TypeScript SDK, we demand strict typing. Avoid `any` at all costs. All public APIs must have clear, documented interfaces and types.

### Thread Safety (Concurrency)
While Node.js is single-threaded, asynchronous operations can still lead to race conditions. Always ensure that shared state (like the event queue or blocklist cache) is handled safely during concurrent Promise executions.

### No Placeholders
We do not use "TODO" comments in production code. If a feature is incomplete, it belongs in a feature branch.

### Testing
All new features must include:
- **Unit Tests**: Using `vitest` for core client and utility logic.
- **Middleware Tests**: Verifying integration with at least one supported framework.
- **Documentation**: Updates to `README.md` if applicable.

## 🚀 Development Workflow

1.  **Setup**:
    ```bash
    npm install
    ```
2.  **Build**:
    ```bash
    npm run build
    ```
3.  **Run Tests**:
    ```bash
    npm test
    ```
4.  **Linting**:
    ```bash
    npm run lint
    ```

## PR Guidelines
1.  Keep PRs focused and atomic.
2.  Ensure all tests pass and linting is clean.
3.  Include a clear description of the change and the "why" behind it.

## Getting Help
If you have questions, feel free to open an issue or reach out to the team at security@argos-sdk.io.

---
*Built with ❤️ by the Tachyonix Security Team.*
